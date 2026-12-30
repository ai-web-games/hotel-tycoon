import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../src/grounds'
import * as M from '../src/game'
import * as B from '../src/business'
import * as K from '../src/market'
import { person } from '../src/art'
import { pack, parseFile } from '../src/storage'
import * as X from '../src/world'
import * as A from '../src/amenities'
import cfg from '../data/grounds.json'

const reload = (g: M.Game) => parseFile(JSON.stringify(pack(g)))
const setup = (kinds: number[] = []) => {
  const g = K.newGame('ทดสอบ', 0, 21)
  g.money = 60000
  G.install(g, kinds)
  return g
}
const advance = (g: M.Game, minutes: number) => {
  for (let i = 0; i < minutes; i++) {
    g.time++
    G.tick(g, 1)
    assert.equal(G.valid(g), true, 'valid at ' + g.time)
  }
}
function run(g: M.Game, cmd: string) {
  const res = G.act(g, 'grounds:' + cmd)
  assert.equal(res.error, undefined, cmd)
  assert.ok(res.page)
  const [title, body] = G.panel(g, res.page)
  assert.ok(title && body)
  assert.doesNotMatch(body, /undefined|NaN/)
  return body
}
function guests(g: M.Game, count = 1) {
  const r = g.rooms[0],
    v = g.guests.shift()!
  Object.assign(v, { room: r.no, people: count, nights: 2 })
  r.stay = v
  return r
}

test('eight plots, branch budget, duplicate confirmations and FIFO construction while play is paused', () => {
  let g = setup()
  g.guests = []
  g.nextWalk = 2000
  const n = g.rooms.length,
    initial = g.money
  for (const wing of ['left', 'right'] as const)
    assert.equal(G.side(g, wing).match(/data-act="grounds:plot/g)?.length, 4)
  assert.match(run(g, 'plot:left:0'), /สระว่ายน้ำ/)
  assert.match(run(g, 'build:0:left:0'), /1,700/)
  assert.match(run(g, 'build:4:left:0'), /ระดับ 3/)
  assert.ok(G.act(g, 'grounds:confirm:4:left:0').error)
  g.site!.budget = 1000
  assert.ok(G.act(g, 'grounds:confirm:0:left:0').error)
  assert.equal(g.money, initial)
  g.site!.budget = 0
  g.decisionHold = true
  run(g, 'confirm:0:left:0')
  run(g, 'confirm:1:right:0')
  assert.ok(G.act(g, 'grounds:confirm:0:left:1').error)
  assert.ok(G.act(g, 'grounds:confirm:2:left:0').error)
  assert.ok(G.act(g, 'grounds:hire:0:0:0:1').error)
  assert.equal(g.money, initial - 3900)
  M.tick(g, 400)
  assert.equal(g.time, 0)
  g = reload(g)
  g.decisionHold = false
  M.tick(g, 60)
  assert.equal(g.grounds!.orders[0].remaining, 150)
  M.tick(g, 151)
  assert.deepEqual(
    g.grounds!.venues.map((v) => v.kind),
    [0],
  )
  assert.equal(g.grounds!.orders[0].remaining, 179)
  g = reload(g)
  M.tick(g, 179)
  assert.equal(g.rooms.length, n)
  assert.deepEqual(
    g.grounds!.venues.map((v) => v.side),
    ['left', 'right'],
  )
  assert.equal(G.value(g), Math.floor(3900 * cfg.resale))
  assert.match(run(g, 'service:1'), /ขาด/)
  assert.match(run(g, 'team:1'), /พ่อครัว/)
  assert.match(run(g, 'team:1'), /พนักงานเสิร์ฟ/)
  assert.match(run(g, 'build:6:right:1'), /ยืนยัน/)
})

test('lift capacity, upgrade queue and daily upkeep round-trip without changing guest inventory', () => {
  let g = setup([0])
  advance(g, 60)
  const rooms = structuredClone(g.rooms)
  assert.equal(G.liftLevel(g), 0)
  for (const [i, level] of cfg.lifts.entries()) {
    run(g, 'confirm:-1:' + i)
    assert.ok(G.act(g, 'grounds:confirm:-1:' + i).error)
    advance(g, level.minutes - 1)
    g = reload(g)
    assert.equal(G.liftLevel(g), i)
    advance(g, 1)
    assert.equal(G.liftStats(g).capacity, level.capacity)
    assert.equal(G.liftStats(g).speed, level.speed)
    assert.ok(G.act(g, 'grounds:confirm:-1:' + i).error)
  }
  assert.deepEqual(g.rooms, rooms)
  const before = g.money
  g.guests = []
  g.time = 1439
  M.tick(g, 1)
  assert.equal(g.money, before - cfg.services[0].upkeep - cfg.lifts.at(-1)!.upkeep)
  const loaded = reload(g)
  G.tick(loaded, 1)
  assert.equal(loaded.money, g.money)
})

test('seven services receive visitors, obey seat and queue limits, and consume each sale once', () => {
  let g = setup(cfg.services.map((_, i) => i))
  g.guests = []
  g.ownerMode = 0
  for (const [k, c] of cfg.services.entries()) {
    run(g, 'outside:' + k)
    for (const role of c.roles) run(g, 'hire:' + k + ':' + role + ':0:1')
  }
  const start = g.money
  for (let minute = 0; minute < 425; minute++) {
    advance(g, 1)
    if (!(minute % 59)) g = reload(g)
    for (const v of g.grounds!.venues) {
      const c = cfg.services[v.kind]
      const queue = v.visits.filter((t) => t.returning === undefined)
      assert.ok(queue.length <= c.capacity + c.queue)
      assert.ok(queue.filter((t) => t.remaining < c.duration).length <= c.capacity)
      if (c.slots) assert.ok(queue.every((t) => t.slot % c.slots === 0))
    }
  }
  const all = g.grounds!.venues
  assert.equal(
    g.money - start,
    all.reduce((a, v) => a + v.revenue, 0),
  )
  for (const v of all) {
    const c = cfg.services[v.kind]
    assert.ok(v.served > 0, c.title)
    assert.equal(v.revenue, v.served * c.fee)
    if (c.stock) assert.equal(v.stock, cfg.pack - v.served)
  }
  const stock = all[2].stock,
    cash = g.money
  run(g, 'stock:2')
  assert.equal(all[2].stock, stock + cfg.pack)
  assert.equal(g.money, cash - cfg.pack * cfg.services[2].stock)
  assert.match(G.side(g, 'right'), /ภัตตาคาร/)
  assert.match(G.side(g, 'left'), /รถรับส่ง/)
})

test('separate family paths through the lobby, original price retained during a visit and on return', () => {
  G.setPerson(person)
  let g = setup([2, 5])
  const r = guests(g, 2)
  run(g, 'hire:2:3:0:1')
  advance(g, 61)
  assert.ok(G.away(g, r.no, 0))
  assert.ok(G.away(g, r.no, 1))
  assert.deepEqual(
    g.grounds!.venues.map((v) => v.visits[0].member),
    [0, 1],
  )
  assert.match(G.lobby(g), /person walking/)
  assert.match(G.side(g, 'right'), /person/)
  assert.deepEqual(G.coverage(g), [0])
  run(g, 'fee:2:1')
  run(g, 'access:5:2')
  run(g, 'toggle:2')
  run(g, 'toggle:5')
  const cash = g.money
  g = reload(g)
  advance(g, 80)
  const paid = g.money
  assert.equal(paid, cash + cfg.services[2].fee + cfg.services[5].fee)
  assert.ok(G.away(g, r.no, 0))
  g = reload(g)
  advance(g, 90)
  assert.equal(g.money, paid)
  assert.ok(!G.away(g, r.no, 0))
  assert.ok(!G.away(g, r.no, 1))
})

test('free and room packages earn no visit charge, while outside guests pay the advertised price', () => {
  for (const mode of [1, 2]) {
    const g = setup([2])
    guests(g)
    run(g, 'access:2:' + mode)
    const before = g.money
    advance(g, 150)
    assert.ok(g.grounds!.venues[0].served)
    assert.equal(g.money, before)
    run(g, 'outside:2')
    advance(g, 120)
    assert.ok(g.money > before)
  }
})

test('role requirements, interviews, qualified relief, leave, paid shifts and an expiring temp', () => {
  let g = setup([2, 1])
  g.guests = []
  g.ownerMode = 0
  run(g, 'outside:1')
  assert.match(run(g, 'post:2:3:0'), /จ้างด่วน/)
  assert.match(run(g, 'resume:2:3:0:1'), /สัมภาษณ์/)
  assert.match(run(g, 'interview:2:3:0:1'), /พนักงานเสิร์ฟ/)
  run(g, 'hire:2:3:0:1')
  assert.ok(G.act(g, 'grounds:hire:2:3:0:1').error)
  assert.match(run(g, 'team:1'), /พ่อครัว · ขาดคน/)
  assert.match(run(g, 'team:1'), /ทีมบริการช่วยแทน/)
  run(g, 'help:2:1')
  assert.match(run(g, 'team:1'), /พนักงานเสิร์ฟ · ขาดคน/)
  advance(g, 50)
  assert.equal(g.grounds!.venues[1].visits.length, 0)
  run(g, 'help:2:1')
  run(g, 'temp:1:1')
  assert.equal(G.wages(g), cfg.roles[3].wage + 30)
  g = reload(g)
  advance(g, 200)
  assert.ok(g.grounds!.venues[1].served > 0)
  run(g, 'toggle:1')
  advance(g, 350)
  assert.equal(g.grounds!.roster.length, 1)
  run(g, 'shift:2:1:1')
  assert.match(run(g, 'worker:2:1'), /18:00–07:00/)
  const before = g.money
  advance(g, 20)
  assert.equal(g.money, before)
  run(g, 'off:2:1:6')
  run(g, 'fire:2:1')
  assert.equal(g.grounds!.roster.length, 0)
})

test('remote services respect closing and sale, malformed saves cannot duplicate venues or visits', () => {
  const g = setup([0, 2])
  g.guests = []
  const second = g.company!.market!.offers[1]
  assert.equal(K.purchase(g, second.id), '')
  assert.equal(g.company!.others.length, 1)
  const other = g.company!.others[0]
  run(other, 'confirm:2:left:0')
  assert.equal(g.grounds!.orders.length, 0)
  run(g, 'outside:0')
  advance(g, 24)
  assert.ok(g.grounds!.venues[0].visits.length)
  assert.equal(B.startClosing(g, 'selling'), '')
  const money = g.money
  advance(g, 100)
  assert.equal(g.money, money)
  assert.equal(g.grounds!.venues[0].visits.length, 0)
  assert.ok(G.act(g, 'grounds:stock:2').error)
  const duplicate = structuredClone(g)
  duplicate.grounds!.venues[1].side = 'left'
  assert.equal(G.valid(duplicate), false)
  assert.equal(B.sell(g), '')
  assert.equal(g.grounds!.venues.length, 0)
  assert.equal(g.grounds!.orders.length, 1)
})

test('overlapping shifts hand off an active spa appointment with no second wage or extra charge', () => {
  let g = setup([4])
  g.guests = []
  g.ownerMode = 0
  advance(g, 60) // Recruit after the previous night's handover has ended.
  run(g, 'hire:4:5:0:0')
  run(g, 'hire:4:5:1:0')
  run(g, 'outside:4')
  const paid = g.money
  advance(g, 680)
  assert.equal(g.grounds!.venues[0].hosts.length, 2)
  g = reload(g)
  advance(g, 45)
  const spa = g.grounds!.venues[0]
  assert.equal(spa.hosts.length, 1)
  assert.equal(spa.hosts[0].key, -2)
  assert.ok(spa.hosts[0].since < 780)
  assert.equal(g.money, paid + spa.revenue)
  assert.equal(spa.revenue, spa.served * cfg.services[4].fee)
  assert.deepEqual(G.problems(g), [])
})

test('service level changes, crew hours, branch budget, roster guard and reuse of a demolished plot', () => {
  let g = setup([0])
  g.guests = []
  g.ownerMode = 0
  const base = A.benefits(g)
  assert.match(run(g, 'service:0'), /ข้อมูลเชิงลึก/)
  assert.match(run(g, 'details:0'), /คะแนน|โบนัสรีวิว/)
  assert.match(run(g, 'upgrade:0'), /6 ที่ → 7 ที่/)
  g.site!.budget = 1
  assert.ok(G.act(g, 'grounds:authorize:0:upgrade:1').error)
  g.site!.budget = 0
  const cash = g.money
  g.nextWalk = g.nextNet = 4000
  g.time = 830
  run(g, 'authorize:0:upgrade:1')
  assert.equal(g.money, cash - 850)
  assert.equal(A.benefits(g).review, 0)
  assert.ok(G.act(g, 'grounds:authorize:0:upgrade:1').error)
  advance(g, 10)
  assert.equal(g.grounds!.orders[0].remaining, 80)
  assert.match(run(g, 'service:0'), /รอช่าง 07:00/)
  assert.doesNotMatch(G.side(g, 'left'), /class="person/)
  g = reload(g)
  M.tick(g, 660)
  assert.equal(g.time, 1500)
  assert.equal(g.grounds!.orders[0].remaining, 80)
  advance(g, 80)
  assert.equal(g.grounds!.venues[0].level, 2)
  assert.ok(A.benefits(g).review > base.review)
  assert.ok(A.benefits(g).priceAt(2) > base.priceAt(2))
  assert.ok(G.act(g, 'grounds:authorize:0:upgrade:1').error)
  run(g, 'authorize:0:upgrade:2')
  advance(g, cfg.upgrades[1].minutes)
  assert.match(run(g, 'service:0'), /ระดับสูงสุด/)
  assert.ok(G.act(g, 'grounds:authorize:0:upgrade:3').error)
  run(g, 'hire:0:0:0:0')
  assert.match(run(g, 'demolish:0'), /จัดการพนักงาน/)
  assert.ok(G.act(g, 'grounds:authorize:0:demolish:3').error)
  run(g, 'fire:0:1')
  run(g, 'authorize:0:demolish:3')
  assert.ok(G.act(g, 'grounds:confirm:2:left:0').error)
  g = reload(g)
  advance(g, cfg.demolition.minutes)
  assert.equal(g.grounds!.venues.length, 0)
  run(g, 'confirm:2:left:0')
  advance(g, cfg.services[2].minutes)
  assert.equal(g.grounds!.venues[0].kind, 2)
  assert.equal(g.grounds!.venues[0].level, 1)
})

test('two 13 hour service shifts cover both handovers and preserve legacy schedules until changed', () => {
  let g = setup([2])
  g.guests = []
  g.ownerMode = 0
  assert.ok(G.act(g, 'grounds:hire:2:3:2:0').error)
  run(g, 'hire:2:3:0:0')
  run(g, 'hire:2:3:1:0')
  const coverage = () => (run(g, 'team:2').match(/· เข้าเวร/g) ?? []).length
  for (const [t, n] of [
    [0, 2],
    [59, 2],
    [60, 1],
    [719, 1],
    [720, 2],
    [779, 2],
    [780, 1],
    [1439, 1],
    [1440, 2],
    [1500, 1],
  ]) {
    g.time = t
    assert.equal(coverage(), n, 'time ' + t)
  }
  g.time = 0 // The coverage checks only sampled the clock without closing the books.
  const old = g.grounds!.roster[1]
  delete old.twoShift
  old.shift = 2
  delete g.grounds!.venues[0].level
  g = reload(g)
  assert.match(run(g, 'team:2'), /กะเดิม 21:00–06:00/)
  run(g, 'shift:2:2:1')
  assert.match(run(reload(g), 'team:2'), /18:00–07:00/)
})

test('room crews and a second contractor keep their exact progress while off duty, including save and reload', () => {
  let g = setup()
  g.time = 660
  g.nextWalk = g.nextNet = 4000
  g.guests = []
  for (const n of [201, 301]) assert.equal(M.buy(g, 1, n), '')
  assert.equal(X.hireCrew(g, 301), '')
  M.tick(g, 180)
  assert.equal(g.time, 840)
  const progress = () => [201, 301].map((n) => M.renovation(g, n)!.percent)
  const atClose = progress()
  assert.ok(atClose.every((x) => x > 0 && x < 100))
  assert.deepEqual(M.crewPositions(g), [])
  assert.equal(M.renovation(g, 201)?.working, false)
  g = reload(g)
  M.tick(g, 660)
  assert.equal(g.time, 1500)
  assert.deepEqual(progress(), atClose)
  assert.ok(M.crewPositions(g).every((p) => p.working))
  M.tick(g, 185)
  assert.equal(g.renovations.length, 0)
  assert.ok([201, 301].every((n) => M.getRoom(g, n).upgraded))
})

test('a booked visit must leave before a service can be upgraded or removed', () => {
  const g = setup([0])
  g.guests = []
  run(g, 'outside:0')
  advance(g, 24)
  assert.ok(g.grounds!.venues[0].visits.length)
  for (const op of ['upgrade', 'demolish']) assert.ok(G.act(g, 'grounds:authorize:0:' + op + ':1').error)
  run(g, 'toggle:0')
  advance(g, 200)
  run(g, 'authorize:0:upgrade:1')
  advance(g, 90)
  assert.equal(g.grounds!.venues[0].enabled, false)
})

test('guest rooms have staggered sleep hours, turn the light off during sleep and respect the switch on waking', () => {
  const g = setup()
  const guest = g.guests.shift()!
  const slots = Array.from({ length: 55 }, (_, i) =>
    M.sleepSchedule(g, 201 + Math.floor(i / 5) * 100 + (i % 5), { ...guest, id: i + 1 }),
  )
  for (const key of ['bed', 'rise'] as const) assert.equal(new Set(slots.map((s) => s[key])).size, 55)
  const room = g.rooms[0]
  room.stay = { ...guest, room: room.no, nights: 2, checkedInAt: 0 }
  room.light = 'on'
  const { bed, rise } = M.sleepSchedule(g, room.no, guest)
  g.time = bed + 1
  assert.equal(M.roomScene(g, room).lit, false)
  g.time = 1440 + rise - 1
  assert.equal(M.roomScene(g, room).pose, 'sleep')
  g.time++
  assert.equal(M.roomScene(g, room).lit, true)
})
