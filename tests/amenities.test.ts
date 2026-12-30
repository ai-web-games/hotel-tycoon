import test from 'node:test'
import assert from 'node:assert/strict'
import * as A from '../src/amenities'
import * as M from '../src/game'
import * as C from '../src/calendar'
import * as G from '../src/grounds'
import * as X from '../src/world'
import * as K from '../src/market'
import { validateGrowth, economy } from '../src/data'
import { pack, parseFile } from '../src/storage'
import config from '../data/amenities.json'
import area from '../data/grounds.json'

function setup(kinds: number[] = [], lift = 0) {
  const g = K.newGame('โรงแรมริมทะเล', 0, 21)
  g.calendar!.opening = '2026-10-10'
  g.calendar!.location = 0
  g.ownerMode = 0
  G.install(g, kinds, lift)
  return g
}

test('each advertised venue raises appraisals and a real check-in review under every access policy', () => {
  for (const b of config.services) {
    for (const access of [0, 1, 2]) {
      const g = setup([b.kind])
      const r = g.rooms[0],
        v = g.guests[0]
      const base = M.estimate(r)
      const rate = M.estimate(r, g)
      assert.equal(G.act(g, 'grounds:access:' + b.kind + ':' + access).error, undefined)
      assert.ok(rate > base)
      assert.equal(X.quote(g, r.no, r.layout!).estimated, rate)
      assert.equal(r.rate, base)
      assert.equal(A.benefits(g).priceAt(2), b.price)
      assert.deepEqual(
        Object.entries(A.benefits(g).mix)
          .filter(([, n]) => n > 0)
          .sort(),
        Object.entries(b.mix).sort(),
      )
      assert.equal(X.state(g).stars, 0)
      r.rate = rate
      r.custom = true
      v.kind = 3
      v.budget = rate
      const cash = g.money
      assert.equal(M.serve(g, v, r.no), '')
      M.tick(g, 50)
      assert.equal(r.stay?.id, v.id)
      assert.equal(g.money, cash + rate)
      const stars = economy.baseStars + b.review / 100
      assert.equal(g.site!.stars, stars)
      assert.equal(K.summary(g).rating, stars)
      const loaded = parseFile(JSON.stringify(pack(g)))
      assert.equal(loaded.site!.stars, stars)
      assert.equal(G.act(loaded, 'grounds:toggle:' + b.kind).error, undefined)
      assert.equal(X.estimate(loaded.rooms[0], loaded), base)
      assert.equal(loaded.rooms[0].rate, rate)
      assert.equal(loaded.site!.stars, stars)
      assert.equal(loaded.rooms[0].stay?.rate, rate)
    }
  }
})

test('construction, a locked booking, branch isolation, legacy rooms and lift levels', () => {
  const g = setup(),
    other = setup(),
    r = g.rooms[0],
    v = g.guests[0]
  const base = X.estimate(r, g)
  v.nights = 3
  C.lock(g, r, v)
  v.booked = true
  const locked = C.offer(g, r, v)
  assert.equal(G.act(g, 'grounds:confirm:0:left:0').error, undefined)
  g.time += 60 + area.services[0].minutes - 1
  G.tick(g, g.time)
  assert.equal(X.estimate(r, g), base)
  g.time++
  G.tick(g, 1)
  assert.ok(X.estimate(r, g) > base)
  assert.deepEqual(C.offer(g, r, v), locked)
  assert.equal(X.estimate(r, other), base)
  assert.equal(X.estimate(r, M.createGame()), base)
  assert.equal(X.estimate({ ...r, layout: X.emptyLayout() }, g), 0)
  let previous = 0
  for (const lift of config.lifts) {
    G.install(g, [], lift.level)
    const b = A.benefits(g)
    assert.equal(b.review, lift.review / 100)
    assert.equal(b.priceAt(1), 0)
    assert.equal(b.priceAt(2), lift.perFloor)
    assert.equal(b.priceAt(12), lift.price)
    assert.ok(b.priceAt(2) > previous)
    assert.ok(X.estimate({ ...r, no: 501 }, g) - X.estimate({ ...r, no: 501 }) > X.estimate(r, g) - base)
    previous = b.priceAt(2)
  }
  G.install(
    g,
    config.services.map((s) => s.kind),
    config.lifts.length,
  )
  assert.equal(A.benefits(g).priceAt(12), config.caps.price)
  assert.ok(A.benefits(g).online <= config.caps.online)
  v.room = r.no
  v.rate = 1
  X.recordGuest(g, v)
  assert.equal(g.site!.stars, 5)
})

// Reuse one branch at the same hour with a deterministic guest stream.
// The only difference between samples is the advertised amenity.
function arrivals(kinds: number[], lift = 0) {
  const g = setup(kinds, lift)
  g.rooms[0].layout = { ...X.preset(2, true), slot: 1, span: 3 }
  for (const v of g.grounds!.venues) v.access = 1
  g.computer = true
  g.seed = 123
  const result = {
    solo: 0,
    couple: 0,
    family: 0,
    longStay: 0,
    premium: 0,
    comfort: 0,
    value: 0,
    rush: 0,
    walk: 0,
    online: 0,
  }
  for (let i = 0; i < 400; i++) {
    g.time = 0
    g.guests = []
    g.nextWalk = g.nextNet = 1
    M.tick(g, 1)
    assert.equal(g.guests.length, 2)
    result.walk += g.nextWalk
    result.online += g.nextNet
    for (const v of g.guests) {
      assert.ok(v.people <= X.capacity(g.rooms[0]))
      if (v.people === 1) result.solo++
      if (v.people === 2) result.couple++
      if (v.people >= 3) result.family++
      if (v.nights >= config.longStayNights) result.longStay++
      if (v.budget >= config.premiumBudget) result.premium++
      if (v.comfort) result.comfort++
      if (v.kind === 3) result.value++
      if (v.kind === 2) result.rush++
    }
  }
  return result
}
test('free venues change real guest segments and both arrival intervals without bypassing room capacity', () => {
  const base = arrivals([])
  for (const s of config.services) {
    const sample = arrivals([s.kind])
    for (const key of Object.keys(s.mix) as (keyof A.Mix)[]) {
      assert.ok(sample[key] > base[key], s.kind + ' ' + key + ' ' + sample[key] + ' / ' + base[key])
    }
    assert.ok(sample.walk < base.walk)
    assert.ok(sample.online < base.online)
  }
  assert.ok(arrivals([], 3).comfort > base.comfort)
  assert.ok(A.outsiderEvery(2) < config.outsiderEvery)
  const g = setup([6])
  g.nextNet = 0
  M.tick(g, 1)
  assert.equal(
    g.guests.some((v) => v.online),
    false,
  )
})
test('benefit data rejects missing and reordered entries, invalid intervals and unsupported guest types', () => {
  for (const change of [
    (a: typeof config) => a.services.pop(),
    (a: typeof config) => a.lifts.reverse(),
    (a: typeof config) => (a.outsiderEvery = 0),
    (a: typeof config) => (a.services[0].review = -1),
    (a: typeof config) => Object.assign(a.services[0].mix, { typo: 250 }),
  ]) {
    const data = structuredClone(config)
    change(data)
    assert.throws(() => validateGrowth(undefined, undefined, undefined, data), /amenities/)
  }
})
