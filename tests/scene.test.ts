import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/game'
import { newGame } from '../src/market'
import * as G from '../src/grounds'
import * as L from '../src/lift'
import * as P from '../src/plot'
import * as Deck from '../src/terrace'
import * as Street from '../src/street'
import { dialogue, type Pair } from '../src/dialogue'
import { pack, unpack } from '../src/storage'
import { street, dialogue as timing } from '../data/scene.json'
import { movement } from '../data/rules.json'

const reload = (g: M.Game) => unpack(JSON.parse(JSON.stringify(pack(g))))
function hotel(lift = 0) {
  const g = newGame('โรงแรมริมทะเล', 0, 71)
  g.nextWalk = g.nextNet = 4000
  g.ownerMode = 0
  G.install(g, [], lift)
  return g
}
function occupied(lift = 0) {
  const g = hotel(lift)
  const v = g.guests.shift()!
  const r = g.rooms[0]
  g.time = 80
  r.stay = { ...v, people: 2, face: 2, room: r.no, rate: r.rate, checkedInAt: 0 }
  return g
}
test('arriving taxi and pedestrian reach the lobby by different paths, without early check-in', () => {
  const g = hotel(),
    v = g.guests[0]
  assert.ok(Street.taxiFor(v))
  assert.equal(M.serve(g, v, 201), '')
  M.tick(g, street.approach - 1)
  assert.equal(Street.entering(g, v), null)
  assert.equal(M.guestJob(g, v)?.done, 0)
  assert.deepEqual(Street.traffic(g), Street.traffic(reload(g)))
  M.tick(g, 2)
  assert.ok(Street.entering(g, v)?.point)
  const onFoot = { ...v, id: 2 }
  assert.ok(!Street.taxiFor(onFoot))
  assert.notDeepEqual(Street.entering(g, onFoot)?.point, Street.entering(g, v)?.point)
  M.tick(g, 20)
  assert.equal(Street.entering(g, v), undefined)
  assert.ok(M.guestJob(g, v)!.done > 0)
})
test('checkout creates a pickup, waits for the last passenger and clears after departure', () => {
  const g = occupied(1)
  const v = g.rooms[0].stay!
  v.face = 0
  v.checkout = 301
  g.deck = { mode: Deck.options().length - 1, next: 0 }
  M.tick(g, 1440 + 301 - g.time)
  assert.equal(g.rooms[0].stay, null)
  assert.equal(g.pickups?.length, 1)
  const p = g.pickups![0]
  assert.ok(p.taxi)
  let hidden = false,
    reachedStreet = false,
    board = false
  for (let i = 0; i < 160; i++) {
    const lead = Street.leaving(g, p, 0)
    const last = Street.leaving(g, p, 1)
    if (!lead && !reachedStreet) hidden = true
    if (lead?.point[1] === 484) reachedStreet = true
    if (!lead && last && reachedStreet) {
      assert.equal(Street.traffic(g).length, 1)
      assert.deepEqual(reload(g).pickups, g.pickups)
      board = true
    }
    g.time++
    Street.tick(g)
  }
  assert.ok(hidden && reachedStreet && board)
  assert.equal(g.pickups?.length, 0)
  assert.equal(Street.traffic(g).length, 0)
})
test('only doorways show between floors and elevator level reduces time', () => {
  const a: M.Point = [144, 461],
    b: M.Point = [68, 205]
  const durations = [0, 1, 3].map((level) => {
    const g = hotel(level)
    const factor = L.reserve(g, a, b, 1, movement.guest)
    assert.equal(!!factor, !!level)
    const track = M.measurePath([a, ...L.via(a, b, factor, true)], factor)
    const [_, start, end] = track.distances
    assert.equal(M.walkAt(track, start, 1).hidden, false)
    assert.equal(M.walkAt(track, (start + end) / 2, 1).hidden, true)
    assert.equal(M.walkAt(track, end, 1).hidden, false)
    return track.length
  })
  assert.ok(durations[0] > durations[1] && durations[1] > durations[2])
  assert.deepEqual(L.project([20 + 5 * 48, P.baseline(2)]), [320, 333])
})
test('a couple takes the lift to the terrace, spends time there and returns after reload', () => {
  let g = occupied(1)
  g.deck = { mode: 2, next: 0 }
  assert.equal(Deck.invite(g), '')
  assert.ok(g.deck.visit!.factor)
  assert.equal(Deck.floor(g), 4)
  const money = g.money
  let transit = false,
    read = false,
    back = false
  for (let i = 0; i < 190 && g.deck?.visit; i++) {
    const v = g.deck.visit
    assert.equal(G.away(g, 201, 0), true)
    assert.equal(M.roomScene(g, g.rooms[0]).present.length, 0)
    const a = Deck.position(g, v, 0)
    if (!a && !transit) {
      g = reload(g)
      transit = true
      assert.equal(Deck.position(g, g.deck!.visit!, 0), null)
    }
    if (v.stage === 'stay') {
      assert.equal(a?.activity, 'read')
      assert.equal(a?.point[1], P.baseline(4))
      read = true
    }
    if (v.stage === 'down') back = true
    M.tick(g, 1)
  }
  assert.ok(transit && read && back)
  assert.equal(g.money, money)
  assert.ok(!g.deck?.visit)
  assert.equal(G.away(g, 201, 0), false)
  assert.equal(M.roomScene(g, g.rooms[0]).present.length, 2)
})
test('automatic terrace visits respect closing, disabled service and imminent outings', () => {
  const g = occupied()
  g.time = 20
  assert.ok(Deck.invite(g))
  g.time = 345
  assert.ok(Deck.invite(g))
  g.time = 80
  g.deck = { mode: Deck.options().length - 1, next: 0 }
  M.tick(g, 1)
  assert.ok(!g.deck?.visit)
  g.deck = { mode: 0, next: 0 }
  M.tick(g, 1)
  assert.ok(g.deck.visit)
  assert.throws(() => reload({ ...g, deck: { ...g.deck, mode: -1 } }))
})
test('speech alternates, then stays silent, with no pending decisions or RNG changes', () => {
  const g = hotel()
  const pair: Pair = {
    topic: 'desk',
    speakers: [
      [196, 441],
      [153, 461],
    ],
    seed: 0,
    since: 0,
  }
  const state = JSON.stringify(g)
  const a = dialogue(0, [pair]),
    b = dialogue(timing.lineMinutes, [pair])
  assert.ok(a && b)
  assert.notEqual(a.art, b.art)
  assert.equal(dialogue(2 * timing.lineMinutes, [pair]), undefined)
  assert.equal(dialogue(0, []), undefined)
  assert.equal(JSON.stringify(g), state)
})
