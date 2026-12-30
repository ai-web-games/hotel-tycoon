import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/game'
import * as X from '../src/world'
import * as R from '../src/rooms'
import * as P from '../src/plot'
import * as G from '../src/grounds'
import * as L from '../src/lift'
import { newGame } from '../src/market'
import { pack, parseFile } from '../src/storage'
import grid from '../data/building.json'

const reload = (g: M.Game) => parseFile(JSON.stringify(pack(g)))
function setup() {
  const g = newGame('ทดลอง', 0, 71)
  g.guests = []
  g.money = 100000
  g.nextWalk = 4000
  return g
}
function finish(g: M.Game, n: number) {
  X.finishBuild(g, M.getRoom(g, n))
  g.renovations = g.renovations.filter((r) => r !== n)
}
for (const widths of [[1, 1, 1, 1, 1], [2, 2, 1], [3, 2], [5]])
  test('five cells on a new floor: ' + widths.join('+'), () => {
    let g = setup()
    let slot = 1
    for (const span of widths) {
      const n = P.roomNo(g, 4)
      const layout = { ...X.preset(0, span >= 3), slot, span }
      const cap = grid.beds[span]
      layout.items = Array.from({ length: 5 }, (_, pos) => ({ kind: 1, hp: 100, pos }))
      assert.equal(X.layoutCapacity(layout), cap)
      const cost = X.quote(g, n, layout).cost,
        money = g.money
      assert.equal(X.order(g, n, layout), '')
      assert.equal(g.money, money - cost)
      assert.equal(P.fits(g, 4, slot, 1), false)
      assert.ok(X.order(g, n, layout))
      g = reload(g)
      assert.equal(g.money, money - cost)
      finish(g, n)
      g = reload(g)
      assert.equal(X.capacity(M.getRoom(g, n)), cap)
      slot += span
    }
    for (let i = 1; i <= 5; i++) assert.equal(P.fits(g, 4, i, 1), false)
    if (widths.length > 1) {
      M.getRoom(g, 402).layout!.slot = 1
      assert.throws(() => reload(g))
    }
  })
test('room drafts separate instant decoration from contractor work and retain inventory on cancellation', () => {
  let g = setup()
  const n = g.rooms[0].no
  const run = (s: string) => assert.ok(!R.act(g, 'space:' + s).error, s)
  run('decorate:' + n)
  const inventory = X.state(g).inventory
  inventory.push({ kind: 3, hp: 99, pos: 0 })
  const cash = g.money,
    old = g.rooms[0].layout!.items.length
  run('add:3')
  run('confirm')
  assert.equal(g.money, cash)
  assert.equal(g.rooms[0].layout!.items.length, old + 1)
  assert.equal(g.rooms[0].build, undefined)
  run('decorate:' + n)
  run('add:5')
  run('add:1')
  run('save')
  run('confirm')
  g = reload(g)
  assert.equal(g.rooms[0].layout!.items.length, old + 2)
  assert.equal(g.rooms[0].build?.layout.items.length, old + 3)
  assert.equal(X.state(g).plans.length, 1)
  X.cancelOrder(g, n)
  assert.equal(g.money, cash - X.prices[5])
  assert.equal(reload(g).rooms[0].layout!.items.length, old + 2)
})
test('reserved lift, full cabin fallback, twelve floors and a save during a ride', () => {
  let g = setup()
  for (let f = 4; f <= 12; f++) {
    const l = { ...X.preset(0, true), span: 3, slot: 1 }
    assert.equal(X.order(g, 100 * f + 1, l), '')
    finish(g, 100 * f + 1)
  }
  G.install(g, [], 1)
  const start: M.Point = [200, 461],
    end = P.target(g, 1201)
  assert.equal(L.reserve(g, start, end, 8, 10), 0)
  assert.ok(L.reserve(g, start, end, 2, 10))
  assert.equal(L.reserve(g, start, end, 1, 10), 0)
  const ride = g.cabin!
  g.time = (ride.depart + ride.end) / 2
  g = reload(g)
  assert.ok(Math.abs(L.height(g.cabin, g.time) - (461 + end[1]) / 2) < 0.0001)
  assert.equal(X.state(g).floor, 12)
  assert.ok(X.order(g, 1301, X.emptyLayout()))
})
test('folded decisions keep time stopped across save, stock purchases and final response', () => {
  let g = setup()
  for (const k of [1, 2]) X.raise(g, 'wake:' + k, 'รอคำตอบ', 'ปลุกไหม', 'ตกลง', 'พัก')
  g.folded = g.decisionHold = true
  const before = g.time,
    money = g.money
  M.tick(g, 12)
  assert.equal(g.time, before)
  M.buy(g, 4)
  assert.ok(g.money < money)
  X.answer(g, false)
  g = reload(g)
  assert.equal(g.pending?.length, 1)
  X.answer(g, false)
  M.tick(g, 20)
  assert.equal(g.time, before)
  g.decisionHold = false
  M.tick(g, 2)
  assert.equal(g.time, before + 2)
})
test('new company can autosave during construction, cleaning, group stays and closing', () => {
  let g = setup()
  G.install(g, [], 2)
  g.nextWalk = 1
  assert.equal(X.order(g, 401, { ...X.preset(1, true), slot: 1, span: 5 }), '')
  for (let i = 0; i < 360; i++) {
    M.tick(g, 10)
    const b = X.blocker(g)
    if (b?.issue) M.answer(b, false)
    else if (b) X.answer(b, false)
    g = reload(g)
  }
  assert.ok(g.time > 2900)
  assert.equal(M.getRoom(g, 401).build, undefined)
})
