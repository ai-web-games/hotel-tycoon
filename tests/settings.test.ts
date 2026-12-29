import assert from 'node:assert/strict'
import test from 'node:test'
import { rules, guests, economy, staff, catalog, goals, readTables } from '../src/data'
import * as M from '../src/game'
import * as X from '../src/world'
import * as T from '../src/team'
import { pack, parseFile } from '../src/storage'

function reload(g: M.Game) {
  return parseFile(JSON.stringify(pack(g)))
}
function withSettings(fn: () => void) {
  // Modules retain references to each group. Restore fields in place between scenarios.
  const groups = [
    rules.limits,
    rules.clock,
    rules.start,
    rules.service,
    rules.policies,
    guests,
    guests.arrivals,
    economy,
    staff.growth,
  ]
  const saved = groups.map((o) => ({ ...o }))
  try {
    fn()
  } finally {
    groups.forEach((o, i) => Object.assign(o, saved[i]))
  }
}
function hotel() {
  const g = M.createGame()
  g.money = 100000
  g.nextWalk = 99999
  g.actors[0].current = null
  g.actors[0].xy = [...M.desks[0]]
  g.rooms[0].dirt.fill(0)
  return g
}

test('settings: reject unsupported caps, invalid break schedules, arrivals and unattended children', () => {
  const copy = () => structuredClone({ rules, guests, staff, economy, catalog, goalData: goals })
  const cases: Array<(d: ReturnType<typeof copy>) => void> = [
    (d) => {
      d.rules.limits.maxFloors = 2
    },
    (d) => {
      d.rules.limits.maxGuestsPerRoom = 0
    },
    (d) => {
      d.rules.limits.maxGuestsPerRoom = 9
    },
    (d) => {
      d.rules.display.saverIntervalMs = 0
    },
    (d) => {
      d.rules.display.poseIntervalMs = d.rules.display.saverIntervalMs - 1
    },
    (d) => {
      d.rules.clock.speeds = []
    },
    (d) => {
      d.rules.service.cleaningMinutes.pop()
    },
    (d) => {
      d.rules.start.cleaningProgress = 150
    },
    (d) => {
      d.staff.shifts.breakMinutes = 1440
    },
    (d) => {
      d.guests.arrivals.firstSlot = 1439
    },
    (d) => {
      d.guests.outing.familyPlans = [[0, 1]]
    },
    (d) => {
      d.guests.outing.familyPlans = [[2]]
    },
    (d) => {
      d.staff.morale.riskDays = [3, 5, 5, 10]
    },
    (d) => {
      d.economy.maxRate = 50
    },
  ]
  for (const mutate of cases) {
    const d = copy()
    mutate(d)
    assert.throws(() => readTables(d), /ตรวจข้อมูลเกม/, String(mutate))
  }
})

test('settings: allow a 13th floor, reload a built hotel above a lower cap and refuse new floors', () =>
  withSettings(() => {
    rules.limits.maxFloors = 13
    let g = hotel()
    g.guests = []
    const layout = X.preset(2, false)
    for (let f = 4; f <= 13; f++) {
      const n = f * 100 + 1
      assert.equal(X.order(g, n, layout), '')
      X.finishBuild(g, M.getRoom(g, n))
      g.renovations = []
    }
    assert.ok(X.order(g, 1401, layout))
    const top = M.getRoom(g, 1301)
    assert.equal(X.state(g).floor, 13)
    top.stay = { ...M.createGame().guests[0], id: ++g.seq, room: 1301, checkedInAt: g.time, entryX: 144 }
    assert.ok(M.trip(g, top)?.point?.every(Number.isFinite))
    rules.limits.maxFloors = 4
    g = reload(g)
    assert.equal(M.getRoom(g, 1301).stay?.room, 1301)
    assert.ok(X.order(g, 1302, layout))
  }))

test('settings: larger families walk, split with adult supervision, sleep and stay intact after lowering the cap', () =>
  withSettings(() => {
    for (const size of [1, 2, 4, 5, 8]) {
      rules.limits.maxGuestsPerRoom = size
      guests.partyWeights = Array.from({ length: size }, (_, i) => Number(i + 1 === size))
      let g = hotel()
      const v = g.guests[0]
      assert.equal(v.people, size)
      v.nights = 8
      assert.equal(X.capacity(g.rooms[1]), size)
      assert.equal(X.layoutCapacity(X.preset(2, false)), Math.min(3, size))
      assert.equal(M.serve(g, v, 301), '')
      M.tick(g, 35)
      g = reload(g)
      const r = g.rooms[1]
      for (let i = 0; i < size; i++) assert.ok(M.trip(g, r, i)?.point?.every(Number.isFinite))
      rules.limits.maxGuestsPerRoom = 1
      g = reload(g)
      assert.equal(g.rooms[1].stay!.people, size)
      for (let day = 0; day < 6; day++) {
        g.time = day * 1440 + 130
        const room = g.rooms[1]
        const scene = M.roomScene(g, room)
        assert.equal(scene.present.length, size)
        assert.ok(scene.routines.every((r) => Number.isFinite(r.x)))
        const trip = M.trip(g, room)!
        g.time = (trip.leave + trip.arrive) / 2
        const left = M.roomScene(g, room).present
        for (const group of [left, trip.members]) {
          assert.ok(!group.length || group.some((i) => i < 2))
        }
        assert.equal(new Set([...left, ...trip.members]).size, size)
        g.time = day * 1440 + 1300
        assert.equal(M.roomScene(g, room).pose, 'sleep')
      }
    }
  }))

test('settings: honor paid or held rooms after a cap decrease, reject new oversized parties', () =>
  withSettings(() => {
    rules.limits.maxGuestsPerRoom = 4
    const g = hotel()
    const v = g.guests[0]
    v.people = 4
    g.computer = true
    v.online = true
    v.due = 2
    assert.equal(M.book(g, v, 301), '')
    rules.limits.maxGuestsPerRoom = 2
    const saved = reload(g)
    assert.equal(M.free(saved, saved.rooms[1], saved.reservations[0]), true)
    assert.equal(M.free(saved, saved.rooms[2], { ...v, room: 0, booked: false }), false)
  }))

test('settings: changing travel minutes only affects the next trip, and branch limits prevent new investment', () =>
  withSettings(() => {
    let g = hotel()
    g.guests = []
    rules.limits.maxBranches = 2
    economy.travelMinutes = 95
    assert.equal(X.openBranch(g, 'ตลาด'), '')
    const money = g.money
    assert.ok(X.openBranch(g, 'ป่า'))
    assert.equal(g.money, money)
    assert.equal(X.travel(g, 2), '')
    economy.travelMinutes = 15
    M.tick(g, 94)
    g = reload(g)
    assert.equal(g.company!.journey!.end, 95)
    M.tick(g, 1)
    assert.equal(g.company?.journey, undefined)
    assert.equal(X.travel(g, 1), '')
    assert.equal(g.company?.journey?.end, 110)
  }))

test('settings: opening progress, reservations and wash costs follow tunable job quantities', () =>
  withSettings(() => {
    rules.start.cleaningProgress = 50
    rules.service.cleaningMinutes = [10, 20, 30, 40, 50]
    rules.service.kitsPerRoom = 2
    rules.service.linenPerRoom = 2
    let g = M.createGame()
    assert.equal(M.percent(g.actors[0].current!), 50)
    assert.equal(M.stock(g).kits, g.kits - 2)
    rules.service.kitsPerRoom = 1
    g = reload(g)
    const kits = g.kits
    M.tick(g, 80)
    assert.equal(g.kits, kits - 2)
    const room = g.rooms[1]
    room.dirt.fill(20)
    assert.equal(M.clean(g, room.no), '')
    assert.equal(M.stock(g).linen, g.linen - 2)
    rules.service.washLoad = 2
    rules.service.inHouseWashMinutes = 85
    room.layout = X.preset(4, false)
    g.dirty = 3
    assert.ok(X.wash(g, 3, true))
    assert.equal(X.wash(g, 2, true), '')
    assert.equal(X.state(g).laundry[0].due, g.time + 85)
  }))

test('settings: staff growth, daily policies and summary day are data-driven', () =>
  withSettings(() => {
    rules.clock.summaryDay = 1
    rules.policies.reorder = 5
    staff.growth.managementXP = 3
    let g = hotel()
    g.guests = []
    assert.equal(X.state(g).reorder, 5)
    T.manageXP(g)
    assert.equal(g.team!.members[0].xp[0], 3)
    g.time = 1439
    M.tick(g, 1)
    rules.clock.summaryDay = 7
    g = reload(g)
    assert.equal(g.week?.day, 1)
    assert.equal(g.report?.week, true)
  }))
