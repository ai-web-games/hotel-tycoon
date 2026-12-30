import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/game'
import * as T from '../src/team'
import * as X from '../src/world'
import { create, weekday } from '../src/calendar'
import { pack, unpack } from '../src/storage'
import { ensureNames, guestName, fullName, validPerson, type Person, type Relation } from '../src/identity'
import { staff } from '../src/data'
import names from '../data/names.json'

const game = () => {
  const g = M.createGame()
  g.money = 200000
  g.calendar = create('2025-12-31') // Wednesday. Saturday is the fourth hotel day.
  return g
}
const reload = (g: M.Game) => unpack(JSON.parse(JSON.stringify(pack(g))))
const click = (g: M.Game, action: string) => {
  const result = T.teamAction(g, 'team:' + action)
  assert.ifError(result.error)
  return T.teamScreen(g, result.page)[1]
}
const scene = (g: M.Game, ...actions: string[]) => {
  let view = click(g, '')
  for (const action of actions) {
    assert.ok(view.includes('data-act="team:' + action + '"'), action + ' missing')
    view = click(g, action)
  }
  return view
}
const path = ['hire', 'offer:2', 'resumes:2:2']

test('six complete name pools, independent of portrait, with stable family, couple and friend identities', () => {
  const pools = Object.values(names).flatMap(group => Object.values(group))
  assert.ok(pools.every(pool => pool.length === 100))
  assert.equal(new Set(pools.flat()).size, 600)
  const party = (relation: Relation, face: number) => ({
    relation, face, people: relation === 'couple' ? 2 : 3, names: [] as Person[],
  })
  for (const chance of [0, 1]) {
    for (const relation of ['family', 'couple', 'friends'] as const) {
      const group = party(relation, 0), other = party(relation, 2)
      ensureNames(group, 45, chance)
      ensureNames(other, 45, chance)
      assert.equal(group.names.length, group.people)
      assert.deepEqual(group.names, other.names)
      assert.equal(new Set(group.names.map(p => p.first)).size, group.people)
      assert.equal(new Set(group.names.map(p => p.last)).size, relation === 'family' ? 1 : group.people)
      for (const [i, p] of group.names.entries()) {
        assert.equal(p.origin, chance ? 'west' : 'th')
        assert.ok(validPerson(p))
        assert.equal(guestName(group, i), p.first + ' ' + p.last)
      }
      ensureNames(group, 22, 1 - chance, true)
      assert.deepEqual(group.names, other.names)
    }
  }
  const legacy = party('family', 3)
  ensureNames(legacy, 7, 0, true)
  assert.equal(legacy.names[0].nickname, M.names[3])
  assert.ok(guestName(legacy).includes('(' + M.names[3] + ')'))
  assert.equal(validPerson({ ...legacy.names[0], nickname: '<svg>' }), false)
})

test('old staff keep their nicknames and histories, and merely visiting menus never activates new wages', () => {
  const g = game(), a = M.createActor(2)
  g.actors.push(a)
  for (let i = 0; i < 6; i++) T.completed(g, a, 2)
  const p = g.team!.members[2]
  p.trust = 79
  const before = structuredClone(p)
  const display = T.employeeName(g, a)
  assert.deepEqual(p, before)
  T.migrateTeamNames(g)
  T.migrateTeamNames(g)
  const { person, ...unchanged } = p
  assert.deepEqual(unchanged, before)
  assert.equal(person?.nickname, staff.names[p.name])
  assert.equal(display, fullName(person!))
  const snapshot = JSON.stringify(g)
  for (const page of ['team', 'team:contracts', 'team:person:2', 'team:hire', 'team:offer:2'])
    T.teamScreen(g, page)
  assert.equal(JSON.stringify(g), snapshot)
  const rates = scene(g, 'contracts', 'proposed:2:2')
  assert.match(rates, /฿300 → ฿500/)
  assert.match(rates, /21:00–06:00/)
  assert.equal(T.wagesDue(g), M.wages[2])
  assert.deepEqual(p.weekly, before.weekly)
  click(g, 'cancelContracts')
  scene(g, ...path, 'interview:0', 'quick', 'negotiate', 'submit')
  assert.equal(T.enabled(g), false)
  assert.equal(T.wagesDue(g), M.wages[2])
  assert.deepEqual(p.weekly, before.weekly)
  assert.equal(T.teamAction(g, 'team:sign').page, 'team:contracts')
  const restored = reload(g)
  for (const action of ['contracts', 'proposed:2:2', 'activate', 'sign']) click(restored, action)
  const q = restored.team!.members[2]
  assert.equal(T.enabled(restored), true)
  assert.deepEqual(q.person, person)
  assert.deepEqual(q.xp, before.xp)
  assert.equal(q.trust, before.trust)
  assert.deepEqual(q.weekly[0], staff.presets[2])
  assert.equal(restored.actors.length, 3)
})

test('hire an additional night clerk, negotiate a Saturday off, and pay only the agreed workdays', () => {
  let g = game()
  scene(g, ...path, 'interview:1', 'quick', 'negotiate', 'submit', 'sign')
  const first = g.actors[1]
  const original = structuredClone(g.team!.members[first.id!].weekly)
  const due = T.wagesDue(g)
  const cash = g.money
  const view = scene(g, ...path)
  assert.match(view, /21:00–06:00/)
  assert.match(view, /ประสบการณ์ระดับ/)
  assert.match(view, /ขอ ฿/)
  assert.match(view, /สะดวกกะ/)
  const selected = g.team!.vacancy!.applicants[0]
  assert.ok(T.teamAction(g, 'team:sign').error)
  assert.doesNotMatch(click(g, 'interview:0'), /team:negotiate/)
  assert.match(click(g, 'question:0'), /ขอหยุดวันเสาร์/)
  assert.doesNotMatch(click(g, 'question:2'), new RegExp(staff.needs[selected.trait]))
  click(g, 'negotiate')
  click(g, 'offerOff:5')
  assert.match(click(g, 'submit'), /ยังไม่ตกลง/)
  assert.ok(T.teamAction(g, 'team:sign').error)
  click(g, 'offerOff:5')
  click(g, 'offerShift:0')
  assert.match(click(g, 'submit'), /ช่วงเวลานี้ทำงานไม่ได้/)
  click(g, 'offerShift:2')
  click(g, 'offerPay:-25')
  click(g, 'offerPay:-25')
  assert.match(click(g, 'submit'), /ค่าแรงยังต่ำเกินไป/)
  click(g, 'offerPay:25')
  assert.match(click(g, 'submit'), /ผู้สมัครตกลงแล้ว/)
  click(g, 'offerPay:25')
  assert.ok(T.teamAction(g, 'team:sign').error, 'the revised offer needs fresh acceptance')
  click(g, 'offerPay:-25')
  click(g, 'submit')
  g = reload(g)
  assert.equal(g.money, cash)
  assert.equal(T.wagesDue(g), due)
  const details = click(g, 'sign')
  const second = g.actors[2], p = g.team!.members[second.id!]
  assert.deepEqual(p.person, selected.person)
  assert.equal(T.employeeName(g, second), fullName(selected.person))
  assert.equal(p.trait, selected.trait)
  assert.equal(p.xp[2], selected.experience * staff.growth.xpPerLevel)
  assert.equal(p.wage, selected.ask - 25)
  assert.doesNotMatch(details, new RegExp(staff.needs[p.trait]))
  assert.deepEqual(g.team!.members[first.id!].weekly, original)
  assert.equal(weekday(g, 4), 5)
  for (const day of [1, 4, 7, 11]) {
    const weekend = weekday(g, day) === 5
    assert.equal(T.shiftCount(g, 2, 2, day), weekend ? 1 : 2)
    assert.equal(T.wagesDue(g, day), due + (weekend ? 0 : p.wage))
  }
  const roster = T.teamScreen(g, 'team:offer:2')[1]
  assert.match(roster, /ศุกร์ 2 คน · เสาร์ 1 คน/)
  assert.ok(T.teamAction(g, 'team:sign').error)
  assert.equal(g.actors.length, 3)
  g.time = 1440 * 4 - 1
  M.tick(g, 1)
  assert.equal(g.money, cash - due)
  assert.equal(g.log[0].amount, -due)
})

test('a shift already over at signing is skipped on the first payroll after a save and reload', () => {
  for (const [slot, signAt] of [[0, 480], [1, 960.5]]) {
    let g = game()
    g.guests = []
    g.nextWalk = g.nextNet = 1e7
    g.time = signAt
    const cash = g.money
    scene(g, 'hire', 'offer:2', 'resumes:2:' + slot, 'interview:1', 'quick', 'negotiate', 'submit', 'sign')
    g = reload(g)
    const wage = T.employeeWage(g, g.actors[1])
    assert.ok(wage > 0)
    assert.equal(T.wagesDue(g), 0)
    assert.equal(T.shiftCount(g, 2, slot, 1), 0)
    assert.equal(T.shiftCount(g, 2, slot, 8), 1)
    M.tick(g, 1440 - g.time)
    assert.equal(g.time, 1440)
    assert.equal(g.money, cash)
    assert.equal(T.wagesDue(g), wage)
    g.time = 2879
    M.tick(g, 1)
    assert.equal(g.money, cash - wage)
    assert.equal(g.log[0].day, 2)
  }
})

test('reject or return to a candidate, then agree on a different available shift', () => {
  const g = game()
  scene(g, ...path, 'interview:1', 'quick', 'decline')
  assert.equal(g.team!.vacancy?.applicants.length, staff.hiring.profiles.length - 1)
  assert.ok(T.teamAction(g, 'team:sign').error)
  const applicant = g.team!.vacancy!.applicants[0]
  scene(g, ...path, 'interview:0', 'quick', 'negotiate', 'offerShift:1', 'submit', 'sign')
  assert.deepEqual(g.team!.members[g.actors[1].id!].person, applicant.person)
  assert.equal(T.shiftCount(g, 2, 1, 1), 1)
  assert.equal(T.shiftCount(g, 2, 2, 1), 0)
})

test('urgent agency previews show price and start time, charge once and cover the day boundary', () => {
  const g = game()
  g.time = 1395.5
  const quote = scene(g, 'hire', 'offer:2', 'agency:2')
  assert.match(quote, /05:15–07:15/)
  assert.match(quote, /ยืนยันรับเวรด่วน ฿200/)
  assert.equal(g.actors.length, 1)
  assert.equal(T.enabled(g), false)
  g.money = 100
  assert.ok(T.teamAction(g, 'team:agencyNow:2').error)
  assert.equal(T.enabled(g), false)
  assert.equal(g.money, 100)
  g.money = 900
  click(g, 'agencyNow:2')
  assert.equal(g.money, 700)
  assert.equal(g.actors.length, 2)
  assert.equal(T.onDuty(g, g.actors[1]), true)
  assert.equal(T.wagesDue(g), 0)
  const after = reload(g)
  after.time = 1440
  T.closeDay(after)
  assert.equal(T.onDuty(after, after.actors[1]), true)
  after.time = g.time + staff.hiring.agencyMinutes
  T.teamTick(after, 0.1)
  assert.equal(after.actors.length, 1)
  assert.equal(after.money, 700)
})

test('urgent agency returns to the price quote after branch contract confirmation', () => {
  const g = game()
  g.actors.push(M.createActor(2))
  const cash = g.money
  const preview = scene(g, 'hire', 'offer:1', 'agency:1', 'contracts:agency:1', 'proposed:2:2:agency:1')
  assert.match(preview, /21:00–06:00/)
  assert.equal(T.enabled(g), false)
  assert.equal(T.wagesDue(g), M.wages[2])
  const quote = click(g, 'activate:agency:1')
  assert.match(quote, /ยืนยันรับเวรด่วน ฿160/)
  assert.equal(g.actors.length, 2)
  assert.equal(g.money, cash)
  click(g, 'agencyNow:1')
  assert.equal(g.money, cash - 160)
  assert.equal(g.actors.length, 3)
  assert.equal(T.shiftCount(g, 2, 2, 1), 1)
})

test('branch selection, migration and employee transfers keep the correct identity and wage', () => {
  const g = game()
  assert.equal(X.openBranch(g, 'อีกสาขา'), '')
  scene(g, ...path, 'interview:1', 'quick', 'negotiate', 'submit', 'sign')
  const a = g.actors[1], p = g.team!.members[a.id!]
  T.completed(g, a, 2)
  const saved = structuredClone(p)
  assert.ok(T.transferMember(g, g.company!.others[0], a))
  assert.equal(g.actors.length, 2)
  scene(g, 'hire', 'site:2')
  assert.equal(g.name, 'อีกสาขา')
  assert.equal(T.enabled(g), false)
  assert.equal(T.wagesDue(g), M.wages[2])
  scene(g, 'contracts', 'activate')
  const from = g.company!.others[0]
  assert.equal(T.transferMember(from, g, a), '')
  assert.equal(from.actors.length, 1)
  const moved = g.actors.at(-1)!, q = g.team!.members[moved.id!]
  assert.deepEqual(q.person, saved.person)
  assert.deepEqual(q.xp, saved.xp)
  assert.deepEqual(q.weekly, saved.weekly)
  assert.equal(q.wage, saved.wage)
  assert.ok(q.history.some(h => h.text === saved.history[0].text))
  assert.equal(reload(g).actors.length, 3)
  T.releaseMember(g, moved)
  assert.equal(g.actors.length, 2)
  assert.equal(g.team!.members[moved.id!], undefined)
  assert.ok(T.validTeam(g))
})

test('all-day staff need a confirmed source contract before transfer to a branch using shifts', () => {
  const g = game(), a = M.createActor(1)
  g.actors.push(a)
  assert.equal(X.openBranch(g, 'สาขาปลายทาง'), '')
  const to = g.company!.others[0]
  click(to, 'activate')
  scene(g, 'contracts', 'proposed:1:2')
  const snapshot = JSON.stringify(g)
  assert.match(T.transferMember(g, to, a), /ยืนยันสัญญา.*สาขาต้นทาง/)
  assert.equal(JSON.stringify(g), snapshot)
  assert.equal(T.employeeWage(g, a), M.wages[1])
  click(g, 'activate')
  assert.equal(T.transferMember(g, to, a), '')
  const moved = to.actors.at(-1)!
  assert.equal(T.employeeWage(to, moved), staff.roles[1].daily)
  assert.equal(T.shiftCount(to, 1, 2, 1), 1)
  assert.equal(T.shiftCount(to, 1, 0, 1), 0)
})

test('a transfer between two legacy branches retains all-day coverage and the existing wage', () => {
  const g = game(), a = M.createActor(1)
  g.actors.push(a)
  assert.equal(X.openBranch(g, 'สาขาเดิม'), '')
  assert.equal(T.transferMember(g, g.company!.others[0], a), '')
  const to = reload(g).company!.others[0], moved = to.actors.at(-1)!
  assert.equal(T.enabled(to), false)
  assert.equal(T.employeeWage(to, moved), M.wages[1])
  for (const minute of [0, 600, 1200]) {
    to.time = minute
    assert.equal(T.onDuty(to, moved), true)
  }
})

test('tampered identity, interview and agreement data is rejected at save import', () => {
  const g = game()
  scene(g, ...path, 'interview:0', 'question:0', 'negotiate', 'submit')
  for (const broken of [
    { answers: [] }, { answers: [999] }, { offer: { wage: 5, off: [9], shift: 5 } },
    { person: { first: '<img>', last: 'Hall', origin: 'west' } },
  ]) {
    const bad = structuredClone(g)
    Object.assign(bad.team!.vacancy!.applicants[0], broken)
    assert.throws(() => reload(bad))
  }
  click(g, 'sign')
  g.team!.members[g.actors[1].id!].person!.last = '<i>'
  assert.throws(() => reload(g))
})

test('a permanent hire can change today or all future workdays without losing exceptions', () => {
  const g = game()
  scene(g, ...path, 'interview:1', 'quick', 'negotiate', 'submit', 'sign')
  const a = g.actors[1]
  const id = a.id!
  const p = g.team!.members[id]
  const wages = T.wagesDue(g)
  const week = structuredClone(p.weekly)
  const original = structuredClone(g.actors)
  const person = click(g, 'person:' + id)
  assert.match(person, /เปลี่ยนกะ/)
  const table = click(g, 'week:' + id)
  assert.match(table, /เฉพาะวันนี้/)
  assert.match(table, /ทุกวันทำงาน/)
  click(g, 'change:' + id + ':0:1:0')
  assert.equal(T.onDuty(g, a), true)
  assert.deepEqual(p.weekly, week)
  click(g, 'change:' + id + ':2:3:2')
  click(g, 'change:' + id + ':4:0:3')
  const before = structuredClone(p)
  const preview = scene(g, 'person:' + id, 'week:' + id, 'pattern:' + id + ':1')
  assert.match(preview, /13:00–22:00/)
  assert.match(preview, /ยืนยันเปลี่ยนกะ/)
  assert.deepEqual(p, before)
  click(g, 'applyShift:' + id + ':1')
  const saved = reload(g)
  const q = saved.team!.members[id]
  assert.deepEqual(q.weekly, before.weekly.map(s => s[1] ? staff.presets[1] : staff.presets[3]))
  assert.deepEqual(q.dates, before.dates)
  assert.equal(T.wagesDue(saved), wages)
  assert.deepEqual(saved.actors, original)
  assert.equal(T.onDuty(saved, saved.actors[1]), true)
  assert.equal(T.shiftCount(saved, 2, 2, 3), 1)
  assert.ok(T.teamAction(saved, 'team:applyShift:' + id + ':9').error)
})

test('bulk shift keeps the current duty until tomorrow, other workers and agency assignments unchanged', () => {
  const g = game()
  g.actors.push(M.createActor(1), M.createActor(2))
  click(g, 'activate')
  click(g, 'agencyNow:2')
  const temp = g.actors.at(-1)!.id!
  const people = structuredClone(g.team!.members)
  assert.doesNotMatch(click(g, 'person:' + temp), /เปลี่ยนกะ/)
  assert.ok(T.teamAction(g, 'team:applyShift:' + temp + ':1').error)
  click(g, 'applyShift:1:2')
  const q = reload(g).team!.members
  assert.deepEqual(q[temp], people[temp])
  assert.deepEqual(q[2], people[2])
  assert.deepEqual(q[1].dates[1], staff.presets[0])
  assert.ok(q[1].weekly.every(s => s[0] === staff.presets[2][0]))
  assert.equal(T.onDuty(g, g.actors[1]), true)
  g.time = 1440
  assert.equal(T.onDuty(g, g.actors[1]), false)
  g.time += staff.presets[2][0]
  assert.equal(T.onDuty(g, g.actors[1]), true)
})
