import assert from 'node:assert/strict'
import test from 'node:test'
import * as M from '../src/game'
import * as X from '../src/world'
import * as T from '../src/team'
import { pack, parseFile } from '../src/storage'
import { economy as E, goals } from '../src/data'
function hotel() {
  const g = M.createGame()
  g.guests = []
  g.money = 60000
  g.actors[0].current = null
  g.rooms[0].dirt.fill(0)
  g.nextWalk = 20000
  g.nextNet = 20000
  return g
}
function reload(g: M.Game) {
  return parseFile(JSON.stringify(pack(g)))
}
test('4: build either an empty floor or a room in one order, charge once, walk up to room 401', () => {
  for (const empty of [true, false]) {
    let g = hotel()
    M.tick(g, 60)
    if (empty) {
      assert.equal(X.order(g, 401, X.emptyLayout()), '')
      M.tick(g, Math.ceil(M.workStart({ from: 0, to: 401, started: 1 })) + 211)
      assert.equal(X.state(g).floor, 4)
      assert.equal(X.rentable(M.getRoom(g, 401)), false)
    }
    const l = X.preset(2, false),
      q = X.quote(g, 401, l)
    assert.equal(q.floor, !empty)
    assert.equal(X.order(g, 401, l), '')
    assert.equal(
      M.allowed(g, M.createGame().guests[0]).some((r) => r.no === 401),
      false,
    )
    M.tick(g, 45)
    const cash = g.money
    g = reload(g)
    M.tick(g, 455)
    const r = M.getRoom(g, 401)
    assert.equal(r.build, undefined)
    assert.equal(cash, 60000 - 4770)
    assert.equal(cash, g.money)
    assert.equal(X.capacity(r), 3)
    assert.equal(X.quote(g, 402, l).floor, false)
    const v = { ...M.createGame().guests[0], id: ++g.seq, expires: 2000, budget: 4000, kind: 2 }
    g.guests = [v]
    assert.equal(M.serve(g, v, 401), '')
    M.tick(g, 51)
    assert.ok(M.trip(g, r)?.traveling)
    g = reload(g)
    M.tick(g, 150)
    assert.equal(M.getRoom(g, 401).stay?.id, v.id)
    assert.equal(M.trip(g, M.getRoom(g, 401))?.traveling ?? false, false)
  }
})
test('4: 70 percent minimum, cancellation, stock return and bulk rate overrides', () => {
  const g = hotel(),
    s = X.state(g),
    l = X.preset(2, false)
  s.inventory = [60, 75, 96].map((hp) => ({ kind: 1, pos: 0, hp }))
  const before = JSON.stringify(s.inventory),
    q = X.quote(g, 401, l)
  assert.equal(q.used[0].hp, 75)
  assert.equal(JSON.stringify(s.inventory), before)
  assert.equal(X.order(g, 401, l), '')
  assert.equal(M.cancelRenovation(g, 401), '')
  assert.equal(g.money, 60000)
  assert.deepEqual(s.inventory.map((p) => p.hp).sort(), [60, 75, 96])
  X.setRates(g, 301, 900, 0)
  X.setRates(g, 302, 880, 1)
  assert.equal(M.getRoom(g, 301).rate, 900)
  X.setRates(g, 302, 820, 2, true)
  assert.ok(g.rooms.every((r) => r.rate === 820))
})
test('4: extra contractors preserve jobs across saves, never consume an occupied room', () => {
  let g = hotel()
  M.buy(g, 1, 201)
  X.order(g, 401, X.preset(0, true))
  M.tick(g, 2)
  assert.equal(X.hireCrew(g, 401), '')
  assert.ok(X.hireCrew(g, 401))
  M.tick(g, 50)
  g = reload(g)
  assert.equal(g.extras?.length, 1)
  M.tick(g, 500)
  g = reload(g)
  assert.equal(g.renovations.length, 0)
  assert.ok(M.getRoom(g, 201).upgraded)
  assert.equal(X.vacant(g, 402, false), false)
})
test('4: a private room cannot be sold and a better bed restores more energy', () => {
  const amounts = [0, 1].map((kind) => {
    const g = hotel(),
      r = M.getRoom(g, 201)
    r.layout = { type: 3, wide: true, items: [{ kind, hp: 100, pos: 2 }] }
    assert.ok(!M.allowed(g, M.createGame().guests[0]).includes(r))
    g.actors[0].energy = 5
    assert.equal(M.rest(g, 201), '')
    M.tick(g, 80)
    return g.actors[0].energy
  })
  assert.ok(amounts[1] > amounts[0])
})
test('6: forecast includes in-house and incoming laundry, sends only two missing sets', () => {
  const g = hotel(),
    s = X.state(g)
  M.getRoom(g, 201).layout = X.preset(4, true)
  s.reserve = 8
  s.autoWash = true
  g.linen = 3
  g.dirty = 5
  s.laundry = [
    { inside: true, count: 2, due: 120 },
    { inside: false, count: 1, due: 100 },
  ]
  assert.equal(X.need(g).want, 2)
  M.tick(g, 30)
  assert.equal(g.dirty, 3)
  assert.equal(g.money, 59910)
  assert.equal(X.need(g).want, 0)
  const fresh = reload(g)
  M.tick(fresh, 100)
  assert.equal(fresh.linen, 8)
})
test('6: automatic supply order respects both caps and no double charge after approval', () => {
  let g = hotel()
  const s = X.state(g)
  s.system = s.autoBuy = true
  s.limits[1] = 1000
  s.budget = 10
  g.kits = 0
  M.tick(g, 12)
  assert.equal(g.kits, 0)
  assert.equal(M.isPaused(g), false)
  const v = {
    ...M.createGame().guests[0],
    id: ++g.seq,
    online: true,
    booked: true,
    room: 201,
    due: 1,
    eta: 90,
    rate: 800,
  }
  g.reservations = [v]
  M.tick(g, 20)
  assert.ok(M.isPaused(g))
  g = reload(g)
  X.answer(g, true)
  assert.equal(g.kits, 8)
  assert.equal(g.money, 59760)
  M.tick(g, 30)
  assert.equal(g.money, 59760)
})
test('6: condition loss, technician or owner repair, no inventory decay', () => {
  let g = hotel()
  const r = M.getRoom(g, 201)
  r.layout = X.preset(2, true)
  X.wear(r, { ...M.createGame().guests[0], kind: 2, people: 3, nights: 4 })
  assert.ok(r.layout.items[0].hp < 100)
  assert.equal(X.fix(g, 201, r.layout.items[0].pos), '')
  M.tick(g, 22)
  g = reload(g)
  M.tick(g, 100)
  assert.equal(M.getRoom(g, 201).layout!.items[0].hp, 100)
})
test('7: staffed night desk, sleeping owner and closed walk-in policy', () => {
  for (const open of [true, false]) {
    const g = hotel(),
      s = X.state(g)
    M.buy(g, 3)
    s.night = open ? 1 : 2
    s.wake = 2
    g.time = 1138
    g.nextWalk = 1139
    M.rest(g, 0)
    M.tick(g, 4)
    assert.equal(g.guests.length, open ? 1 : 0)
    assert.ok(!M.isPaused(g))
    if (open) assert.equal(g.actors[1].current?.kind, 'serve')
    assert.equal(g.actors[0].current?.kind, 'rest')
  }
})
test('10: single identity, clock, budget and distinct ledgers, pause and resume mid-trip', () => {
  let g = hotel()
  M.buy(g, 2)
  const job = g.rooms[0]
  job.dirt.fill(24)
  M.clean(g, 201)
  M.tick(g, 50)
  const remaining = job.dirt.reduce((a, b) => a + b, 0)
  assert.ok(remaining < 120)
  const uid = g.uid
  assert.equal(X.openBranch(g, 'ภูเขา'), '')
  const b = g.company!.others[0]
  b.nextWalk = 20000
  assert.equal(X.switchView(g, 2), '')
  assert.equal(g.uid, uid)
  assert.equal(g.absent, true)
  assert.equal(X.travel(g, 2), '')
  M.tick(g, 25)
  assert.ok(g.company?.others[0].actors[1].current)
  assert.equal(g.company?.others[0].time, g.time)
  X.eachBranch(g, (b) => X.raise(b, 'info:1', 'ด่วน', 'รายการ', 'รับทราบ', 'ปิด'))
  const time = g.time
  M.tick(g, 30)
  assert.equal(g.time, time)
  X.answer(X.blocker(g)!, true)
  g = reload(g)
  M.tick(g, 10)
  assert.equal(g.time, time)
  X.answer(X.blocker(g)!, true)
  M.tick(g, 35)
  assert.ok(!g.absent && !g.company?.journey)
  assert.equal(X.branches(g).filter(X.availableOwner).length, 1)
  assert.equal(g.all.spend, 0)
  assert.equal(X.award(g, 4), '')
  const cash = g.money
  g = reload(g)
  assert.ok(X.award(g, 4))
  assert.equal(g.money, cash)
  assert.equal(X.switchView(g, 1), '')
  assert.equal(g.money, cash)
})
test('10: conflicting simultaneous charges recalculate available cash on remote approval', () => {
  let g = hotel()
  X.openBranch(g, 'ภูเขา')
  g.money = 150
  for (const b of X.branches(g)) {
    const s = X.state(b)
    s.system = s.autoBuy = true
    s.fill = 4
    s.reorder = 1
    b.kits = 1
    s.limits[1] = 0
    X.raise(b, 'auto:1', 'ด่วน', 90, 'รับทราบ', 'ปิด')
  }
  let b = X.blocker(g)!
  X.remote(g, b, () => X.answer(b, true))
  assert.equal(g.money, 60)
  g = reload(g)
  b = X.blocker(g)!
  assert.equal(b.money, 60)
  X.remote(g, b, () => X.answer(b, true))
  assert.equal(g.money, 60)
  assert.equal(b.kits, 1)
})
test('10: reject corrupted duplicated owner, room id or unknown furniture', () => {
  const g = hotel()
  X.openBranch(g, 'เหนือ')
  const b = g.company!.others[0]
  b.absent = false
  assert.throws(() => reload(g))
  b.absent = true
  g.rooms[0].layout = X.preset(3, true)
  g.rooms[0].layout.items[0].kind = 99
  assert.throws(() => reload(g))
})

test('10: seven-day multi-site simulation including night shifts, imports and decisions', () => {
  let g = X.showcase('ตัวอย่าง')
  assert.equal(X.openBranch(g, 'สาขา 2'), '')
  for (const b of X.branches(g)) {
    const s = X.state(b)
    s.system = s.autoBuy = s.autoWash = true
    s.night = 1
    s.wake = 2
    s.fullPolicy = 2
    T.teamScreen(b, 'team')
  }
  let guards = 0,
    reports = 0
  while (g.time < 10080 && guards++ < 2600) {
    const b = X.blocker(g)
    if (!b) M.tick(g, Math.min(18, 10080 - g.time))
    else if (b.issue) X.remote(g, b, () => M.answer(b, b.issue?.type === 'wage'))
    else if (b.pending?.length) X.remote(g, b, () => X.answer(b, true))
    else {
      for (const item of X.branches(g)) item.report = null
      reports++
    }
    if (guards % 5 === 0) g = reload(g)
    if (guards % 35 === 0 && !X.blocker(g)) {
      if (!g.company!.journey)
        X.travel(
          g,
          X.branches(g).find((o) => o.absent) === g ? X.branchId(g) : X.branchId(g.company!.others[0]),
        )
      X.switchView(g, X.branchId(g.company!.others[0]))
    }
  }
  assert.equal(g.time, 10080)
  assert.equal(reports, 0)
  assert.ok(X.branches(g).every((b) => b.calendar!.days.length === 7))
  assert.ok(X.branches(reload(g)).every((b) => b.week?.week && b.all.guests > 0))
})
test('4: occupied room keeps its stay, queues a new layout, returns old furniture to inventory', () => {
  let g = hotel(),
    r = g.rooms[1]
  r.layout = X.preset(1, false)
  r.stay = { ...M.createGame().guests[0], room: r.no, id: ++g.seq, nights: 1 }
  assert.equal(X.order(g, r.no, X.preset(0, false)), '')
  M.tick(g, 120)
  assert.equal(g.crew, null)
  assert.ok(r.stay)
  g = reload(g)
  g.time = 1680
  M.tick(g, 300)
  assert.equal(g.rooms[1].layout?.type, 0)
  assert.ok(g.site?.inventory.some((p) => p.kind === 8))
})

function urgentBooking() {
  const g = hotel()
  g.time = 8
  g.reservations = [
    {
      ...M.createGame().guests[0],
      id: ++g.seq,
      online: true,
      booked: true,
      room: 201,
      due: 1,
      eta: 90,
      rate: 800,
    },
  ]
  X.state(g).budget = 1
  return g
}

test('6: reserving a kit during the scan requires approval of the higher order before spending', () => {
  let g = urgentBooking()
  const s = X.state(g)
  s.system = s.autoBuy = true
  g.kits = 2
  g.rooms[0].dirt[4] = 24
  g.actors.push(M.createActor(1))
  g.autoClean = true
  M.tick(g, 1)
  assert.equal(M.stock(g).kits, 1)
  assert.equal(g.pending?.[0].amount, 180)
  g = reload(g)
  X.answer(g, true)
  assert.equal(g.money, 60000)
  assert.equal(g.pending?.[0].amount, 210)
  g = reload(g)
  X.answer(g, true)
  assert.equal(g.money, 59790)
  assert.equal(M.stock(g).kits, 8)
  assert.equal(g.site?.used[1], 210)
})

test('6: validate laundry quotes, reprice legacy approvals and respect updated reserve policy', () => {
  let g = urgentBooking()
  g.rooms[1].layout = X.preset(4, true)
  X.state(g).autoWash = true
  g.linen = 2
  g.dirty = 4
  M.tick(g, 1)
  assert.equal(g.pending?.[0].amount, 45)
  g.pending![0].amount = 450
  assert.throws(() => reload(g))
  g.pending![0].amount = -1
  assert.throws(() => reload(g))
  delete g.pending![0].amount
  g = reload(g)
  X.answer(g, true)
  assert.equal(g.money, 60000)
  assert.equal(g.pending?.[0].amount, 45)
  X.state(g).reserve = 4
  X.answer(g, true)
  assert.equal(g.dirty, 4)
  assert.equal(g.pending?.[0].amount, 135)
  X.state(g).reserve = 3
  X.answer(g, true)
  assert.equal(g.money, 59910)
  assert.equal(g.site?.used[2], 90)
  assert.equal(g.dirty, 2)
})

test('6: in-house laundry checks the configured rate against the remaining branch budget', () => {
  const price = E.inHouseWash
  try {
    E.inHouseWash = 30
    const g = hotel()
    g.rooms[1].layout = X.preset(4, true)
    g.actors.push(M.createActor(4))
    const s = X.state(g)
    s.autoWash = true
    s.budget = 29
    M.tick(g, 10)
    assert.equal(g.dirty, 1)
    s.budget = 30
    M.tick(g, 10)
    assert.equal(g.dirty, 0)
    assert.equal(s.spent, 30)
  } finally {
    E.inHouseWash = price
  }
})

test('10: reports and daily openings share final cash after all payroll, from either view', () => {
  for (const view of [1, 2])
    for (const day of [1, 7])
      for (const cash of [5000, 0]) {
        let g = hotel()
        g.actors.push(M.createActor(1))
        X.openBranch(g, 'เมือง')
        X.switchView(g, view)
        g.money = cash
        for (const b of X.branches(g)) b.time = day * 1440 - 1
        M.tick(g, 1)
        for (let i = 0; i < (cash ? 0 : 2); i++) {
          g = reload(g)
          const b = X.blocker(g)!
          assert.equal(b.issue?.type, 'wage')
          X.remote(g, b, () => M.answer(b, i === 0))
        }
        g = reload(g)
        const closing = cash - M.wages[1] - M.wages[2]
        for (const b of X.branches(g)) {
          assert.equal(b.money, closing)
          assert.equal(b.report?.last, closing)
          assert.equal(b.daily.opening, closing)
          if (day === 7) assert.equal(b.week?.last, closing)
        }
      }
})

test('10: reject mismatched network identities, partial reports and unknown goal ids', () => {
  const g = hotel()
  X.openBranch(g, 'เมือง')
  const b = g.company!.others[0]
  b.uid = 'other'
  assert.throws(() => reload(g))
  b.uid = g.uid
  for (const ids of [g.company!.goals, g.company!.awards]) {
    ids.push(goals.length)
    assert.throws(() => reload(g))
    ids.pop()
  }
  g.time = b.time = 1439
  M.tick(g, 1)
  g.report = null
  assert.throws(() => reload(g))
  X.switchView(g, 2)
  assert.throws(() => reload(g))
})

test('10: management XP follows the owner while viewing another branch and in transit', () => {
  let g = hotel()
  X.openBranch(g, 'เมือง')
  const destination = g.company!.others[0]
  X.remote(g, destination, () => T.manageXP(destination))
  X.switchView(g, 2)
  T.manageXP(g)
  assert.equal(g.company!.others[0].team?.members[0].xp[0], 3)
  assert.equal(X.travel(g, 2), '')
  T.manageXP(g)
  g.company!.journey!.end = g.time + 1441
  assert.throws(() => reload(g))
  g.company!.journey!.end = g.time + 1440
  g = reload(g)
  g.time = g.company!.journey!.end
  X.advanceTrip(g)
  assert.equal(g.team?.members[0].xp[0], 4)
})
