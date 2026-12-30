import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/game'
import * as K from '../src/market'
import * as G from '../src/grounds'
import * as X from '../src/world'
import * as C from '../src/calendar'
import { pack, parseFile } from '../src/storage'
import { personalities } from '../src/data'

const reload = (g: M.Game) => parseFile(JSON.stringify(pack(g)))
function setup(online = false, kind = 2) {
  const g = K.newGame('เสนอราคา', 0, 21)
  g.ownerMode = 0
  g.computer = online
  g.nextWalk = g.nextNet = 800
  const r = g.rooms[0],
    v = g.guests[0]
  Object.assign(v, { online, kind, budget: 600, nights: 2, due: online ? 2 : 1 })
  if (online) {
    delete v.arrivedAt
    v.requestedAt = 0
    v.eta = 420
  }
  r.rate = 650
  return { g, v, r }
}
test('each personality has its own limit and the same room can justify a larger budget with free amenities', () => {
  for (const p of personalities) {
    const { g, r, v } = setup(true, p.id)
    v.budget = 500
    const limit = (v.budget * (100 + p.extraBudgetPct)) / 100
    assert.ok(M.acceptsQuote(g, r, v, limit))
    assert.equal(M.acceptsQuote(g, r, v, limit + 1), false)
  }
  const { g, r, v } = setup(true, 3)
  const base = X.estimate(r, g)
  v.budget = base - 10
  r.rate = base + 10
  assert.equal(M.acceptsQuote(g, r, v), false)
  G.install(g, [0])
  g.grounds!.venues[0].access = 1
  assert.equal(M.acceptsQuote(g, r, v), true)
  assert.equal(M.book(g, v, r.no), '')
  assert.equal(v.budget, base - 10)
  assert.equal(v.rate, base + 10)
  const bill = C.total(v)
  r.rate += 100
  assert.equal(C.total(reload(g).reservations[0]), bill)
})

test('walk-in can accept a higher rate, counter, or switch rooms without paying twice', () => {
  const accepted = setup()
  const cash = accepted.g.money
  assert.equal(M.serve(accepted.g, accepted.v, accepted.r.no), '')
  M.tick(accepted.g, 50)
  assert.equal(accepted.g.money, cash + 1300)
  assert.equal(reload(accepted.g).history[0].rate, 650)
  const { g, v, r } = setup(false, 3)
  r.rate = 1300
  assert.equal(M.serve(g, v, r.no), '')
  M.tick(g, 50)
  assert.equal(g.issue?.type, 'offer')
  assert.equal(g.money, cash)
  const saved = reload(g)
  M.answer(saved, true)
  assert.equal(saved.money, cash + v.budget * v.nights)
  assert.ok(M.canReoffer(g, v))
  M.answer(g, true, true)
  assert.equal(v.room, 0)
  assert.equal(v.nightly, undefined)
  assert.equal(g.money, cash)
  const rooms = M.allowed(g, v)
  assert.equal(rooms.length, 1)
  assert.notEqual(rooms[0].no, r.no)
  rooms[0].rate = 500
  assert.equal(M.serve(g, v, rooms[0].no), '')
  M.tick(g, 50)
  assert.equal(g.history.length, 1)
  assert.equal(g.money, cash + 1000)
})
test('online counteroffers require approval and cannot override a conflicting reservation', () => {
  const { g, v, r } = setup(true, 0)
  const cash = g.money
  r.rate = 1600
  assert.ok(M.book(g, v, r.no))
  assert.equal(g.reservations.length, 0)
  assert.equal(v.room, 0)
  assert.equal(g.guests[0], v)
  assert.ok(M.book(g, v, r.no, v.budget + 1))
  assert.equal(M.book(g, v, r.no, M.counterRate(g, r, v)), '')
  assert.equal(g.money, cash)
  assert.equal(C.total(reload(g).reservations[0]), 1200)
  const next = { ...v, room: 0, booked: false, id: ++g.seq }
  g.guests.push(next)
  assert.ok(M.book(g, next, r.no, v.budget))
  assert.equal(g.reservations.length, 1)
})
test('auto booking tries a reasonable upgrade before turning the guest away', () => {
  const { g, r, v } = setup(true)
  g.ownerMode = 2
  g.autoBook = true
  for (const o of g.rooms) if (o !== r) o.rate = 1800
  M.tick(g, 1)
  assert.equal(g.reservations[0]?.id, v.id)
  assert.equal(g.reservations[0]?.rate, 650)
  assert.equal(g.history.length, 0)
})
