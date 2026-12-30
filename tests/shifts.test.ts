import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/game'
import * as T from '../src/team'
import * as X from '../src/world'
import * as B from '../src/business'
import { newGame } from '../src/market'
import { economy, rules, staff } from '../src/data'
import { pack, unpack } from '../src/storage'

function hotel() {
  const g = newGame('โรงแรมทดสอบ', 1, 7)
  g.nextWalk = g.nextNet = 100000
  return g
}
function act(g: M.Game, cmd: string) {
  assert.equal(T.teamAction(g, 'team:' + cmd).error, undefined, cmd)
}
function hire(g: M.Game, role: number, shift = 0) {
  act(g, 'hireNow:' + role + ':650')
  const a = g.actors.at(-1)!
  const id = M.workerId(a),
    p = g.team!.members[id]
  if (shift) for (let i = 0; i < 7; i++) act(g, `change:${id}:${i}:0:${shift}`)
  return { a, id, p }
}
const reload = (g: M.Game) => unpack(JSON.parse(JSON.stringify(pack(g))))
const dirty = () => [...rules.service.cleaningMinutes]
function waitUntil(g: M.Game, ready: () => boolean) {
  for (let i = 0; i < 300 && !ready() && !M.isPaused(g); i++) M.tick(g, 1)
  assert.ok(ready(), g.note)
}

test('both automatic owner modes interrupt a clean, retain the job on reload and charge once', () => {
  for (const mode of [1, 2] as const) {
    let g = hotel()
    assert.equal(M.ownerMode(g), 2)
    g.ownerMode = mode
    const v = g.guests.pop()!
    const linen = g.linen,
      kits = g.kits
    g.rooms[0].dirt = dirty()
    waitUntil(g, () => (g.actors[0].current?.done ?? 0) > 3)
    const { id, done } = g.actors[0].current!
    g.guests.push(v)
    M.tick(g, 1)
    assert.equal(g.actors[0].current?.kind, 'serve')
    assert.equal(g.actors[0].held[0].done, done)
    g = reload(g)
    assert.equal(M.ownerMode(g), mode)
    waitUntil(g, () => g.history.length === 1)
    assert.equal(g.actors[0].current?.id, id)
    assert.equal(g.actors[0].current?.done, done)
    assert.equal(g.actors[0].autoCleaning, true)
    waitUntil(g, () => !M.allJobs(g).length)
    assert.ok(!g.rooms[0].dirt.some(Boolean))
    assert.equal(g.linen, linen - rules.service.linenPerRoom)
    assert.equal(g.kits, kits - rules.service.kitsPerRoom)
    assert.equal(g.history.length, 1)
  }
})

test('manual mode, direct orders, sleep, absence and a queued order all prevent owner dispatch', () => {
  for (const state of ['manual', 'ordered', 'sleep', 'away', 'queue']) {
    const g = hotel(),
      owner = g.actors[0]
    g.rooms[0].dirt = dirty()
    if (state === 'manual') g.ownerMode = 0
    if (state === 'ordered') assert.equal(M.clean(g, 201), '')
    if (state === 'sleep') assert.equal(M.rest(g, 0), '')
    if (state === 'away') g.absent = true
    if (state === 'queue') {
      const v = g.guests.pop()!
      M.tick(g, 1)
      M.assign(owner, { id: ++g.seq, kind: 'rest', room: 0, todo: [], done: 0, total: 20, guest: 0 }, false)
      g.guests.push(v)
    }
    const current = owner.current
    M.tick(g, 2)
    assert.equal(owner.current, current, state)
    assert.equal(M.guestJob(g, g.guests[0]), undefined)
  }
})

test('backup only takes uncovered rooms, full help shares one reservation and splits a new room', () => {
  const g = hotel(),
    { a } = hire(g, 1)
  g.ownerMode = 1
  g.guests = []
  g.rooms[0].dirt = dirty()
  M.tick(g, 1)
  assert.equal(a.current?.room, 201)
  assert.equal(g.actors[0].current, null)
  g.ownerMode = 2
  M.tick(g, 1)
  assert.equal(g.actors[0].current, a.current)
  assert.equal(M.stock(g).linen, g.linen - 1)
  g.rooms[1].dirt = dirty()
  M.tick(g, 1)
  assert.notEqual(g.actors[0].current?.room, a.current?.room)
  assert.equal(M.allJobs(g).length, 2)
  assert.equal(M.stock(g).linen, g.linen - 2)
})

test('a stock shortage postpones only the missing chores and restocking resumes them automatically', () => {
  const g = hotel()
  g.guests = []
  g.rooms[0].dirt = dirty()
  g.linen = g.kits = 0
  M.tick(g, 1)
  assert.deepEqual(g.actors[0].current?.todo, [0, 2, 3])
  waitUntil(g, () => !M.allJobs(g).length)
  assert.deepEqual(g.rooms[0].dirt, [0, 24, 0, 0, 24])
  g.linen = g.kits = 1
  M.tick(g, 1)
  assert.deepEqual(g.actors[0].current?.todo, [1, 4])
  waitUntil(g, () => !M.allJobs(g).length)
  assert.equal(g.linen + g.kits, 0)
  assert.equal(g.rooms[0].dirt.some(Boolean), false)
})

test('free clerks take precedence over trained helpers and owner, one room per group', () => {
  const g = hotel()
  const helper = hire(g, 1),
    clerk = hire(g, 2)
  act(g, 'learn:' + helper.id + ':2')
  act(g, 'allow:' + helper.id + ':2')
  g.guests.push({ ...structuredClone(g.guests[0]), id: ++g.seq })
  M.tick(g, 1)
  assert.equal(clerk.a.current?.guest, g.guests[0].id)
  assert.equal(helper.a.current?.guest, g.guests[1].id)
  assert.notEqual(clerk.a.current?.room, helper.a.current?.room)
  assert.equal(g.actors[0].current, null)
  waitUntil(g, () => g.history.length === 2)
  assert.equal(new Set(g.history.map((v) => v.guest)).size, 2)
  assert.equal(new Set(g.history.map((v) => v.room)).size, 2)
})

test('a pending offer blocks duplicate check-in orders and can be accepted and reloaded', () => {
  const g = newGame('firm', 0, 1, 3),
    v = g.guests[0]
  v.kind = 0
  v.budget = 100
  waitUntil(g, () => g.issue?.type === 'offer')
  assert.equal(g.issue?.id, v.id)
  assert.doesNotMatch(T.teamScreen(g, 'team:work:2')[1], /team:serve:2:\d+:1"/)
  assert.ok(T.teamAction(g, 'team:serve:2:302:1').error)
  assert.equal(M.guestJob(g, v), undefined)
  M.answer(g, true)
  const saved = reload(g)
  assert.equal(M.getRoom(saved, 302).stay?.rate, 100)
  assert.equal(saved.history.filter((h) => h.guest === v.id).length, 1)
  assert.equal(M.guestJob(saved, v), undefined)
})

test('cross-role automation respects training, permission, daily limit and staff opt-out', () => {
  const g = hotel(),
    { a, id, p } = hire(g, 1)
  g.ownerMode = 0
  act(g, 'learn:' + id + ':2')
  M.tick(g, 1)
  assert.equal(a.current, null)
  act(g, 'allow:' + id + ':2')
  assert.equal(g.autoDesk, true)
  g.autoDesk = false
  M.tick(g, 1)
  assert.equal(a.current, null)
  g.autoDesk = true
  p.helped = p.limit
  M.tick(g, 1)
  assert.equal(a.current, null)
  p.helped = 0
  M.tick(g, 1)
  assert.equal(a.current?.kind, 'serve')
})

test('an incoming clerk starts the second check-in during the overlap without interrupting the first', () => {
  const g = hotel(),
    old = hire(g, 2),
    next = hire(g, 2, 1)
  old.p.rested = 1
  g.time = 418
  g.guests[0].expires = 660
  M.tick(g, 1)
  const first = old.a.current!
  assert.equal(first.guest, g.guests[0].id)
  const original = structuredClone(M.createGame().guests[0])
  g.guests.push({ ...original, id: ++g.seq, expires: 661 })
  M.tick(g, 1)
  assert.equal(M.clock(g), '13:00')
  assert.equal(old.a.current, first)
  assert.equal(next.a.current?.guest, g.guests[1].id)
  assert.notEqual(next.a.current?.room, first.room)
  assert.equal(g.actors[0].current, null)
})

test('a worker arriving during OT takes over immediately, releasing unused budget', () => {
  const g = hotel(),
    outgoing = hire(g, 2),
    incoming = hire(g, 2, 1)
  g.ownerMode = 0
  incoming.p.dates[1] = [482, 478, -1]
  outgoing.p.rested = 1
  g.time = 479
  g.guests[0].expires = 600
  assert.equal(M.serve(g, g.guests[0], 201, false, outgoing.id), '')
  const j = outgoing.a.current!
  M.tick(g, 2)
  const cost = g.team!.used
  assert.ok(cost > 0 && outgoing.p.reserve > 0)
  M.tick(g, 1)
  assert.equal(g.team!.used, cost)
  assert.equal(outgoing.p.overtime, 2)
  assert.equal(outgoing.p.reserve, 0)
  assert.equal(incoming.a.current, j)
  assert.equal(outgoing.a.current, null)
})

test('an interrupted cleaner retains their place and is released if a colleague finishes', () => {
  const g = hotel(),
    v = g.guests.pop()!
  const maid = hire(g, 1)
  g.rooms[0].dirt = dirty()
  M.tick(g, 1)
  const owner = g.actors[0],
    cleaning = maid.a.current!
  assert.equal(owner.current, cleaning)
  waitUntil(g, () => cleaning.total - cleaning.done <= 10)
  g.guests.push(v)
  M.tick(g, 1)
  assert.equal(owner.resumeClean, cleaning.id)
  const third = hire(g, 1)
  assert.equal(M.canJoin(g, cleaning, third.id), false)
  M.tick(g, 11)
  assert.equal(owner.resumeClean, undefined)
  assert.equal(owner.held.length, 0)
  assert.equal(M.roomTask(g, 201), undefined)
  assert.ok(T.validTeam(g))
})

test('owner desk relief serves waiting guests and resumes the interrupted clean after the break', () => {
  const g = hotel(),
    v = g.guests.pop()!,
    clerk = hire(g, 2)
  g.team!.replace = 2
  g.team!.delay = 60
  clerk.p.dates[1] = [0, 480, 25]
  const owner = g.actors[0]
  g.rooms[0].dirt = dirty()
  M.tick(g, 1)
  const job = owner.current!
  waitUntil(g, () => T.resting(g, clerk.a))
  assert.equal(owner.held[0], job)
  g.guests.push(v)
  M.tick(g, 1)
  assert.equal(owner.current?.kind, 'serve')
  waitUntil(g, () => owner.current === job)
  assert.equal(g.history.length, 1)
  assert.equal(owner.autoCleaning, true)
  assert.equal(T.coveringDesk(g, owner), false)
})

test('all three 9-hour shifts overlap for an hour and transfer progress before OT', () => {
  assert.deepEqual(
    staff.presets.slice(0, 3).map(([s, len]) => [M.timeText(s), M.timeText(s + len), len]),
    [
      ['05:00', '14:00', 540],
      ['13:00', '22:00', 540],
      ['21:00', '06:00', 540],
    ],
  )
  for (const [outgoing, incoming, end] of [
    [0, 1, 480],
    [1, 2, 960],
    [2, 0, 1440],
  ]) {
    const g = hotel()
    g.ownerMode = 0
    const old = hire(g, 2, outgoing),
      next = hire(g, 2, incoming)
    old.p.rested = 1
    g.time = end - 61
    assert.equal(T.onDuty(g, next.a), false)
    g.time++
    assert.equal(T.onDuty(g, next.a), true)
    assert.equal(T.onDuty(g, old.a), true)
    const v = g.guests[0]
    v.expires = end + 240
    assert.equal(M.serve(g, v, 201, false, old.id), '')
    const job = old.a.current!
    job.done = 13
    g.time = end - 1
    const money = g.money
    M.tick(g, 1)
    assert.equal(old.a.current, null)
    assert.equal(next.a.current, job)
    assert.ok(job.done >= 13)
    assert.equal(old.p.overtime + old.p.reserve + g.team!.used, 0)
    assert.equal(g.pending?.length ?? 0, 0)
    if (end === 1440) {
      assert.equal(g.money, money - old.p.wage - next.p.wage)
      assert.equal(g.log.filter((e) => e.title.startsWith('ค่าแรง')).length, 1)
    }
  }
})

test('05:00 observes the incoming date override, including temporary shifts and daily wages', () => {
  const g = hotel(),
    { a, id } = hire(g, 2)
  act(g, `change:${id}:1:2:3`)
  g.time = 1380
  assert.equal(T.onDuty(g, a), false)
  assert.equal(T.wagesDue(g, 2), 0)
  assert.equal(T.gaps(g, 2, 1).at(-1)![1], 1440)
  act(g, 'temp:2:2:-60:540')
  const temp = g.actors.at(-1)!
  assert.equal(T.onDuty(g, temp), true)
  assert.equal(T.gaps(g, 2, 1).at(-1)![1], 1380)
  assert.equal(T.wagesDue(g, 2), 0)
  g.time = 1440
  T.closeDay(g)
  assert.equal(T.onDuty(g, temp), true)
  assert.equal(T.onDuty(g, a), false)
  act(g, `change:${id}:1:2:7`)
  assert.equal(T.onDuty(g, a), true)
  assert.equal(T.wagesDue(g, 2), 650)
  assert.equal(T.validTeam(g), true)
})

test('changing future shifts at 05:30 keeps the current morning and the closing payroll intact', () => {
  const g = hotel(),
    { a, id, p } = hire(g, 2)
  g.time = 1410
  assert.ok(T.teamScreen(g, 'team:week:' + id)[1].includes('team:edit:' + id + ':1:2'))
  act(g, 'applyShift:' + id + ':2')
  assert.deepEqual(p.dates[1], staff.presets[0])
  assert.deepEqual(p.dates[2], staff.presets[0])
  assert.deepEqual(p.weekly[2], staff.presets[2])
  assert.equal(T.onDuty(g, a), true)
  assert.equal(T.wagesDue(g, 1), p.wage)
  g.time = 1440
  T.closeDay(g)
  assert.equal(T.onDuty(g, a), true)
})

test('night reception lets the automatic owner or a trained replacement take the group without a wake prompt', () => {
  for (const kind of ['automatic', 'helper', 'sleep']) {
    const g = hotel(),
      s = X.state(g)
    s.night = 1
    s.wake = 2
    if (kind === 'helper') {
      const { id } = hire(g, 1, 2)
      act(g, 'learn:' + id + ':2')
      act(g, 'allow:' + id + ':2')
    }
    g.time = 970
    const v = g.guests[0]
    v.expires = g.time + 240
    if (kind !== 'automatic') assert.equal(M.rest(g, 0), '')
    X.afterWalk(g, v)
    if (kind === 'sleep') {
      assert.equal(g.pending?.[0].key, 'wake:' + v.id)
      assert.equal(g.actors[0].current?.kind, 'rest')
      assert.ok(M.serve(g, v, 201))
      X.answer(g, true)
      assert.equal(g.actors[0].current?.guest, v.id)
    } else {
      assert.equal(g.pending?.length ?? 0, 0)
      M.tick(g, 1)
      assert.equal(g.actors[kind === 'helper' ? 1 : 0].current?.guest, v.id)
    }
  }
})

test('an automatic repair checks the actual owner price, respects manual mode and charges once', () => {
  const g = hotel(),
    s = X.state(g),
    item = g.rooms[0].layout!.items[0]
  g.guests = []
  g.ownerMode = 0
  item.hp = 45
  s.autoRepair = s.tools = true
  const cost = Math.ceil(X.repairPrice(item) * economy.ownerRepairRatio)
  s.limits[0] = cost
  const cash = g.money
  M.tick(g, 10)
  assert.equal(s.repair, undefined)
  g.ownerMode = 1
  M.tick(g, 10)
  assert.equal(s.repair?.who, 0)
  assert.equal(s.used[0], cost)
  waitUntil(g, () => item.hp === 100)
  assert.equal(g.money, cash - cost)
})

test('technicians hand over repairs with the original progress and payment', () => {
  let g = hotel()
  g.guests = []
  const s = X.state(g),
    item = g.rooms[0].layout!.items[0]
  s.autoRepair = s.tools = true
  s.limits[0] = 1000
  item.hp = 40
  const old = hire(g, 3),
    next = hire(g, 3, 1)
  old.p.rested = 1
  g.time = 420
  const original = g.money,
    cost = X.repairPrice(item)
  M.tick(g, 59)
  assert.equal(s.repair?.who, old.id)
  const done = s.repair!.done
  assert.ok(done > 0)
  g = reload(g)
  M.tick(g, 1)
  assert.equal(g.site!.repair?.who, next.id)
  assert.equal(g.site!.repair?.done, done)
  waitUntil(g, () => !g.site!.repair)
  assert.equal(g.rooms[0].layout!.items[0].hp, 100)
  assert.equal(g.money, original - cost)
})

test('in-house laundry credits its original worker across saves and shift changes', () => {
  let g = hotel()
  g.guests = []
  assert.equal(B.buy(g, 4, false), '')
  const s = X.state(g)
  s.autoWash = true
  const helper = hire(g, 1),
    regular = hire(g, 4)
  act(g, 'learn:' + helper.id + ':4')
  act(g, 'allow:' + helper.id + ':4')
  regular.p.dates[1] = [0, 30, -1]
  const linen = g.linen,
    xp = regular.p.xp[4]
  M.tick(g, 10)
  assert.equal(s.laundry[0].who, regular.id)
  g = reload(g)
  waitUntil(g, () => !g.site!.laundry.length)
  assert.equal(g.linen, linen + 1)
  assert.equal(g.team!.members[regular.id].xp[4], xp + staff.growth.workXP)
  assert.equal(g.team!.members[helper.id].xp[4], helper.p.xp[4])
})
