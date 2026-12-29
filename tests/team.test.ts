import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/game'
import * as T from '../src/team'
import * as X from '../src/world'
import { pack, unpack } from '../src/storage'

function initial() {
  const g = M.createGame()
  g.money = 20000
  T.teamScreen(g, 'team')
  return g
}
const act = (g: M.Game, cmd: string) => T.teamAction(g, 'team:' + cmd)
function hire(g: M.Game, r: number) {
  const result = act(g, 'hireNow:' + r + ':650')
  assert.equal(result.error, undefined)
  const a = g.actors.at(-1)!
  return { a, p: g.team!.members[a.id!], n: a.id! }
}
function job(g: M.Game) {
  return { kind: 'clean' as const, id: ++g.seq, room: 201, total: 100, done: 85, todo: [3, 4], guest: 0 }
}
test('legacy tracking does not activate shifts, skill credit stays with the worker', () => {
  const g = M.createGame(),
    a = M.createActor(1)
  g.actors.push(a)
  g.time = 600
  for (let i = 0; i < 5; i++) T.completed(g, a, 1)
  T.manageXP(g)
  assert.equal(T.enabled(g), false)
  assert.equal(T.onDuty(g, a), true)
  assert.equal(T.efficiency(g, a), 1)
  assert.equal(T.wagesDue(g), M.wages[1])
  T.teamScreen(g, 'team')
  assert.equal(T.enabled(g), false)
  assert.equal(T.wagesDue(g), M.wages[1])
  assert.equal(T.onDuty(g, a), true)
  act(g, 'activate')
  assert.equal(T.onDuty(g, a), false)
  assert.deepEqual(g.team!.members[0].xp, [1, 0, 0, 0, 0])
  act(g, 'spec:1:1')
  assert.ok(T.efficiency(g, a) > 1.18)
  const to = M.createGame()
  T.ownerMove(g, to)
  assert.deepEqual(to.team!.members[0].xp, [1, 0, 0, 0, 0])
})
test('facility unlock, unique same-role workers and save validation', () => {
  const g = initial()
  assert.ok(act(g, 'hireNow:3:650').error)
  assert.ok(act(g, 'hireNow:4:650').error)
  X.state(g).tools = true
  hire(g, 3)
  const { a } = hire(g, 1),
    { a: b } = hire(g, 1)
  assert.notEqual(a.id, b.id)
  assert.equal(T.wagesDue(g), 1950)
  assert.equal(T.validTeam(unpack(JSON.parse(JSON.stringify(pack(g))))), true)
  g.team!.members[a.id!].history[0].text = '<img src=x>'
  assert.doesNotMatch(T.teamScreen(g, 'team:talk:' + a.id)[1], /<img/)
  g.team!.members[a.id!].weekly[1][1] = -1
  assert.equal(T.validTeam(g), false)
})
test('Friday-only short night leaves Saturday 04–06 open until a prepaid temporary shift covers it', () => {
  const g = initial(),
    { n } = hire(g, 2)
  g.calendar!.opening = '2024-01-01' // Monday
  act(g, `change:${n}:4:0:2`)
  for (let i = 0; i < 2; i++) act(g, `change:${n}:4:5:5:-60`)
  assert.deepEqual(T.gaps(g, 2, 5).at(-1), [1320, 1440])
  assert.match(T.teamScreen(g, 'team:gaps:2')[1], /เสาร์ 04:00–06:00/)
  assert.equal(act(g, 'temp:2:5:1320:120').error, undefined)
  assert.equal(g.money, 19800)
  assert.deepEqual(T.gaps(g, 2, 5), T.gaps(g, 2, 12))
  assert.equal(T.gaps(g, 2, 12).at(-1)![1], 1230)
  g.time = 1440 * 5
  T.closeDay(g)
  assert.equal(g.actors.length, 2)
})
test('permission and training required separately, OT cap preserves 85% progress on handoff', () => {
  const g = initial(),
    { a, p } = hire(g, 1),
    { a: b, n, p: q } = hire(g, 2)
  act(g, 'learn:' + n + ':1')
  assert.equal(T.canHelp(g, b, 1), false)
  act(g, 'allow:' + n + ':1')
  assert.equal(T.canHelp(g, b, 1), true)
  const j = job(g)
  g.guests[0].room = 201
  g.guests[0].booked = true
  M.start(a, j)
  p.weekly[0] = [0, 120, -1]
  p.overtime = 60
  g.time = 120
  T.teamTick(g, 1)
  assert.equal(a.current, null)
  assert.equal(b.current, j)
  assert.equal(b.current.done, 85)
  assert.ok(b.path.length)
  q.helped = q.limit
  assert.equal(T.canHelp(g, b, 1), false)
  assert.equal(T.canHelp(g, b, 2), true)
})
test('two urgent jobs reserve separate OT budgets and denial pauses for owner takeover', () => {
  const g = initial(),
    { a, p } = hire(g, 1),
    { a: b, p: q } = hire(g, 1)
  g.team!.budget = 100
  const j = job(g),
    k = job(g)
  j.total = k.total = 125
  k.room = 301
  g.guests[0].room = 201
  g.guests[0].booked = true
  g.guests.push({ ...g.guests[0], id: ++g.seq, room: 301 })
  M.start(a, j)
  M.start(b, k)
  g.time = 480
  T.teamTick(g, 1)
  assert.ok(p.reserve > 0 && g.team!.used > 0)
  assert.ok(q.exceeded > 0)
  assert.match(g.pending![0].key, /team:ot:/)
  X.answer(g, false)
  assert.match(g.pending![0].key, /team:take:/)
  X.answer(g, false)
  assert.equal(g.actors[0].current, k)
  assert.equal(k.done, 85)
  assert.ok(g.team!.used + p.reserve <= 100)
})
test('staggered desk breaks and critical alert before deferral, no forced wake', () => {
  const g = initial(),
    { a } = hire(g, 2),
    { a: b } = hire(g, 2)
  g.time = 240
  T.teamTick(g, 1)
  assert.equal(T.resting(g, a), true)
  assert.equal(T.onDuty(g, b), true)
  assert.equal(g.pending?.length ?? 0, 0)
  M.rest(g, 0)
  b.energy = 7
  g.time++
  T.teamTick(g, 1)
  assert.match(g.pending![0].key, /team:break:/)
  assert.equal(g.actors[0].current?.kind, 'rest')
})
test('unfair warning erodes trust independently, negotiated workload applies next shift', () => {
  const g = initial(),
    { a, n, p } = hire(g, 1)
  T.completed(g, a, 1)
  act(g, 'warn:' + n + ':0')
  assert.ok(p.trust < 65)
  assert.equal(p.happy, 75)
  p.happy = 0
  p.trait = 0
  p.wage = 300
  for (let i = 1; i <= 10; i++) {
    p.helped = 100
    g.time = i * 1440
    T.closeDay(g)
  }
  assert.equal(p.leaving, true)
  X.answer(g, true)
  assert.equal(act(g, 'propose:' + n + ':3').error, undefined)
  assert.equal(p.limit, 60)
  T.closeDay(g)
  assert.equal(g.actors.includes(a), true)
  assert.equal(p.leaving, false)
})

test('weekly team play continues after round trips through the save format', () => {
  let g = initial()
  g.money = 100000
  for (const role of [1, 1, 2, 2]) hire(g, role)
  for (let i = 0; i < 1500 && g.time < 1440 * 7; i++) {
    M.tick(g, 10)
    if (g.report) g.report = null
    if (g.issue) M.answer(g, true)
    if (g.pending?.length) X.answer(g, true)
    g = unpack(JSON.parse(JSON.stringify(pack(g))))
  }
  assert.equal(g.time, 1440 * 7)
  assert.ok(g.all.guests > 0)
  assert.equal(g.actors.length, 5)
})

test('an expired temporary employee keeps urgent work until the takeover answer', () => {
  for (const useTemp of [true, false]) {
    const g = initial()
    assert.equal(act(g, 'temp:1:1:0:30').error, undefined)
    const a = g.actors.at(-1)!,
      j = job(g),
      before = g.money
    g.guests[0].room = j.room
    g.guests[0].booked = true
    M.start(a, j)
    g.time = 30
    T.teamTick(g, 1)
    assert.equal(g.pending?.[0]?.key, 'team:take:' + a.id + ':' + j.id)
    assert.equal(a.current, j)
    assert.equal(T.onDuty(g, a), false)
    assert.equal(g.money, before)
    assert.equal(M.jobs(g.actors[0]).includes(j), false)
    X.answer(g, useTemp)
    assert.equal(g.actors.includes(a), false)
    assert.equal(g.actors.at(-1)!.current, j)
    assert.equal(j.done, 85)
    assert.equal(g.actors.length, useTemp ? 2 : 1)
    assert.equal(g.money, before - (useTemp ? 160 : 0))
  }
})
test('critical pressure blocks both the first OT minute and ongoing OT without extra charges', () => {
  for (const active of [true, false]) {
    const g = initial(),
      { a, n, p } = hire(g, 1),
      j = job(g)
    M.start(a, j)
    g.guests[0].room = j.room
    g.guests[0].booked = true
    g.time = 480
    if (active) {
      T.teamTick(g, 1)
      assert.ok(p.reserve > 0)
      g.time++
      p.stress = 95
    } else a.energy = 7
    const spent = g.team!.used,
      minutes = p.overtime
    T.teamTick(g, 1)
    assert.equal(g.pending?.[0]?.key, 'team:break:' + n)
    assert.equal(T.onDuty(g, a), false)
    assert.equal(p.reserve, 0)
    assert.equal(p.overtime, minutes)
    assert.equal(g.team!.used, spent)
    assert.equal(j.done, 85)
    X.answer(g, true)
    assert.equal(T.resting(g, a), true)
    assert.match(g.pending![0].key, /team:take:/)
  }
})
function deskRelief() {
  const g = initial(),
    { a, p } = hire(g, 2),
    { a: b, p: q, n } = hire(g, 1)
  g.team!.replace = 0
  g.autoDesk = g.autoClean = false
  q.weekly[0] = [0, 480, -1]
  act(g, 'learn:' + n + ':2')
  act(g, 'allow:' + n + ':2')
  g.time = 240
  return { g, a, p, b, q }
}
test('cross-role coverage rechecks daily limit, permission and schedule before a full break', () => {
  for (const reason of ['travel', 'permission', 'shift', 'tooShort']) {
    const { g, a, p, b, q } = deskRelief()
    if (reason === 'tooShort') q.limit = 30
    if (reason === 'travel') q.limit = 31
    T.teamTick(g, 1)
    assert.equal(T.resting(g, a), false)
    assert.equal(p.delayed, 240)
    assert.equal(p.cover, reason === 'tooShort' ? -1 : b.id)
    if (reason === 'travel') {
      // Travel consumes help time. Simulate a second minute of walking.
      assert.equal(q.helped, 1)
      g.time++
      T.teamTick(g, 1)
      assert.equal(p.cover, -1)
      q.helped = 2
    }
    if (reason === 'permission') q.help[2] = false
    if (reason === 'shift') q.weekly[0] = [0, 270, -1]
    if (reason !== 'tooShort') b.xy = [196, 461]
    g.time++
    T.teamTick(g, 1)
    assert.equal(T.resting(g, a), false)
    assert.equal(p.cover, -1)
    assert.equal(q.covering, -1)
    assert.equal(p.delayed, 240)
    g.time = 255
    T.teamTick(g, 1)
    assert.equal(g.pending?.[0]?.key, 'team:break:' + a.id)
  }
})
test('loss of active desk cover offers paid relief without interrupting the existing break', () => {
  const { g, a, p, b, q } = deskRelief()
  b.xy = [196, 461]
  q.limit = 30
  T.teamTick(g, 1)
  assert.equal(T.resting(g, a), true)
  assert.equal(p.cover, b.id)
  g.time++
  T.teamTick(g, 1)
  assert.equal(g.pending?.length ?? 0, 0)
  q.weekly[0] = [0, 242, -1]
  g.time++
  T.teamTick(g, 1)
  assert.equal(g.pending?.[0]?.key, 'team:cover:' + a.id)
  const cash = g.money
  X.answer(g, true)
  assert.equal(g.money, cash - Math.ceil((28 * 100) / 60))
  assert.equal(p.restUntil, 270)
  assert.equal(p.cover, g.actors.at(-1)!.id)
})

test('absent owner stays paused while uncovered work waits for an actual replacement', () => {
  for (const tryHire of [false, true]) {
    const g = initial()
    act(g, 'temp:1:1:0:30')
    const owner = g.actors[0],
      a = g.actors[1],
      j = job(g)
    const paused = owner.current!
    owner.held.push(paused)
    M.start(owner, undefined)
    g.absent = true
    g.guests[0].room = 201
    g.guests[0].booked = true
    M.start(a, j)
    g.time = 30
    g.money = 0
    T.teamTick(g, 1)
    assert.equal(g.pending![0].no, 'รอคนพร้อม')
    X.answer(g, tryHire)
    g.time++
    T.teamTick(g, 1)
    assert.equal(g.pending!.length, 0)
    assert.equal(a.current, j)
    assert.equal(owner.current, null)
    assert.deepEqual(owner.held, [paused])
    assert.equal(T.validTeam(g), true)
    if (tryHire) {
      const { a: replacement } = hire(g, 1)
      T.teamTick(g, 1)
      assert.equal(replacement.current, j)
    } else {
      g.absent = false
      T.teamTick(g, 1)
      assert.match(g.pending![0].key, /team:take:/)
      X.answer(g, false)
      assert.equal(owner.current, j)
    }
    assert.equal(g.actors.includes(a), false)
    assert.equal(j.done, 85)
  }
})
test('private motivations stay hidden and details explain status changes', () => {
  const g = initial(),
    { a, p, n } = hire(g, 1)
  p.weekly[6] = [0, 0, -1]
  p.trait = 0
  for (const tab of ['details', 'deal', 'talk'])
    assert.doesNotMatch(T.teamScreen(g, 'team:' + tab + ':' + n)[1], /อยากลดงานช่วย/)
  T.completed(g, a, 1)
  act(g, 'warn:' + n + ':0')
  const details = T.teamScreen(g, 'team:details:' + n)[1]
  for (const label of [
    'อยากลดงานช่วย',
    'ไว้วางใจ · ถูกตำหนิไม่เป็นธรรม',
    'พลังงาน · ประจำกะ',
    'เครียด · ประจำกะ',
  ])
    assert.ok(details.includes(label), label)
})
test('a walking replacement arrives with 30 minutes available before a break can start', () => {
  const { g, a, b, p, q } = deskRelief()
  g.time = 239
  g.guests = []
  g.autoHelp = false
  g.nextWalk = 500
  b.xy = [360, 461]
  q.limit = 60
  M.tick(g, 3)
  assert.equal(T.resting(g, a), false)
  assert.equal(p.cover, b.id)
  assert.ok(b.xy[0] < 360 && b.xy[0] > 231)
  M.tick(g, 11)
  assert.equal(T.resting(g, a), true)
  assert.ok(q.limit - q.helped >= p.restUntil - g.time - 1)
  assert.equal(g.pending?.length ?? 0, 0)
  const { a: third, p: r } = hire(g, 2)
  r.weekly[0] = [0, 480, -1]
  q.help[2] = false
  M.tick(g, 1)
  assert.equal(p.cover, third.id)
  assert.equal(q.covering, -1)
  assert.equal(g.pending?.length ?? 0, 0)
})

function fractionalBreak(at = 240.4) {
  const g = initial(),
    { a, n, p } = hire(g, 2)
  g.time = at - 0.5
  g.autoDesk = g.autoHelp = false
  g.guests = []
  g.nextWalk = 3000
  g.team!.replace = 0
  g.team!.delay = 0
  p.weekly[0] = [0, 1440, 240]
  M.tick(g, 0.5)
  assert.equal(g.pending?.[0]?.key, 'team:break:' + n)
  const cash = g.money
  assert.equal(g.pending![0].no, 'จ้างแทน ฿50')
  X.answer(g, false)
  assert.equal(g.money, cash - 50)
  assert.equal(p.restUntil, at + 30)
  assert.equal(p.cover, g.actors.at(-1)!.id)
  return { g, a, p, n }
}
test('fractional break bookings keep one relief worker for the entire 30 minutes', () => {
  const { g, a, p } = fractionalBreak()
  const paid = p.cover
  M.tick(g, 0.2)
  assert.equal(g.pending?.length ?? 0, 0)
  assert.equal(p.cover, paid)
  M.tick(g, 29.7)
  assert.ok(T.resting(g, a))
  assert.equal(p.cover, paid)
  M.tick(g, 0.2)
  assert.equal(T.resting(g, a), false)
  assert.equal(g.pending?.length ?? 0, 0)
  assert.equal(g.actors.length, 2)
})
test('lost cover at a fractional minute is replaced through the exact original end', () => {
  const { g, a, p, n } = fractionalBreak()
  const previous = p.cover
  M.tick(g, 2)
  g.team!.members[previous].restUntil = g.time + 35
  M.tick(g, 0.5)
  assert.equal(g.pending?.[0]?.key, 'team:cover:' + n)
  const cash = g.money
  assert.equal(g.pending![0].yes, 'จ้างแทน ฿46')
  X.answer(g, true)
  assert.equal(g.money, cash - 46)
  const paid = p.cover
  assert.notEqual(paid, previous)
  M.tick(g, 27.4)
  assert.equal(g.pending?.length ?? 0, 0)
  assert.equal(p.cover, paid)
  assert.ok(T.resting(g, a))
  M.tick(g, 0.2)
  assert.equal(T.resting(g, a), false)
  assert.equal(g.pending?.length ?? 0, 0)
})
test('paid relief across 06:00 survives the day report and save round trip', () => {
  const { g, p, n } = fractionalBreak(1439.4)
  M.tick(g, 1440 - g.time) // Observe the exact day boundary even without an automatic report pause.
  assert.ok(g.report)
  g.report = null
  const restored = unpack(JSON.parse(JSON.stringify(pack(g))))
  M.tick(restored, 29.3)
  assert.equal(restored.pending?.length ?? 0, 0)
  assert.equal(restored.team!.members[n].cover, p.cover)
  M.tick(restored, 0.2)
  assert.equal(restored.team!.members[n].cover, -1)
  assert.equal(restored.actors.length, 2)
})
