import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/game'
import * as T from '../src/team'
import * as B from '../src/business'
import * as C from '../src/calendar'
import * as X from '../src/world'
import { panel } from '../src/portal'
import { pack, parseFile } from '../src/storage'
import { economy } from '../src/data'
function hotel() {
  const g = M.createGame('North')
  g.calendar = C.create('2026-12-30')
  g.money = g.all.opening = g.daily.opening = 60000
  g.actors[0].current = null
  g.guests = []
  g.rooms[0].dirt.fill(0)
  g.nextWalk = g.nextNet = 1e7
  return g
}
const reload = (g: M.Game) => parseFile(JSON.stringify(pack(g)))
test('real opening date is used once, midnight changes date and 06:00 closes all books without blocking', () => {
  const g = hotel()
  assert.equal(C.weekday(g, 1), 2)
  X.openBranch(g, 'South', 2)
  g.company!.others[0].nextWalk = 1e7
  assert.equal(C.season(g).name, 'ปีใหม่')
  assert.equal(C.season(g.company!.others[0]).name, 'โลว์ซีซัน')
  M.tick(g, 1079)
  assert.equal(C.date(g), '30/12/2026')
  M.tick(g, 1)
  assert.equal(C.date(g), '31/12/2026')
  assert.equal(M.day(g), 1)
  assert.equal(g.calendar!.days.length, 0)
  M.tick(g, 1441)
  assert.equal(C.date(g), '01/01/2027')
  assert.equal(M.day(g), 2)
  assert.equal(X.blocker(g), undefined)
  assert.equal(reload(g).calendar!.opening, '2026-12-30')
  for (const b of X.branches(g)) assert.equal(b.calendar!.days.length, 1)
  assert.equal(C.move('2028-02-28', 1), '2028-02-29')
})
test('seasonal quotes lock each night and survive changes and reload', () => {
  const g = hotel()
  g.calendar = C.create('2026-10-30')
  g.calendar.auto = true
  const v = M.createGame().guests[0]
  Object.assign(v, { due: 2, online: true, budget: 3000, nights: 2, eta: 420 })
  g.guests.push(v)
  g.computer = true
  const r = g.rooms[1]
  r.rate = 800
  assert.deepEqual(C.offer(g, r, v).nightly, [800, 960])
  g.calendar.firstNight = true
  assert.equal(C.offer(g, r, v).total, 1600)
  g.calendar.firstNight = false
  assert.equal(M.book(g, v, r.no), '')
  r.rate = 2400
  g.calendar.auto = false
  assert.equal(C.total(reload(g).reservations[0]), 1760)
  M.tick(g, 1862)
  assert.equal(M.serve(g, v, r.no), '')
  M.tick(g, 80)
  assert.equal(g.money, 61760)
  assert.equal(C.total(g.history[0]), 1760)
})
test('2 AM walk-in sees a discount, cannot collide with a later booking and checks out at negotiated time', () => {
  const g = hotel()
  g.time = 1200
  g.calendar!.lateDiscount = 50
  g.calendar!.checkoutHour = 14
  const v = M.createGame().guests[0]
  Object.assign(v, { arrivedAt: g.time, expires: 1500, kind: 2 })
  const r = g.rooms[1]
  g.guests = [v]
  g.reservations = [
    { ...v, id: ++g.seq, due: 2, room: r.no, eta: 420, online: true, booked: true, rate: 750 },
  ]
  assert.equal(M.free(g, r, v), false)
  g.reservations = []
  assert.equal(M.serve(g, v, r.no), '')
  M.tick(g, 710)
  assert.equal(C.total(r.stay!), 325)
  M.tick(g, 10)
  assert.equal(r.stay, null)
})
test('legacy names, old facilities and a paid laundry queue migrate once, preserving existing assets', () => {
  const g = hotel()
  g.guests.push(M.createGame().guests[0])
  delete g.guests[0].names
  g.actors.push(M.createActor(1))
  g.rooms[1].layout = X.preset(4, false)
  g.rooms[2].layout = X.preset(3, false)
  g.dirty = 1
  assert.equal(X.wash(g, 1, true), '')
  delete g.calendar
  const h = reload(g)
  assert.equal(h.calendar, undefined)
  B.migrate(h, '2025-01-03')
  assert.ok(h.guests[0].names![0].nickname)
  assert.equal(T.enabled(h), false)
  assert.ok(X.hasFacility(h, 'laundry'))
  assert.equal(h.site!.laundry.length, 1)
  assert.deepEqual(h.business!.vacated, [301, 302])
  assert.equal(B.reuse(h, 301, true), '')
  assert.equal(B.reuse(h, 302, false), '')
  assert.equal(X.rentable(h.rooms[1]), true)
  assert.equal(X.rentable(h.rooms[2]), false)
  const copy = reload(h)
  B.migrate(copy, '2026-12-25')
  assert.equal(copy.calendar!.opening, '2025-01-03')
  assert.deepEqual(copy.business, h.business)
  assert.equal(B.privateRest(copy), '')
  M.tick(copy, 165)
  assert.ok(copy.actors[0].current?.privateRest)
  assert.equal(copy.site!.laundry.length, 0)
})
test('hidden facilities do not displace sellable rooms, upgrades persist', () => {
  const g = hotel()
  for (const type of [3, 4, 5]) {
    assert.equal(B.buy(g, type, false), '')
    assert.notEqual(B.buy(g, type, false), '')
    assert.equal(B.buy(g, type, true), '')
    assert.equal(B.feature(reload(g), type)?.premium, true)
  }
  assert.equal(g.rooms.filter(X.rentable).length, 3)
})
test('pause keeps building and agreed wages, stops new arrivals and resumes', () => {
  const g = hotel()
  g.actors.push(M.createActor(1))
  g.computer = true
  g.nextNet = g.nextWalk = 0
  B.startClosing(g, 'closing')
  assert.notEqual(B.negotiate(g, g.actors[1], 40), '')
  assert.equal(B.negotiate(g, g.actors[1], 60), '')
  assert.equal(B.startClosing(g, 'paused'), '')
  const balance = g.money
  M.tick(g, 1500)
  assert.equal(g.money, balance - B.maintenance(g) - 156)
  assert.equal(g.guests.length, 0)
  assert.equal(B.startClosing(g, 'open'), '')
  M.tick(g, 320)
  assert.ok(g.guests.length > 0)
})
test('closure protects unfulfilled stays, moving/cancelling reservations and staff by branch', () => {
  const g = hotel()
  X.openBranch(g, 'City')
  const b = g.company!.others[0]
  g.actors.push(M.createActor(1))
  g.computer = true
  g.guests = [M.createGame().guests[0]]
  const v = g.guests[0]
  Object.assign(v, { online: true, due: 3, budget: 1000 })
  M.book(g, v, 301)
  B.startClosing(g, 'selling')
  assert.ok(B.sell(g))
  assert.equal(B.staffChange(g, 1, b), '')
  assert.equal(b.actors.length, 3)
  assert.equal(B.moveBooking(g, v, b), '')
  assert.equal(v.declinedMove?.[0], X.branchId(b))
  assert.equal(B.cancel(g, v), '')
  assert.equal(b.reservations.length, 0)
  assert.equal(g.reservations.length, 0)
  const original = g.uid
  assert.equal(B.sell(g), '')
  assert.equal(g.name, 'City')
  assert.equal(g.uid, original)
  assert.equal(X.openBranch(g, 'Third'), '')
  assert.deepEqual(X.branches(reload(g)).map(X.branchId), [2, 3])
})
test('sale of last branch retains progress and pays once. Zero hotels, work, borrow, save, reopen and repay', () => {
  let g = hotel()
  const uid = g.uid
  g.money = -4000
  X.state(g).stars = 8
  g.all.guests = 2
  T.manageXP(g)
  const xp = g.team!.members[0].xp[0]
  B.startClosing(g, 'selling')
  const balance = g.money + B.value(g).net
  assert.equal(B.sell(g), '')
  assert.ok(B.sell(g))
  assert.equal(g.money, balance)
  g = reload(g)
  assert.equal(X.branches(g).length, 0)
  assert.equal(X.goals(g)[5].value, 8)
  assert.equal(g.team!.members[0].xp[0], xp)
  assert.equal(B.startShift(g), '')
  M.tick(g, B.config.officeShiftMinutes)
  assert.equal(g.money, balance + B.config.officeShiftPay)
  assert.equal(B.borrow(g), '')
  assert.equal(g.all.earn, B.config.officeShiftPay)
  assert.ok(B.borrow(g))
  g = reload(g)
  assert.equal(X.openBranch(g, 'Reopen', 1), '')
  assert.equal(g.uid, uid)
  assert.ok(!g.office)
  assert.equal(g.money, B.config.reopenReserve)
  g.nextWalk = 1e7
  const first = g.company!.loan!.instalment
  M.tick(g, 1440 - g.time)
  assert.equal(g.money, B.config.reopenReserve - first - M.wages[2])
  assert.ok(reload(g).company!.loan!.remaining > 0)
  assert.equal(g.all.spend, M.wages[2])
  assert.equal(g.calendar!.days[0].spend, M.wages[2])
  assert.equal(g.company!.capital!.length, 4)
  assert.equal(g.company!.capital![0].amount, -first)
  assert.match(panel(g, 'biz:reports')[1], /ชำระเงินกู้ส่วนกลาง/)
  assert.equal(g.calendar!.location, 1)
  assert.equal(g.calendar!.opening, '2026-12-30')
})
test('instant resales lose money even after transfers and stay separate from hotel operations', () => {
  for (const transfer of ['none', 'staff', 'both']) {
    let g = X.showcase('A')
    const cash = g.money,
      totals = { ...g.all }
    assert.equal(X.openBranch(g, 'B'), '')
    X.switchView(g, 2)
    B.startClosing(g, 'selling')
    const a = g.company!.others[0]
    if (transfer !== 'none') assert.equal(B.staffChange(g, M.workerId(g.actors[1]), a), '')
    if (transfer === 'both') assert.equal(B.moveAssets(g, a), '')
    const price = B.value(g).net
    assert.ok(price < economy.branch)
    assert.equal(B.sell(g), '')
    g = reload(g)
    assert.equal(g.money, cash - economy.branch + price)
    assert.deepEqual(g.all, totals)
    assert.deepEqual(g.company!.capital!.map((e) => e.amount), [price, -economy.branch])
    assert.match(panel(g, 'biz:reports')[1], /ขายสุทธิ B/)
  }
})
test('first week is accessible on a later branch, in the office and after reinvestment', () => {
  let g = hotel()
  M.money(g, 'room', 500)
  M.tick(g, 7 * 1440 + 1)
  const week = g.week
  assert.equal(week?.earn, 500)
  const single = reload(g)
  B.startClosing(single, 'selling')
  assert.equal(B.sell(single), '')
  assert.deepEqual(B.firstWeek(reload(single)), week)
  X.openBranch(g, 'B')
  X.switchView(g, 2)
  assert.deepEqual(B.firstWeek(g), week)
  for (let i = 0; i < 2; i++) {
    B.startClosing(g, 'selling')
    assert.equal(B.sell(g), '')
  }
  g = reload(g)
  assert.ok(g.office)
  assert.deepEqual(B.firstWeek(g), week)
  assert.match(panel(g, 'biz:reports')[1], /ผล 7 วันแรก/)
  assert.equal(X.openBranch(g, 'C'), '')
  assert.deepEqual(B.firstWeek(reload(g)), week)
})
test('selling the destination resumes the owner’s held cleaning on return', () => {
  let g = hotel()
  g.rooms[0].dirt.fill(12)
  assert.equal(M.clean(g, 201), '')
  X.openBranch(g, 'B')
  assert.equal(X.travel(g, 2), '')
  assert.equal(g.actors[0].held.length, 1)
  X.switchView(g, 2)
  g.nextWalk = 1e7
  M.tick(g, economy.travelMinutes)
  B.startClosing(g, 'selling')
  assert.equal(B.sell(g), '')
  g = reload(g)
  assert.equal(g.actors[0].current?.kind, 'clean')
  M.tick(g, 200)
  assert.ok(g.rooms[0].dirt.every((n) => n === 0))
})
test('first-week statements include every hotel before and after selling the whole company', () => {
  for (const earlySale of [false, true]) {
    const g = hotel()
    const cash = g.money
    M.money(g, 'Room A', 100)
    assert.equal(X.openBranch(g, 'B'), '')
    X.switchView(g, 2)
    g.nextWalk = g.nextNet = 1e7
    M.money(g, 'Room B', 500)
    X.sync(g)
    if (earlySale) {
      B.startClosing(g, 'selling')
      assert.equal(B.sell(g), '')
    }
    M.tick(g, 7 * 1440 + 1)
    const week = B.firstWeek(g)
    assert.equal(week?.earn, 600)
    assert.equal(week?.last, g.money)
    assert.equal(week?.opening, cash)
    while (!g.office) {
      B.startClosing(g, 'selling')
      assert.equal(B.sell(g), '')
    }
    const office = reload(g)
    assert.deepEqual(B.firstWeek(office), week)
    assert.equal(X.openBranch(office, 'New'), '')
    assert.deepEqual(B.firstWeek(reload(office)), week)
  }
})
