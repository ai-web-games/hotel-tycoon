import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../src/grounds'
import * as M from '../src/game'
import * as B from '../src/business'
import * as K from '../src/market'
import { person } from '../src/art'
import { pack, parseFile } from '../src/storage'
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
  assert.match(run(g, 'worker:2:1'), /13:00–22:00/)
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
  run(g, 'hire:4:5:0:0')
  run(g, 'hire:4:5:1:0')
  run(g, 'outside:4')
  const paid = g.money
  advance(g, 440)
  assert.equal(g.grounds!.venues[0].hosts.length, 2)
  g = reload(g)
  advance(g, 45)
  const spa = g.grounds!.venues[0]
  assert.equal(spa.hosts.length, 1)
  assert.equal(spa.hosts[0].key, -2)
  assert.ok(spa.hosts[0].since < 480)
  assert.equal(g.money, paid + spa.revenue)
  assert.equal(spa.revenue, spa.served * cfg.services[4].fee)
  assert.deepEqual(G.problems(g), [])
})
