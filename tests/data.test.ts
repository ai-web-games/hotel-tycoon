import assert from 'node:assert/strict'
import test from 'node:test'
import { catalog, economy, staff, guests, rules, goals, readTables } from '../src/data'
import { createGame } from '../src/game'
import { pack, parseFile } from '../src/storage'
import { preset, quote } from '../src/world'

const copy = () => structuredClone({ catalog, economy, staff, guests, rules, goalData: goals })

test('data: row order does not change the ids in player saves', () => {
  const d = copy()
  d.catalog.furniture.reverse()
  d.staff.roles.reverse()
  d.guests.names.reverse()
  d.goalData.reverse()
  const { items, positions, faces, goals: sorted } = readTables(d)
  assert.deepEqual(
    items.map((i) => i.id),
    items.map((_, i) => i),
  )
  assert.deepEqual(
    positions.map((p) => p.id),
    [0, 1, 2, 3, 4],
  )
  assert.equal(faces[0].id, 0)
  assert.deepEqual(sorted, goals)
})

test('data: catch malformed tables before the player can create an invalid save', () => {
  for (const change of [
    (d) => (d.catalog.furniture[2].id = 1),
    (d) => d.catalog.rooms[0].furniture.push(9999),
    (d) => d.catalog.chores.pop(),
    (d) => (d.catalog.starterRooms[0].rate = 10000),
    (d) => (d.staff.presets[0][2] = -2),
    (d) => (d.staff.presets[1][1] = 1200),
    (d) => (d.guests.budgetLevels = 0),
    (d) => (d.guests.wakeTimes[0] = -1),
    (d) => (d.economy.travelMinutes = 1441),
    (d) => Reflect.deleteProperty(d.economy, 'inHouseWash'),
    (d) => (d.goalData[0].reward = 0),
  ] as Array<(d: ReturnType<typeof copy>) => unknown>) {
    const d = copy()
    change(d)
    assert.throws(() => readTables(d), /ตรวจข้อมูลเกมอีกครั้ง/)
  }
})

test('data: revised starting cash affects new games only, floor fees affect live quotes', () => {
  const saved = JSON.stringify(pack(createGame()))
  const original = { ...economy }
  try {
    const room = preset(0, false)
    const before = quote(createGame(), 401, room).cost
    economy.initialCash += 222
    economy.floor += 123
    assert.equal(createGame().money, original.initialCash + 222)
    const loaded = parseFile(saved)
    assert.equal(loaded.money, original.initialCash)
    assert.equal(quote(loaded, 401, room).cost, before + 123)
  } finally {
    Object.assign(economy, original)
  }
})
