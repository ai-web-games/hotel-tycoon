import * as M from './game'
import type { Actor, Game, Job } from './game'
import { branchId, branches, switchView } from './world'
import { weekday, date as calendarDate } from './calendar'
import { drawPerson, fullName, guestName, nameRandom, validPerson, type Person } from './identity'
import * as R from './recruit'
import { btn, group, row, stat } from './recruit'

// Shifts use minutes after the start of the hotel day. A date override never mutates the weekly template.
type Shift = [start: number, length: number, pauseAfter: number]
type Entry = { at: number; text: string; positive: boolean; discussed: boolean }
type Member = {
  name: number
  person?: Person
  workdayPay?: boolean
  trait: number
  known: number
  xp: number[]
  spec: number
  wage: number
  head: boolean
  until: number
  weekly: Shift[]
  dates: Record<number, Shift>
  help: boolean[]
  limit: number
  helped: number
  priority: number
  overtime: number
  otJob: number
  reserve: number
  exceeded: number
  blocked: number
  restUntil: number
  rested: number
  delayed: number
  cover: number
  covering: number
  stress: number
  trust: number
  happy: number
  unhappy: number
  leaving: boolean
  overload: boolean
  listened: number
  history: Entry[]
  departing?: boolean
  waiting?: number[]
  trustReason?: number
}
export type Team = {
  active: boolean
  vacancy?: R.Vacancy
  hiringRound?: number
  proposedShifts?: Record<number, number>
  members: Record<number, Member>
  maxOT: number
  budget: number
  used: number
  extra: number
  crossFirst: boolean
  post: boolean[]
  energy: number
  stress: number
  delay: number
  replace: number
  wake: boolean
  sofa: boolean
  tv: boolean
}

import { staff as teamData, positions, rules, formatLimits } from './data'
const { pay, shifts, wellbeing: health, growth, morale, defaults, controls } = teamData
const { breakMinutes } = shifts
const specializationXP = growth.specializeLevel * growth.xpPerLevel
const daily = positions.map((p) => p.daily),
  hourly = positions.map((p) => p.hourly)
const { names, traits, needs, skills, specialties, dayNames } = teamData
const presets = teamData.presets as Shift[]
const wd = (day: number) => (day - 1) % 7
const id = (a: Actor) => a.id ?? a.role
const find = (g: Game, n: number) => g.actors.find((a) => id(a) === n)
const clip = (v: number) => Math.min(100, Math.max(0, v))
const skill = (j: Job) => (j.kind === 'clean' ? 1 : j.kind === 'serve' ? 2 : 0)
const urgent = (g: Game, j: Job) =>
  j.kind === 'serve' || g.guests.some((v) => v.room === j.room && (v.booked || !!v.lounge))
const unlocked = (g: Game, r: number) =>
  r === 1
    ? !!g.rooms.length
    : r === 2 || (r === 3 && M.hasFacility(g, 'tools')) || (r === 4 && M.hasFacility(g, 'laundry'))
const level = (xp: number) => Math.min(growth.maxLevel, Math.floor(xp / growth.xpPerLevel))
const expected = (a: Actor, p: Member) =>
  daily[a.role] +
  (p.trait === 2 ? pay.traitBonus : 0) +
  p.xp.reduce((sum, x) => sum + level(x) * pay.perLevel, 0) +
  (p.head ? pay.promotion : 0)

function recordFor(a: Actor): Member {
  const name = a.role ? ((id(a) - 1) % (names.length - 1)) + 1 : 0
  return {
    name,
    trait: (name + 2) % 3,
    known: 0,
    xp: [0, 0, 0, 0, 0],
    spec: 0,
    wage: daily[a.role],
    head: false,
    until: 0,
    weekly: Array.from({ length: 7 }, () => [...presets[0]]),
    dates: {},
    help: [false, false, false, false, false],
    limit: defaults.helpMinutes,
    helped: 0,
    priority: 1,
    overtime: 0,
    otJob: 0,
    reserve: 0,
    exceeded: 0,
    blocked: 0,
    restUntil: 0,
    rested: 0,
    delayed: -1,
    cover: -1,
    covering: -1,
    stress: 0,
    trust: defaults.trust,
    happy: defaults.happiness,
    unhappy: 0,
    leaving: false,
    overload: false,
    listened: 0,
    history: [],
  }
}
function team(g: Game): Team {
  return (g.team ??= {
    active: false,
    members: {},
    maxOT: defaults.maxOT,
    budget: defaults.budget,
    used: 0,
    extra: 0,
    crossFirst: false,
    post: [...defaults.post],
    energy: defaults.energy,
    stress: defaults.stress,
    delay: defaults.delay,
    replace: defaults.replace,
    wake: false,
    sofa: false,
    tv: false,
  })
}
function member(g: Game, a: Actor) {
  return (team(g).members[id(a)] ??= recordFor(a))
}
function readMember(g: Game, a: Actor) {
  return g.team?.members[id(a)] ?? recordFor(a)
}
const teamSeed = (g: Game) => parseInt(g.uid.slice(0, 8), 16) ^ Math.imul(branchId(g), 0x9e3779b9)
function identity(g: Game, a: Actor, nickname?: string) {
  const random = nameRandom(teamSeed(g) ^ Math.imul(id(a), 1097))
  const person = drawPerson(random, teamData.hiring.foreignChance)
  if (nickname) person.nickname = nickname
  return person
}
function label(p: Member) {
  return p.person && validPerson(p.person) ? fullName(p.person) : names[p.name]
}
export function employeeName(g: Game, a: Actor): string {
  const p = readMember(g, a)
  return !a.role || p.person ? label(p) : fullName(identity(g, a, names[p.name]))
}
export function migrateTeamNames(g: Game): void {
  for (const a of g.actors) {
    if (!a.role) continue
    const p = member(g, a)
    p.person ??= identity(g, a, names[p.name])
  }
}
function activate(g: Game) {
  const t = team(g)
  if (t.active) return t
  migrateTeamNames(g)
  for (const a of g.actors) {
    const p = member(g, a)
    const selected = t.proposedShifts?.[id(a)]
    if (selected !== undefined) p.weekly = p.weekly.map(() => [...presets[selected]])
  }
  delete t.proposedShifts
  t.active = true
  return t
}
export const enabled = (g: Game) => g.team?.active === true
export function staffAssigned(g: Game, role: number) {
  return g.actors.some((a) => a.role === role || (a.role && g.team?.members[id(a)]?.help[role]))
}
export function ownerMove(from: Game, to: Game) {
  if (from.growth) to.ownerMode = M.ownerMode(from)
  const xp = member(from, from.actors[0]).xp
  member(to, to.actors[0]).xp = [...xp]
}
export function manageXP(g: Game) {
  const owner = M.ownerSite(g)
  member(owner, owner.actors[0]).xp[0] += growth.managementXP
}
function log(g: Game, p: Member, text: string, positive = false) {
  p.history.unshift({ at: g.time, text, positive, discussed: false })
  p.history.length = Math.min(rules.history.employee, p.history.length)
}
export function completed(g: Game, a: Actor, s: number) {
  const p = member(g, a)
  if (p.until || ![1, 2, 3, 4].includes(s)) return
  p.xp[s] += growth.workXP
  if (!a.role) return
  log(g, p, 'ทำงาน' + skills[s] + 'เสร็จ' + (s !== a.role ? ' · ช่วยทีม' : ''), true)
  if (p.xp[s] >= specializationXP && p.xp[s] - growth.workXP < specializationXP) {
    p.known++
    if (enabled(g) && !p.spec) M.note(g, label(p) + ' เลือกความเชี่ยวชาญได้แล้ว')
  }
}
export function efficiency(g: Game, a: Actor) {
  if (!enabled(g)) return 1
  const p = member(g, a),
    s = a.current ? skill(a.current) : g.site?.repair?.who === id(a) ? 3 : a.role
  return (
    (1 +
      (s ? level(p.xp[s]) * growth.perLevel : 0) +
      (p.spec === 1 ? growth.speedBonus : 0) +
      (p.head ? growth.leadBonus : 0)) *
    (a.role && (a.energy < health.slowEnergy || p.stress > health.slowStress) ? health.tiredFactor : 1)
  )
}
function shift(p: Member, d: number): Shift {
  return p.dates[d] ?? p.weekly[wd(d)]
}
const earliestStart = -60
// The morning shift starts before the 06:00 accounting boundary. Its date,
// day off and any one-day overrides all belong to the incoming roster.
function dutyDay(g: Game, p: Member) {
  const d = M.day(g),
    now = g.time % 1440
  if (now < 1440 + earliestStart) return d
  const [from, len] = shift(p, d)
  if (now >= from && now < from + len) return d
  return d + 1
}
function stationed(g: Game, p: Member) {
  const d = dutyDay(g, p),
    [from, len] = shift(p, d),
    now = g.time - (d - 1) * 1440
  return now >= from && now < from + len && g.time >= p.restUntil && (!p.until || g.time < p.until)
}
const critical = (a: Actor, p: Member) =>
  a.energy <= health.criticalEnergy || p.stress >= health.criticalStress
const pausedForBreak = (g: Game, a: Actor) => g.pending?.some((q) => q.key === 'team:break:' + id(a))
export function onDuty(g: Game, a: Actor) {
  if (!a.role) return M.availableOwner(g)
  if (!enabled(g)) return true
  const p = member(g, a)
  if (p.departing || pausedForBreak(g, a)) return false
  return stationed(g, p) || (!!p.otJob && p.otJob === a.current?.id && p.restUntil <= g.time)
}
function allowed(p: Member, a: Actor, r: number) {
  return a.role === r || (p.help[r] && p.xp[r] > 0 && p.helped < p.limit)
}
export function canHelp(g: Game, a: Actor, r: number) {
  if (!a.role) return false
  if (!enabled(g)) return a.role === r
  const p = member(g, a)
  if (p.departing || pausedForBreak(g, a) || !stationed(g, p) || p.otJob || !allowed(p, a, r)) return false
  if (p.covering >= 0 && find(g, p.covering)?.role !== r) return false
  return r === a.role || p.priority !== 0 || !M.jobs(a).some((j) => skill(j) === a.role)
}
export function coveringDesk(g: Game, a: Actor) {
  const target = g.team?.members[id(a)]?.covering
  return target !== undefined && target >= 0 && find(g, target)?.role === 2
}

// Compute the complement of scheduled coverage. A night shift belongs to its
// starting hotel day, but the gap label uses the civil day after midnight.
export function gaps(g: Game, r: number, d: number) {
  const intervals: number[][] = []
  for (const a of g.actors) {
    if (a.role !== r) continue
    const p = readMember(g, a)
    if (p.departing) continue
    for (const date of [d, d + 1]) {
      const [from, len, after] = shift(p, date)
      const start = from + (date - d) * 1440,
        end = Math.min(1440, start + len)
      if (!len || start >= end) continue
      if (after >= 0 && after < len) {
        intervals.push([start, Math.min(start + after, end)])
        intervals.push([start + after + breakMinutes, end])
      } else intervals.push([start, end])
    }
  }
  const holes: number[][] = []
  let end = 0
  for (const [l, h] of intervals.sort(([a], [b]) => a - b)) {
    if (h <= l) continue
    if (l > end) holes.push([end, l])
    end = Math.max(end, h)
  }
  if (end < 1440) holes.push([end, 1440])
  return holes
}
// The calendar displays whole minutes. Pay for exact elapsed time and expire
// coverage at the actual end, even when it spans the hotel day boundary.
function breakOffer(g: Game, a: Actor, until = g.time + breakMinutes) {
  const day = M.day(g),
    start = Math.floor(g.time % 1440)
  const span = Math.min(1440 - start, Math.ceil(until) - Math.floor(g.time))
  const minutes = until - g.time
  const cost = Math.max(1, Math.ceil((hourly[a.role] * minutes) / 60 - 1e-8))
  return {
    minutes: Math.round(minutes * 100) / 100,
    cost,
    book: () => hire(g, a.role, day, start, span, 0, { until, cost }),
  }
}
function hire(
  g: Game,
  r: number,
  d: number,
  start: number,
  len: number,
  rate: number,
  relief?: { until: number; cost: number },
  candidate?: R.Candidate,
) {
  if (
    !unlocked(g, r) ||
    g.actors.length - 1 >= rules.limits.maxStaffPerBranch ||
    ![d, start, len, rate].every(Number.isInteger) ||
    d < M.day(g) ||
    d > M.day(g) + shifts.advanceDays ||
    start < earliestStart ||
    (start < 0 && start + len <= 0) ||
    len > 1440 ||
    start + len > 1440 ||
    len < 0
  )
    return
  const a = M.createActor(r)
  a.id = g.seq + 101
  const p = recordFor(a)
  p.person = candidate?.person ?? identity(g, a)
  if (len) {
    const cost = relief?.cost ?? Math.ceil((hourly[r] * len) / 60)
    p.until = relief?.until ?? (d - 1) * 1440 + start + len
    if (g.money < cost || p.until <= g.time) return
    M.money(g, 'จ้าง' + M.roles[r] + (relief ? 'รับเวรแทน' : 'ชั่วคราว ' + len + ' นาที'), -cost)
    p.weekly = p.weekly.map(() => [...presets[3]])
    p.dates[d] = [start, len, -1]
    if (p.until > d * 1440) p.dates[d + 1] = [0, Math.ceil(p.until - d * 1440), -1]
    p.wage = 0
  } else if (candidate) {
    if (!R.agreed(candidate)) return
    const { offer } = candidate
    p.trait = candidate.trait
    p.xp[r] = candidate.experience * growth.xpPerLevel
    p.wage = offer.wage
    p.workdayPay = true
    // Saves index the template by hotel day, so rotating only the labels keeps older shifts intact.
    p.weekly = p.weekly.map((_, index) => [
      ...presets[offer.off.includes(weekday(g, index + 1)) ? 3 : offer.shift],
    ])
    // An elapsed shift is skipped only on the signing date, including at its exact end.
    const [from, span] = shift(p, d)
    if (span && g.time % 1440 >= from + span) p.dates[d] = [...presets[3]]
  } else {
    p.xp[r] = ((p.name - 1) % 2) * growth.xpPerLevel
    if (rate < expected(a, p) - pay.offerBelow || rate > pay.maximum || rate < pay.minimum) return
    p.wage = rate
    p.weekly = p.weekly.map(() =>
      start === 0 ? [...presets[0]] : [Math.min(1440 - presets[0][1], start), presets[0][1], presets[0][2]],
    )
  }
  const t = activate(g)
  if (r === 1 && !staffAssigned(g, 1)) g.autoClean = true
  if (r === 2 && !staffAssigned(g, 2)) g.autoDesk = true
  g.seq++
  g.actors.push(a)
  t.members[id(a)] = p
  log(g, p, 'เริ่มงาน' + M.roles[r])
  manageXP(g)
  return a
}

function release(g: Game, p: Member) {
  const replacement = team(g).members[p.cover]
  if (replacement) replacement.covering = -1
  p.cover = -1
}
const arrived = (b: Actor, r: number) => r !== 2 || (b.xy[1] === 461 && Math.abs(b.xy[0] - 196) <= 35)
function canCover(g: Game, b: Actor, r: number, minutes: number) {
  if (!onDuty(g, b) || g.site?.repair?.who === id(b) || (b.current && skill(b.current) !== r)) return false
  if (!b.role) return !g.growth || M.ownerMode(g) > 0
  const q = member(g, b),
    d = dutyDay(g, q),
    [from, len] = shift(q, d)
  if (critical(b, q) || !canHelp(g, b, r) || q.delayed >= 0) return false
  const left = (q.until || (d - 1) * 1440 + from + len) - g.time
  const available = b.role === r ? left : Math.min(left, q.limit - q.helped)
  return (
    !(r !== b.role && team(g).post[b.role]) &&
    available + 1e-8 >= minutes &&
    (arrived(b, r) || available > minutes + 1e-8)
  )
}
function relief(g: Game, a: Actor, r: number, breakMinutes = 0, atPost = false) {
  const t = team(g)
  return g.actors
    .filter((b) => {
      if (g.site?.repair?.who === id(b) || b === a || !canHelp(g, b, r) || M.jobs(b).length) return false
      const q = member(g, b)
      if (q.covering >= 0 || q.delayed >= 0) return false
      return !breakMinutes || ((!atPost || arrived(b, r)) && canCover(g, b, r, breakMinutes))
    })
    .sort((b, c) => (Number(b.role !== r) - Number(c.role !== r)) * (t.crossFirst ? -1 : 1))[0]
}
function cover(g: Game, a: Actor, b: Actor) {
  member(g, a).cover = id(b)
  member(g, b).covering = id(a)
}
// A break already in progress keeps its end time, even if the cover leaves.
function lostCover(g: Game, a: Actor) {
  const p = member(g, a)
  release(g, p)
  if (p.restUntil <= g.time || !team(g).post[a.role]) return
  const replacement = relief(g, a, a.role, p.restUntil - g.time, true)
  if (replacement) return cover(g, a, replacement)
  const offer = breakOffer(g, a, p.restUntil)
  M.raise(
    g,
    'team:cover:' + id(a),
    'คนรับเวรไม่พร้อม',
    M.roles[a.role] + ' ขาดคนแทนอีก ' + offer.minutes + ' นาที · บริษัทส่งคนมาทันที ' + time(g.time) + ' น.',
    'จ้างแทน ฿' + offer.cost,
    'พักต่อโดยไม่มีคนแทน',
  )
}
function clearOT(p: Member) {
  p.reserve = p.otJob = p.exceeded = 0
}
function detach(a: Actor, j: Job) {
  if (a.resumeClean === j.id) delete a.resumeClean
  if (a.current === j) M.next(a)
  else {
    a.held = a.held.filter((x) => x !== j)
    a.queue = a.queue.filter((x) => x !== j)
  }
}
function handoff(g: Game, a: Actor, j: Job, b: Actor) {
  const p = member(g, a)
  if (!b.role && !M.availableOwner(g)) return
  const automatic = (a.current === j && a.autoCleaning) || a.resumeClean === j.id
  if (p.waiting) p.waiting = p.waiting.filter((x) => x !== j.id)
  if (p.otJob === j.id) clearOT(p)
  p.blocked = 0
  detach(a, j)
  if (!g.actors.some((c) => M.jobs(c).includes(j))) {
    M.assign(b, j, b.role === 0 && urgent(g, j) && b.current?.kind !== 'rest')
    if (automatic && b.current === j) b.autoCleaning = true
    log(g, p, 'ส่งต่อ' + M.label(j) + ' ที่ ' + M.percent(j) + '%')
    log(g, member(g, b), 'รับช่วง' + M.label(j) + ' ที่ ' + M.percent(j) + '%')
  }
}
function tryHandoff(g: Game, a: Actor, j: Job) {
  if (g.actors.some((b) => b !== a && M.jobs(b).includes(j))) {
    const p = member(g, a)
    if (p.otJob === j.id) clearOT(p)
    detach(a, j)
    return true
  }
  const r = skill(j)
  const b = relief(g, a, r) ?? (M.autoOwnerAvailable(g, r) ? g.actors[0] : undefined)
  if (!b) return false
  handoff(g, a, j, b)
  return true
}
function transfer(g: Game, a: Actor, j: Job, force = false) {
  if (tryHandoff(g, a, j)) return
  const p = member(g, a),
    r = skill(j)
  if (!M.availableOwner(g) && p.waiting?.includes(j.id)) return
  if (force && !urgent(g, j) && !g.growth) handoff(g, a, j, g.actors[0])
  else if (urgent(g, j)) {
    const len = Math.min(shifts.reliefMinutes, 1440 - Math.floor(g.time % 1440))
    const cost = Math.ceil((hourly[r] * len) / 60)
    M.raise(
      g,
      `team:take:${id(a)}:${j.id}`,
      'งานด่วนยังไม่มีคนรับช่วง',
      `${M.label(j)} · ${M.percent(j)}% บริษัทส่งคนมาทันที ${time(g.time)} น. รับเวร ${len} นาที ฿${cost} หรือส่งให้เจ้าของเมื่อพร้อม`,
      'จ้างชั่วคราว',
      M.availableOwner(g) ? 'ส่งให้เจ้าของ' : 'รอคนพร้อม',
    )
  }
}
function dismiss(g: Game, a: Actor) {
  const p = member(g, a)
  p.departing = true
  clearOT(p)
  release(g, p)
  const covered = find(g, p.covering)
  if (covered) lostCover(g, covered)
  for (const j of M.jobs(a)) transfer(g, a, j, true)
  // Keep a single reference to every pending job in the saved actor queue.
  if (M.jobs(a).length) return
  releaseMember(g, a)
  M.note(g, label(p) + (p.until ? ' จบกะชั่วคราว' : ' ลาออกแล้ว'))
}

// Settlement and work handoff happen before a transfer or an agreed termination.
export function releaseMember(g: Game, a: Actor): void {
  if (!a.role || M.jobs(a).length || !g.actors.includes(a)) return
  const t = g.team,
    p = t?.members[id(a)]
  // When a temporary contract expires during a repair, operations() releases and refunds the job.
  if (g.site?.repair?.who === id(a) && !p?.departing) return
  if (t && p) {
    release(g, p)
    const covered = t.members[p.covering]
    if (covered) covered.cover = -1
    p.covering = -1
    clearOT(p)
    delete t.members[id(a)]
  }
  if (t?.proposedShifts) delete t.proposedShifts[id(a)]
  if (g.business) delete g.business.leave[id(a)]
  if (g.pending)
    g.pending = g.pending.filter((q) => {
      const [type, , worker] = q.key.split(':')
      return type !== 'team' || +worker !== id(a)
    })
  g.actors = g.actors.filter((b) => a !== b)
  if (a.role === 2 && !staffAssigned(g, 2)) g.autoBook = g.autoDesk = false
  if (a.role === 1 && !staffAssigned(g, 1)) g.autoClean = false
}
export function transferMember(g: Game, to: Game, a: Actor): string {
  if (g === to || !a.role || !g.actors.includes(a) || !unlocked(to, a.role))
    return 'สาขาปลายทางยังไม่พร้อมสำหรับตำแหน่งนี้'
  if (to.actors.length - 1 >= rules.limits.maxStaffPerBranch) return 'สาขาปลายทางมีพนักงานเต็มแล้ว'
  const p = readMember(g, a)
  if (p.until || p.departing || p.leaving) return 'ย้ายได้เฉพาะพนักงานประจำที่ยังมีสัญญาอยู่'
  if (M.jobs(a).length || g.site?.repair?.who === id(a) || p.covering >= 0 || p.cover >= 0)
    return 'ให้พนักงานส่งต่องานหรือเวรแทนก่อน'
  if (!enabled(g) && enabled(to)) return 'ตรวจสอบกะและยืนยันสัญญาในเมนูทีมของสาขาต้นทางก่อนย้ายพนักงาน'
  if (enabled(g) && !enabled(to)) {
    if (to.actors.length > 1) return 'ยืนยันสัญญาเดิมในเมนูทีมของสาขาปลายทางก่อน'
    activate(to)
  }
  p.person ??= identity(g, a, names[p.name])
  releaseMember(g, a)
  const moved = M.createActor(a.role)
  moved.id = ++to.seq + 100
  moved.energy = a.energy
  if ((a.role === 1 || p.help[1]) && !staffAssigned(to, 1)) to.autoClean = true
  if ((a.role === 2 || p.help[2]) && !staffAssigned(to, 2)) to.autoDesk = true
  to.actors.push(moved)
  team(to).members[id(moved)] = p
  log(to, p, 'ย้ายจาก ' + g.name + ' มาสาขา ' + to.name)
  return ''
}
const reserved = (t: Team) => Object.values(t.members).reduce((sum, p) => sum + p.reserve, 0)
const remaining = (t: Team) => Math.max(0, t.budget + t.extra - t.used - reserved(t))
function overtime(g: Game, a: Actor, j: Job, dt: number) {
  const t = team(g),
    p = member(g, a)
  const room = t.maxOT - p.overtime
  if (room + 1e-8 < dt || p.blocked === j.id || p.waiting?.includes(j.id) || p.until || p.restUntil > g.time)
    return false
  const rate = (p.wage * shifts.otMultiplier) / presets[0][1]
  // Reserve projected cost against all concurrently running jobs. Meter actual time
  // (including walking), release unused amounts and ask again before any overrun.
  if (p.reserve + 1e-8 < rate * dt || !p.otJob) {
    clearOT(p)
    const cost = rate * Math.min(room, Math.max(dt, Math.ceil((j.total - j.done) / efficiency(g, a))))
    const left = remaining(t)
    if (cost > left + 1e-8) {
      p.exceeded = Math.ceil(cost - left)
      M.raise(
        g,
        `team:ot:${id(a)}:${j.id}`,
        'อนุมัติงบ OT เพิ่มไหม',
        `${label(p)} · ${M.label(j)} คาด ฿${Math.ceil(cost)} เหลือ ฿${Math.floor(left)} เกิน ฿${p.exceeded}`,
        'เพิ่มงบวันนี้',
        'ส่งต่องาน',
      )
      return true
    }
    p.reserve = cost
    p.otJob = j.id
    log(g, p, 'ทำ OT · ' + M.label(j), true)
  }
  p.reserve = Math.max(0, p.reserve - rate * dt)
  p.overtime += dt
  t.used += rate * dt
  return true
}
function pause(g: Game, a: Actor) {
  const p = member(g, a)
  clearOT(p)
  p.restUntil = g.time + breakMinutes
  p.rested = dutyDay(g, p)
  p.delayed = -1
  log(g, p, 'พัก ' + breakMinutes + ' นาที · ฟื้นพลัง ลดเครียด')
  if (a.current) {
    const b = find(g, p.cover)
    if (b && !b.current && skill(a.current) === a.role) handoff(g, a, a.current, b)
    else transfer(g, a, a.current)
  }
}
function breakCheck(g: Game, a: Actor) {
  const t = team(g),
    p = member(g, a)
  const d = dutyDay(g, p),
    [start, , after] = shift(p, d)
  const due = after >= 0 && p.rested !== d && g.time >= (d - 1) * 1440 + start + after
  const exhausted = critical(a, p)
  if (!exhausted && p.delayed < 0 && !due && a.energy > t.energy && p.stress < t.stress) return
  if (!exhausted && p.covering >= 0) return
  if (p.delayed < 0) p.delayed = g.time
  if (!exhausted && !t.post[a.role]) return pause(g, a)
  if (!exhausted && p.cover < 0) {
    let b = relief(g, a, a.role, breakMinutes)
    if (
      !b &&
      t.replace &&
      (!g.growth || M.ownerMode(g) > 0) &&
      g.site?.repair?.who !== 0 &&
      M.availableOwner(g) &&
      member(g, g.actors[0]).covering < 0
    ) {
      const owner = g.actors[0]
      const mayCover = !owner.current
        ? !g.growth || M.autoOwnerAvailable(g, a.role)
        : owner.current.kind === 'rest'
          ? t.wake
          : t.replace === 2 && (g.growth ? M.autoOwnerAvailable(g, a.role) : !urgent(g, owner.current))
      if (mayCover) {
        if (owner.current) {
          owner.held.push(owner.current)
          M.start(owner, undefined)
        }
        b = owner
      }
    }
    if (b) cover(g, a, b)
  }
  const b = find(g, p.cover)
  if (b && !exhausted && canCover(g, b, a.role, breakMinutes) && arrived(b, a.role)) return pause(g, a)
  if (exhausted || g.time - p.delayed >= t.delay)
    M.raise(
      g,
      `team:break:${id(a)}`,
      exhausted ? 'พนักงานเหนื่อยขั้นวิกฤต' : 'ถึงขีดจำกัดเลื่อนพัก',
      label(p) +
        ' · ' +
        M.roles[a.role] +
        ' ต้องพัก ' +
        breakMinutes +
        ' นาที · บริษัทส่งคนมาทันที ' +
        time(g.time) +
        ' น.',
      'พักทันที',
      'จ้างแทน ฿' + breakOffer(g, a).cost,
    )
}
function priority(g: Game, a: Actor, j: Job) {
  const p = member(g, a),
    main = skill(j) === a.role
  if (p.priority === 2) return 0
  return (main ? (p.priority === 0 ? 3 : 1) : 0) + (urgent(g, j) ? 2 : 0)
}
function sortWork(g: Game, a: Actor) {
  const p = member(g, a)
  const jobs = M.jobs(a).filter((j) => allowed(p, a, skill(j)))
  jobs.sort((x, y) => priority(g, a, y) - priority(g, a, x))
  const first = jobs[0]
  if (first && first !== a.current) {
    detach(a, first)
    M.assign(a, first, true)
    log(g, p, 'สลับไป' + M.label(first) + ' ตามลำดับงาน')
  } else if (!first && a.current) {
    a.held.push(a.current)
    M.start(a, undefined)
  }
}
export function teamTick(g: Game, dt: number) {
  if (!enabled(g)) return
  const t = team(g)
  // Stop critical staff before selecting any handoffs and before charging OT.
  for (const a of g.actors) {
    if (!a.role) continue
    const p = member(g, a),
      j = a.current
    if (!critical(a, p) || p.departing || p.restUntil > g.time) continue
    const pendingOT =
      j &&
      !p.until &&
      urgent(g, j) &&
      p.blocked !== j.id &&
      !p.waiting?.includes(j.id) &&
      allowed(p, a, skill(j)) &&
      t.maxOT - p.overtime + 1e-8 >= dt
    if (stationed(g, p) || pendingOT || (p.otJob && j?.id === p.otJob)) {
      clearOT(p)
      breakCheck(g, a)
    }
  }
  for (const a of [...g.actors]) {
    const p = member(g, a)
    if (p.otJob && (a.current?.id !== p.otJob || stationed(g, p))) clearOT(p)
    if (p.departing || (p.until && g.time >= p.until)) {
      dismiss(g, a)
      continue
    }
    if (p.cover >= 0) {
      const b = find(g, p.cover)
      if (p.restUntil > g.time) {
        if (!b || !canCover(g, b, a.role, p.restUntil - g.time)) lostCover(g, a)
      } else if (p.delayed < 0 || !b || !canCover(g, b, a.role, breakMinutes)) release(g, p)
    }
    if (!a.role && M.availableOwner(g) && p.covering < 0 && !a.current && a.held.length) M.next(a)
  }
  for (const a of g.actors) {
    if (!a.role) continue
    const p = member(g, a),
      scheduled = stationed(g, p)
    if (p.departing || pausedForBreak(g, a)) continue
    const d = dutyDay(g, p),
      [from, len] = shift(p, d)
    const elapsed = g.time - (d - 1) * 1440 - from
    if (len && elapsed >= 0 && elapsed < dt) log(g, p, 'เริ่มกะ ' + period(shift(p, d)))
    if (len && elapsed >= len && elapsed < len + dt)
      log(g, p, 'หมดกะ · พลังงาน ' + Math.round(a.energy) + '% เครียด ' + Math.round(p.stress) + '%')
    if (!scheduled && p.delayed >= 0) {
      release(g, p)
      p.delayed = -1
    }
    if (scheduled) breakCheck(g, a)
    if (pausedForBreak(g, a)) continue
    if (stationed(g, p)) {
      sortWork(g, a)
      if (p.waiting)
        p.waiting = p.waiting.filter((j) =>
          M.jobs(a).some((task) => task.id === j && !allowed(p, a, skill(task))),
        )
    }
    for (const j of M.jobs(a)) {
      const qualified = allowed(p, a, skill(j))
      if (!qualified && a.current === j) clearOT(p)
      if (qualified && stationed(g, p)) continue
      if (p.restUntil > g.time && !urgent(g, j)) continue
      if (qualified && a.current === j && urgent(g, j)) {
        if (tryHandoff(g, a, j) || overtime(g, a, j, dt)) continue
      }
      if (a.current === j) clearOT(p)
      transfer(g, a, j)
    }
    if (!onDuty(g, a)) {
      const resting = g.time < p.restUntil && M.hasFacility(g, 'break')
      a.energy = clip(
        a.energy +
          dt * (resting ? (t.sofa ? health.sofaRecovery : health.breakRecovery) : health.offDutyRecovery),
      )
      p.stress = clip(
        p.stress - dt * (resting ? (t.tv ? health.tvRelief : health.breakRelief) : health.offDutyRelief),
      )
      continue
    }
    const cross =
      (a.current && skill(a.current) !== a.role) ||
      (g.site?.repair?.who === id(a) && a.role !== 3 && canHelp(g, a, 3)) ||
      (p.covering >= 0 && find(g, p.covering)?.role !== a.role)
    if (cross) p.helped = Math.min(p.limit, p.helped + dt)
    const factor = p.spec === 2 ? growth.staminaFactor : 1
    a.energy = clip(a.energy - dt * factor * (a.current ? health.workFatigue : health.idleFatigue))
    p.stress = clip(
      p.stress +
        dt *
          factor *
          (p.otJob
            ? health.otStress
            : cross
              ? health.helpStress
              : a.current
                ? health.workStress
                : health.idleStress),
    )
  }
}
export function teamAnswer(g: Game, key: string, yes: boolean) {
  if (!enabled(g) || !key.startsWith('team:')) return
  const [, what, n, num] = key.split(':'),
    a = find(g, +n)
  if (!a?.role) return
  const p = member(g, a),
    t = team(g)
  const j = M.jobs(a).find((j) => j.id === +num)
  if (what === 'ot' && j && p.exceeded) {
    if (yes) t.extra += p.exceeded
    else {
      p.blocked = j.id
      transfer(g, a, j)
    }
    p.exceeded = 0
  }
  if (what === 'take' && j) {
    const from = Math.floor(g.time % 1440)
    const b = yes && hire(g, skill(j), M.day(g), from, Math.min(shifts.reliefMinutes, 1440 - from), 0)
    if (!b && !M.availableOwner(g)) {
      if (!p.waiting?.includes(j.id)) (p.waiting ??= []).push(j.id)
      M.note(g, (yes ? 'จ้างไม่ได้ · ' : '') + 'เก็บงานไว้รอพนักงานหรือเจ้าของกลับสาขา')
    } else if (yes && !b) {
      M.note(g, 'จ้างไม่ได้ ตรวจเงินและตำแหน่ง')
      transfer(g, a, j)
    } else handoff(g, a, j, b || g.actors[0])
    if (p.departing && !M.jobs(a).length) dismiss(g, a)
  }
  if (what === 'cover' && yes && p.restUntil > g.time && p.cover < 0) {
    const b = breakOffer(g, a, p.restUntil).book()
    if (b) cover(g, a, b)
    else {
      M.note(g, 'จ้างไม่ได้ ตรวจเงินและตำแหน่ง')
      lostCover(g, a)
    }
  }
  if (what === 'break' && p.delayed >= 0) {
    if (!yes) {
      const b = breakOffer(g, a).book()
      if (b) {
        release(g, p)
        cover(g, a, b)
      } else M.note(g, 'จ้างไม่ได้ พักทันทีเพื่อความปลอดภัย')
    }
    pause(g, a)
  }
  if (what === 'quit' && p.leaving) {
    if (!yes) dismiss(g, a)
    else M.note(g, 'เปิดทีม → ' + label(p) + ' → เจรจา ภายในวันนี้')
  }
}
export function employeeWage(g: Game, a: Actor): number {
  if (!enabled(g)) return M.wages[a.role] || 0
  const p = readMember(g, a)
  return p.departing ? 0 : p.wage
}
export function wagesDue(g: Game, d = M.day(g)) {
  const overtime = enabled(g) ? Math.ceil(g.team!.used - 1e-8) : 0
  return g.actors.reduce((sum, a) => {
    const p = g.team?.members[id(a)]
    if (enabled(g) && p && (g.growth || p.workdayPay) && !shift(p, d)[1]) return sum
    return sum + employeeWage(g, a)
  }, overtime)
}
function cause(a: Actor, p: Member) {
  if (
    p.helped > morale.excessHelp ||
    p.stress > morale.excessStress ||
    p.overtime > morale.excessOT ||
    p.overload
  )
    return 'ภาระงานหนัก'
  if (p.wage < expected(a, p)) return 'ค่าแรงต่ำกว่าที่หวัง'
  if (!p.weekly.some((s) => !s[1])) return 'ไม่มีวันหยุด'
  return p.known ? needs[p.trait] : 'ยังไม่พบปัญหา'
}
export function closeDay(g: Game) {
  if (!enabled(g)) return
  const t = team(g)
  t.used = t.extra = 0
  for (const a of [...g.actors]) {
    const p = member(g, a)
    if (!a.role) continue
    if (p.departing || (p.until && g.time >= p.until) || p.leaving) {
      dismiss(g, a)
      continue
    }
    for (const d of Object.keys(p.dates)) if (+d < M.day(g)) delete p.dates[+d]
    if (!p.until) {
      p.overload =
        p.helped > morale.excessHelp || p.overtime > morale.excessOT || p.stress > morale.excessStress
      const change =
        (p.wage < expected(a, p) ? morale.lowPay : morale.fairPay) +
        (p.weekly.some((s) => !s[1]) ? morale.dayOff : morale.noDayOff) -
        (p.overload ? (p.trait === 0 ? morale.sensitiveOverload : morale.overload) : 0)
      p.happy = clip(p.happy + change)
      p.unhappy = p.happy < morale.unhappyBelow ? p.unhappy + 1 : 0
      log(
        g,
        p,
        `พอใจ ${change >= 0 ? '+' : ''}${change} · ${cause(a, p)} · ช่วย ${Math.round(p.helped)} นาที OT ${Math.round(p.overtime)} นาที`,
      )
      if (morale.riskDays.slice(0, -1).includes(p.unhappy))
        M.note(g, label(p) + ' ' + risk(p) + ' · ' + cause(a, p))
      if (p.unhappy >= morale.riskDays[3]) {
        p.leaving = true
        M.raise(
          g,
          'team:quit:' + id(a),
          label(p) + ' ขอลาออก',
          cause(a, p) + ' · ตกลงข้อเสนอในเมนูทีมก่อนจบวัน',
          'ขอเจรจา',
          'ยอมรับใบลาออก',
        )
      }
    }
    clearOT(p)
    p.helped = p.overtime = p.blocked = 0
    p.delayed = -1
  }
  // The 06:00 accounting tick skips teamTick. Transfer night work now so
  // a save taken on the report already references the incoming worker.
  if (g.growth)
    for (const a of g.actors) {
      if (!a.role || onDuty(g, a)) continue
      for (const j of M.jobs(a)) tryHandoff(g, a, j)
    }
}

function risk(p: Member) {
  return p.leaving
    ? 'ขอลาออก'
    : p.unhappy >= morale.riskDays[2]
      ? 'คิดลาออก'
      : p.unhappy >= morale.riskDays[1]
        ? 'ขอคุย'
        : p.unhappy >= morale.riskDays[0]
          ? 'ไม่พอใจ'
          : 'ต่ำ'
}
const time = (n: number) => M.timeText(n)
const date = (g: Game, d: number) => dayNames[weekday(g, d)] + ' ' + calendarDate(g, d, true)
const period = ([s, l, b]: Shift) =>
  !l ? 'หยุด' : time(s) + '–' + time(s + l) + (b >= 0 && b < l ? ' · พัก ' + time(s + b) : '')

const roles = [1, 2, 3, 4]
const nextDays = (g: Game) => Array.from({ length: shifts.scheduleDays }, (_, i) => M.day(g) + i)
const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function status(g: Game, a: Actor) {
  const p = member(g, a)
  if (p.departing) return 'รอส่งต่องาน'
  if (p.restUntil > g.time) return 'พักถึง ' + time(p.restUntil)
  if (!onDuty(g, a)) return 'นอกกะ'
  if (p.otJob) return 'ทำ OT'
  return a.current
    ? M.label(a.current) + ' ' + M.percent(a.current) + '%'
    : p.covering >= 0
      ? 'รับเวรแทน'
      : 'ว่าง'
}
function legacyContracts(g: Game) {
  return !enabled(g) && g.actors.some((a) => a.role)
}
function branchPicker(g: Game) {
  const sites = branches(g)
  return (
    stat('สาขา', escape(g.name)) +
    (sites.length > 1
      ? sites
          .filter((b) => b !== g)
          .map((b) => btn('site:' + branchId(b), 'เปลี่ยนเป็น ' + escape(b.name), 'plain'))
          .join('')
      : '')
  )
}
function contractPreview(g: Game, nextPage: string) {
  const staff = g.actors.filter((a) => a.role)
  const old = wagesDue(g)
  const next = staff.reduce((sum, a) => sum + readMember(g, a).wage, 0)
  return (
    stat('สาขา', escape(g.name)) +
    stat('ค่าแรงเดิมต่อวัน', '฿' + old) +
    stat('หลังเปลี่ยนสัญญา', '฿' + next + ' + OT') +
    '<p>สัญญาเดิมทำงานตลอดวัน กะและค่าแรงใหม่จะเริ่มเมื่อยืนยันเฉพาะสาขานี้</p>' +
    staff
      .map((a) => {
        const p = readMember(g, a)
        const chosen = g.team?.proposedShifts?.[id(a)] ?? 0
        return (
          '<h3>' +
          employeeName(g, a) +
          '</h3>' +
          stat(M.roles[a.role], '฿' + M.wages[a.role] + ' → ฿' + p.wage + '/วัน') +
          '<p>กะใหม่ทุกวัน · ' +
          period(presets[chosen]) +
          '</p>' +
          group(
            ...R.shiftNames.map((name, i) =>
              btn('proposed:' + id(a) + ':' + i + nextPage, name, i === chosen ? 'primary' : 'full'),
            ),
          )
        )
      })
      .join('') +
    btn('activate' + nextPage, 'ยืนยันสัญญาและตารางกะสาขานี้', 'primary') +
    btn('cancelContracts', 'คงสัญญาเดิม', 'plain')
  )
}
export function shiftCount(g: Game, role: number, preset: number, day: number) {
  const [start, length] = presets[preset]
  return g.actors.filter((a) => {
    if (a.role !== role) return false
    if (!enabled(g)) return true
    const p = readMember(g, a)
    const [from, span] = shift(p, day)
    return !p.departing && from <= start && from + span >= start + length
  }).length
}
function shiftsForRole(g: Game, role: number) {
  return R.shiftNames
    .map((_, i) => {
      const counts = nextDays(g)
        .map((day) => dayNames[weekday(g, day)] + ' ' + shiftCount(g, role, i, day) + ' คน')
        .join(' · ')
      return row('resumes:' + role + ':' + i, 'กะ' + R.shiftLabel(i) + ' · จ้างเพิ่ม', counts)
    })
    .join('')
}
function agencyOffer(g: Game, role: number) {
  const minutes = teamData.hiring.agencyMinutes
  const until = g.time + minutes
  const start = Math.floor(g.time % 1440)
  const span = Math.min(1440 - start, Math.ceil(until) - Math.floor(g.time))
  const cost = Math.ceil((hourly[role] * minutes) / 60)
  return { minutes, until, cost, start, span }
}
function workScreen(g: Game, a: Actor) {
  let html = ''
  if (canHelp(g, a, 1))
    for (const r of g.rooms)
      if (r.dirt.some(Boolean) && !M.roomTask(g, r.no))
        html += btn('clean:' + id(a) + ':' + r.no, 'เตรียมห้อง ' + r.no)
  if (canHelp(g, a, 2))
    for (const v of g.guests) {
      if (M.guestJob(g, v) || (v.online && !v.booked) || M.waitingDecision(g, v)) continue
      for (const r of g.rooms.filter((r) => M.free(g, r, v)))
        html += btn(`serve:${id(a)}:${r.no}:${v.id}`, `รับ${guestName(v)} · ห้อง ${r.no}`)
    }
  return html || '<p>ยังไม่มีห้องหรือแขกที่รับงานได้ งานซ่อมและซักรีดใช้คิวของแผนก</p>'
}
const settings: Record<keyof typeof controls, string> = {
  maxOT: 'OT สูงสุดต่อคน (นาที)',
  budget: 'งบ OT ต่อวัน (บาท)',
  energy: 'พักเมื่อพลังงานต่ำกว่า',
  stress: 'พักเมื่อเครียดถึง',
  delay: 'เลื่อนพักได้ (นาที)',
  replace: 'เจ้าของรับเวร',
}
function policy(g: Game, t: Team) {
  return (
    stat('OT ใช้ไป / กันไว้', `฿${Math.ceil(t.used)} / ${Math.ceil(reserved(t))}`) +
    Object.entries(settings)
      .map(([k, label]) => {
        const val = t[k as keyof typeof controls]
        return btn(
          'set:' + k,
          label + ' · ' + (k === 'replace' ? ['ไม่แทน', 'เมื่อว่าง', 'แทรกงานทั่วไป'][val] : val),
        )
      })
      .join('') +
    btn('wake', 'ปลุกเจ้าของให้รับเวร · ' + (t.wake ? 'ได้' : 'ไม่ได้')) +
    btn('order', 'หาคนรับช่วง · ' + (t.crossFirst ? 'ต่างตำแหน่งก่อน' : 'ตำแหน่งเดียวกันก่อน')) +
    '<h3>ต้องมีคนแทนก่อนพัก</h3>' +
    roles
      .map((r) =>
        btn('post:' + r, M.roles[r] + (t.post[r] ? ' · เปิด' : ' · ปิด'), t.post[r] ? 'primary' : 'full'),
      )
      .join('') +
    '<h3>ห้องพักผ่อน</h3>' +
    (M.hasFacility(g, 'break')
      ? btn('sofa', 'โซฟา · ฟื้นพลัง ' + (t.sofa ? '✓' : '฿' + pay.sofa), 'full', t.sofa) +
        btn('tv', 'ทีวี · ลดเครียด ' + (t.tv ? '✓' : '฿' + pay.tv), 'full', t.tv)
      : '<p>สร้างห้องพักผ่อนก่อนซื้อโซฟาและทีวี</p>')
  )
}
export function teamScreen(g: Game, page: string): [string, string] {
  const [, tab = '', s = '', x = '', y = ''] = page.split(':')
  const n = +s,
    a = find(g, n),
    d = M.day(g),
    back = btn('', 'กลับหน้าทีม', 'plain')
  const legacy = legacyContracts(g)
  const search = g.team?.vacancy
  const resume = search
    ? row(R.resumes(search), 'ดูผู้สมัครต่อ', M.roles[search.role] + ' · กะ' + R.shiftLabel(search.shift))
    : ''
  const hiringClosed = g.office || (g.business && g.business.mode !== 'open')
  if (!hiringClosed && search && ['resumes', 'interview', 'negotiate'].includes(tab))
    return R.recruitmentScreen(search, page.slice(5), escape(g.name), legacy)
  if (!hiringClosed && tab === 'hire')
    return [
      'รับสมัครพนักงาน',
      branchPicker(g) +
        resume +
        '<h3>เลือกตำแหน่ง</h3>' +
        roles
          .map((r) =>
            row(
              'offer:' + r,
              M.roles[r],
              (unlocked(g, r)
                ? 'เลือกกะ'
                : 'ต้องมี' + ['', 'ห้องพัก', 'เคาน์เตอร์', 'อุปกรณ์ซ่อม', 'ห้องซักรีด'][r]) +
                ` · ฿${daily[r]}/วัน · ฿${hourly[r]}/ชม.`,
              !unlocked(g, r),
            ),
          )
          .join('') +
        back,
    ]
  if (!hiringClosed && tab === 'offer' && unlocked(g, n))
    return [
      M.roles[n],
      stat('สาขา', escape(g.name)) +
        '<h3>จำนวนคนตามตาราง · เลือกกะเพื่อดูเรซูเม่</h3>' +
        (legacy ? '<p>รวมคนที่ยังทำงานตลอดวันตามสัญญาเดิม</p>' : '') +
        shiftsForRole(g, n) +
        '<h3>ต้องการคนชั่วคราว</h3>' +
        btn('agency:' + n, 'รับเวรด่วนผ่านบริษัท · ดูราคา') +
        btn('temps:' + n, 'เลือกวันและกะ') +
        (enabled(g) ? btn('gaps:' + n, 'เลือกช่วงที่ขาดคน') : '') +
        btn('hire', 'เลือกตำแหน่งอื่น', 'plain') +
        back,
    ]
  if (!hiringClosed && tab === 'agency' && unlocked(g, n)) {
    const quote = agencyOffer(g, n)
    return [
      'บริษัทจัดหางาน',
      stat('สาขา', escape(g.name)) +
        stat('ตำแหน่ง', M.roles[n]) +
        stat('มารับเวรทันที', time(g.time) + '–' + time(quote.until)) +
        stat('ค่าเวร ' + quote.minutes + ' นาที', '฿' + quote.cost) +
        '<p>จ่ายครั้งเดียว ฿' +
        hourly[n] +
        '/ชม. · งานประจำเริ่มที่ ฿' +
        daily[n] +
        '/วัน</p>' +
        (legacy
          ? btn('contracts:agency:' + n, 'ตรวจสัญญาเดิมก่อนจ้าง')
          : btn('agencyNow:' + n, 'ยืนยันรับเวรด่วน ฿' + quote.cost, 'primary', quote.cost > g.money)) +
        btn('offer:' + n, 'เลือกผู้สมัครและสัมภาษณ์เอง', 'plain') +
        back,
    ]
  }
  if (!enabled(g) && (tab === 'contracts' || (legacy && tab === 'temps'))) {
    const nextPage =
      tab === 'temps'
        ? ':temps:' + n
        : ['agency', 'temps'].includes(s) && unlocked(g, +x)
          ? ':' + s + ':' + +x
          : ''
    return ['ตรวจสัญญาเดิม', contractPreview(g, nextPage)]
  }
  if (!enabled(g) && (tab !== 'temps' || !unlocked(g, n) || hiringClosed)) {
    const people = g.actors.filter((a) => a.role)
    return [
      'จัดการทีม',
      branchPicker(g) +
        stat('ค่าแรงวันนี้', '฿' + wagesDue(g)) +
        (hiringClosed ? '' : btn('hire', 'จ้างเพิ่ม', 'primary') + resume) +
        (legacy
          ? '<p>สัญญาเดิม · ยังไม่เปลี่ยนค่าแรงหรือตารางกะ</p>' +
            people
              .map((a) => stat(employeeName(g, a), M.roles[a.role] + ' · ฿' + employeeWage(g, a)))
              .join('') +
            btn('contracts', 'เปลี่ยนกะ · ตรวจสัญญาเดิมก่อน')
          : '<p>ยังไม่มีพนักงานประจำสาขานี้</p>' +
            (hiringClosed ? '' : btn('activate', 'เปิดใช้ตารางกะและนโยบายทีม', 'plain'))) +
        stat('ทักษะบริหารของเจ้าของ', readMember(g, g.actors[0]).xp[0] + ' XP'),
    ]
  }
  const t = g.team!
  if (tab === 'policy') return ['นโยบายกะและพัก', policy(g, t) + back]
  if (!hiringClosed && tab === 'temps' && unlocked(g, n)) {
    return [
      'ชั่วคราว · ' + M.roles[n],
      '<p>อัตราชั่วโมงละ ฿' +
        hourly[n] +
        ' · จ่ายทันที</p>' +
        nextDays(g)
          .map(
            (day) =>
              '<h3>' +
              date(g, day) +
              '</h3>' +
              group(
                ...['เช้า', 'บ่าย', 'ดึก'].map((name, i) =>
                  btn(
                    'temp:' + n + ':' + day + ':' + presets[i][0] + ':' + presets[i][1],
                    name + ' ' + time(presets[i][0]) + ' ฿' + Math.ceil((hourly[n] * presets[i][1]) / 60),
                    'full',
                    g.time > (day - 1) * 1440 + presets[i][0],
                  ),
                ),
              ),
          )
          .join('') +
        back,
    ]
  }
  if (tab === 'gaps' && roles.includes(n)) {
    const dates = nextDays(g)
      .map((day) => {
        const intervals = gaps(g, n, day)
          .map(([from, to]) => [day === d ? Math.max(Math.floor(g.time % 1440), from) : from, to])
          .filter(([l, h]) => h > l)
        return (
          '<h3>' +
          date(g, day) +
          '</h3>' +
          (intervals
            .map(([l, h]) => {
              const len = h - l
              return row(
                `temp:${n}:${day}:${l}:${len}`,
                (l >= 1440 - M.dayOffset ? dayNames[weekday(g, day + 1)] + ' ' : '') +
                  time(l) +
                  '–' +
                  time(h),
                'ยืนยันจ้างแทน ฿' + Math.ceil((hourly[n] * len) / 60),
                !unlocked(g, n),
              )
            })
            .join('') || '<p>ครบเวร</p>')
        )
      })
      .join('')
    return [
      'เวรว่าง · ' + M.roles[n],
      '<p>วันโรงแรมเริ่ม ' + time(0) + ' น. รวมช่วงพักตามแผน</p>' + dates + back,
    ]
  }
  if (tab && a) {
    const p = member(g, a),
      rosterDay = dutyDay(g, p),
      name = employeeName(g, a),
      info = btn('details:' + n, 'รายละเอียด')
    if (tab === 'person' && a.role)
      return [
        name + ' · ' + M.roles[a.role],
        `<p><span class="badge">${p.leaving ? 'ขอลาออก' : p.stress > morale.stressedAbove ? 'เครียด' : p.happy >= morale.happyAt ? 'อารมณ์ดี' : 'กังวล'}</span> ${status(g, a)}</p>` +
          (p.until
            ? stat('กะชั่วคราว · จ่ายแล้ว', period(shift(p, rosterDay)))
            : row('week:' + n, 'เปลี่ยนกะ', date(g, rosterDay) + ' · ' + period(shift(p, rosterDay)))) +
          group(btn('talk:' + n, 'พูดคุย'), btn('work:' + n, 'สั่งงาน'), info) +
          back,
      ]
    if (tab === 'work') return ['สั่งงาน · ' + name, workScreen(g, a) + info]
    if (tab === 'details' || !a.role) {
      const skillList = p.xp
        .map((v, i) => (i || !a.role ? stat(skills[i], `ระดับ ${level(v)} · ${v} XP`) : ''))
        .join('')
      if (!a.role) return ['ทักษะเจ้าของ', skillList + back]
      const trust = ['เริ่มงาน', 'เจ้าของรับฟัง', 'ได้รับคำชม', 'ถูกตำหนิไม่เป็นธรรม', 'ได้รับคำแนะนำ'][
        p.trustReason ?? 0
      ]
      const recovering = !onDuty(g, a)
      const load = p.otJob
        ? 'ทำ OT'
        : p.covering >= 0
          ? 'รับเวรแทน'
          : a.current
            ? 'ทำงานต่อเนื่อง'
            : 'ประจำกะ'
      const room = recovering && p.restUntil > g.time && M.hasFacility(g, 'break')
      return [
        name + ' · ' + (p.head ? 'หัวหน้า' : '') + M.roles[a.role],
        `<p>${p.known ? traits[p.trait] + ' · ' + needs[p.trait] : 'คุยกันเพื่อรู้จักมากขึ้น'}<br>${status(g, a)} · ${period(shift(p, rosterDay))}</p>` +
          stat('พอใจ', Math.round(p.happy) + '%') +
          stat('ไว้วางใจ · ' + trust, Math.round(p.trust) + '%') +
          stat(
            'พลังงาน · ' + (recovering ? (room && t.sofa ? 'พักบนโซฟา' : 'พักฟื้น') : load),
            Math.round(a.energy) + '%',
          ) +
          stat(
            'เครียด · ' + (recovering ? (room && t.tv ? 'ดูทีวีผ่อนคลาย' : 'พักผ่อน') : load),
            Math.round(p.stress) + '%',
          ) +
          stat('เสี่ยงลาออก', risk(p) + ' · ' + p.unhappy + ' วัน') +
          (p.until
            ? '<p>ชั่วคราว · จ่ายแล้ว</p>'
            : `<p>${cause(a, p)} · ฿${p.wage}/${g.growth || p.workdayPay ? 'วันทำงาน' : 'วัน'}</p>` +
              group(
                btn('week:' + n, 'เปลี่ยนกะ'),
                btn('train:' + n, 'ฝึกทักษะ'),
                btn('deal:' + n, 'เจรจา'),
              )) +
          group(btn('talk:' + n, 'คุยและดูประวัติ'), btn('work:' + n, 'สั่งงาน')) +
          '<h3>ความเชี่ยวชาญ · ' +
          specialties[p.spec] +
          '</h3>' +
          (!p.until && !p.spec
            ? p.xp.some((v) => v >= specializationXP)
              ? group(
                  btn('spec:' + n + ':1', specialties[1] + ' +' + Math.round(100 * growth.speedBonus) + '%'),
                  btn(
                    'spec:' + n + ':2',
                    'เหนื่อยช้าลง ' + Math.round(100 * (1 - growth.staminaFactor)) + '%',
                  ),
                )
              : '<p>เลือกได้เมื่อมีทักษะระดับ ' + growth.specializeLevel + '</p>'
            : '') +
          skillList +
          back,
      ]
    }
    if (tab === 'pattern' && !p.until && x && R.shiftNames[+x]) {
      const workdays = p.weekly.filter((s) => s[1]).length
      return [
        'ยืนยันเปลี่ยนกะ',
        '<h3>' +
          name +
          ' · ' +
          M.roles[a.role] +
          '</h3>' +
          stat('กะ' + R.shiftNames[+x], period(presets[+x])) +
          stat('เริ่มใช้', date(g, rosterDay + 1)) +
          stat('ตารางประจำ', workdays + ' วันต่อสัปดาห์') +
          '<p>เปลี่ยนทุกวันทำงานตั้งแต่พรุ่งนี้ รวมเวลาพักตามกะใหม่ คงกะวันนี้ วันหยุด และวันที่จัดแยกไว้</p>' +
          btn('applyShift:' + n + ':' + x, 'ยืนยันเปลี่ยนกะ', 'primary', !workdays) +
          '<button class="plain" data-act="back">ยกเลิก</button>',
      ]
    }
    if (tab === 'week' && !p.until)
      return [
        'เปลี่ยนกะ · ' + name,
        row(
          `edit:${n}:${wd(rosterDay)}:${rosterDay}`,
          'เฉพาะวันนี้ · ' + date(g, rosterDay),
          period(shift(p, rosterDay)),
        ) +
          '<h3>ทุกวันทำงาน · เริ่มพรุ่งนี้</h3>' +
          (p.weekly.some((s) => s[1])
            ? group(
                ...R.shiftNames.map((label, i) =>
                  btn('pattern:' + n + ':' + i, label + '<br><small>' + time(presets[i][0]) + '</small>'),
                ),
              )
            : '<p>เลือกวันทำงานจากตารางประจำสัปดาห์ก่อน</p>') +
          '<h3>ตารางประจำสัปดาห์</h3>' +
          dayNames
            .map((day, i) => {
              const index = (i + dayNames.length - weekday(g, 1)) % dayNames.length
              return row(`edit:${n}:${index}:0`, day, period(p.weekly[index]))
            })
            .join('') +
          '<h3>เปลี่ยนเฉพาะวันที่เลือก</h3>' +
          nextDays(g)
            .filter((day) => day > rosterDay)
            .map((day) =>
              row(
                `edit:${n}:${wd(day)}:${day}`,
                date(g, day),
                period(shift(p, day)) + (p.dates[day] ? ' · แก้แล้ว' : ''),
              ),
            )
            .join('') +
          (hiringClosed ? '' : btn('offer:' + a.role, 'ดูจำนวนคนแต่ละกะและจ้างเพิ่ม')) +
          btn('gaps:' + a.role, 'ตรวจเวรว่าง') +
          info,
      ]
    if (tab === 'edit' && !p.until) {
      const z = +y ? shift(p, +y) : p.weekly[+x],
        prefix = `change:${n}:${x}:${y}:`
      return [
        +y ? date(g, +y) : 'ทุกวัน' + dayNames[weekday(g, +x + 1)],
        '<p>' +
          name +
          ' · ' +
          period(z) +
          '</p>' +
          group(
            ...[...R.shiftNames, 'หยุด'].map((l, i) =>
              btn(prefix + i, l, z.every((v, k) => v === presets[i][k]) ? 'primary' : 'full'),
            ),
          ) +
          (z[1]
            ? ['เริ่ม ' + time(z[0]), 'เลิก ' + time(z[0] + z[1])]
                .map(
                  (l, i) =>
                    '<h3>' +
                    l +
                    '</h3>' +
                    group(
                      ...shifts.adjustments.map((v) =>
                        btn(prefix + (i + 4) + ':' + v, (v > 0 ? '+' : '') + v),
                      ),
                    ),
                )
                .join('') +
              btn(
                prefix + '6',
                'พัก ' + breakMinutes + ' นาที · ' + (z[2] < 0 ? 'ไม่กำหนด' : time(z[0] + z[2])),
              )
            : '') +
          (+y ? btn(prefix + '7', 'กลับไปใช้ตารางประจำ') : '') +
          btn('week:' + n, 'บันทึกและกลับ', 'primary'),
      ]
    }
    if (tab === 'train')
      return [
        'ฝึกงาน · ' + name,
        stat('เวลาช่วยวันนี้', Math.round(p.helped) + ' / ' + p.limit + ' นาที') +
          btn('limit:' + n, 'ปรับเวลาช่วยสูงสุด') +
          btn('priority:' + n, 'ลำดับ · ' + ['งานหลักก่อน', 'งานด่วนก่อน', 'ตามคิว'][p.priority]) +
          roles
            .filter((r) => r !== a.role)
            .map(
              (r) =>
                `<h3>${skills[r]} · ${p.xp[r]} XP</h3>` +
                group(
                  btn('learn:' + n + ':' + r, 'อบรม ฿' + pay.course),
                  btn('allow:' + n + ':' + r, p.help[r] ? 'อนุญาตแล้ว' : 'เปิดสิทธิ์ช่วย', 'full', !p.xp[r]),
                ) +
                g.actors
                  .filter((b) => member(g, b).xp[r] > p.xp[r] && !member(g, b).until)
                  .map((b) => btn(`teach:${n}:${r}:${id(b)}`, 'ให้' + employeeName(g, b) + ' สอน'))
                  .join(''),
            )
            .join('') +
          info,
      ]
    if (tab === 'talk')
      return [
        'คุยกับ' + name,
        group(btn('ask:' + n, 'ถามปัญหา'), btn('chat:' + n, 'ทักทาย')) +
          (p.known ? '<p>' + needs[p.trait] + ' · ' + cause(a, p) + '</p>' : '') +
          p.history
            .map(
              (h, i) =>
                `<p>วันที่ ${Math.floor(h.at / 1440) + 1} · ${time(h.at)}<br>${escape(h.text)}</p>` +
                (h.discussed
                  ? ''
                  : group(btn('praise:' + n + ':' + i, 'ชม'), btn('warn:' + n + ':' + i, 'ตักเตือน'))),
            )
            .join('') +
          info,
      ]
    if (tab === 'deal')
      return [
        'เจรจา · ' + name,
        `<p>${cause(a, p)} · ต้องการ ฿${expected(a, p)}/วัน</p>` +
          stat('ค่าแรงต่อวัน', '฿' + p.wage) +
          group(...pay.steps.map((z) => btn('pay:' + n + ':' + z, (z > 0 ? '+' : '') + z))) +
          [
            'ขึ้นตามที่ขอ',
            'โบนัส ฿' + pay.bonus,
            'หยุดเพิ่ม 1 วัน/สัปดาห์',
            'ลดเวลาช่วยครึ่งหนึ่ง',
            'เลื่อนเป็นหัวหน้า +฿' + pay.promotion + '/วัน',
          ]
            .map((l, i) => btn('propose:' + n + ':' + i, l))
            .join('') +
          info,
      ]
  }
  return [
    'จัดการทีม',
    branchPicker(g) +
      stat('ค่าแรงวันนี้ รวม OT', '฿' + wagesDue(g)) +
      group(hiringClosed ? '' : btn('hire', 'จ้างเพิ่ม', 'primary'), btn('policy', 'นโยบายกะ')) +
      (hiringClosed ? '' : resume) +
      g.actors
        .map((a) => {
          const p = member(g, a)
          return row(
            'person:' + id(a),
            employeeName(g, a) + (p.until ? ' · ชั่วคราว' : '') + (p.leaving ? ' · ขอลาออก' : ''),
            a.role
              ? M.roles[a.role] + ' · ' + status(g, a) + ' · ' + period(shift(p, dutyDay(g, p)))
              : 'ทักษะส่วนตัวและบริหาร',
          )
        })
        .join('') +
      '<h3>ช่วงขาดคนตามตารางวันนี้</h3>' +
      roles
        .filter((r) => unlocked(g, r))
        .map((r) =>
          row(
            'gaps:' + r,
            M.roles[r],
            gaps(g, r, d)
              .map(([l, h]) => time(l) + '–' + time(h))
              .join(' · ') || 'ครบเวร',
          ),
        )
        .join(''),
  ]
}

function negotiate(g: Game, a: Actor, opt: number) {
  const p = member(g, a)
  const rest = p.weekly.map((s) => s[1] > 0).lastIndexOf(true)
  const heavy = cause(a, p) === 'ภาระงานหนัก'
  const accepts =
    opt === 0 ||
    (opt === 1 && p.trust >= morale.bonusTrust && !heavy) ||
    (opt === 2 && rest >= 0 && p.trait !== 2) ||
    (opt === 3 && p.limit > 0 && (heavy || p.trait === 0)) ||
    (opt === 4 && !p.head && p.trait === 1)
  if (!accepts || p.trust < morale.minTrust) return 'ยังไม่ตกลง ลองรับฟังปัญหาก่อน'
  if (opt === 0) p.wage = Math.max(p.wage + pay.raise, expected(a, p))
  if (opt === 1) {
    if (g.money < pay.bonus) return 'เงินไม่พอ'
    M.money(g, 'โบนัส ' + label(p), -pay.bonus)
  }
  if (opt === 2) p.weekly[rest] = [...presets[3]]
  if (opt === 3) {
    p.limit = Math.floor(p.limit / 2)
    p.overload = false
  }
  if (opt === 4) {
    p.head = true
    p.wage += pay.promotion
  }
  p.happy = clip(Math.max(morale.recoveryFloor, p.happy + morale.agreementGain))
  p.leaving = false
  p.unhappy = 0
  log(
    g,
    p,
    'ตกลง' + ['ปรับค่าแรง', 'รับโบนัส', 'เพิ่มวันหยุด', 'ลดภาระงาน', 'เลื่อนตำแหน่ง'][opt] + ' · พอใจเพิ่ม',
    true,
  )
  M.note(g, label(p) + ' ตกลงแล้ว')
}
export function teamAction(g: Game, act: string): { page: string; error?: string } {
  const [, op = '', s = '', x = '', y = '', z = '', value = ''] = act.split(':')
  const n = +s,
    r = +x,
    v = +y,
    a = find(g, n)
  let page = act === 'team:' ? 'team' : act
  const fail = (error: string) => ({ page, error })
  if (op === 'site') return { page: 'team:hire', error: switchView(g, n) || undefined }
  if (op === 'proposed' && !enabled(g) && a?.role && R.shiftNames[r]) {
    const t = team(g)
    const draft = (t.proposedShifts ??= {})
    draft[id(a)] = r
    const next = ['agency', 'temps'].includes(y) && unlocked(g, +z) ? ':' + y + ':' + +z : ''
    return { page: 'team:contracts' + next }
  }
  if (op === 'cancelContracts') {
    if (g.team) delete g.team.proposedShifts
    return { page: 'team' }
  }
  if (op === 'activate') {
    const t = activate(g)
    if (['agency', 'temps'].includes(s) && unlocked(g, r)) return { page: 'team:' + s + ':' + r }
    return { page: t.vacancy && R.selected(t.vacancy)?.result === 'agreed' ? 'team:negotiate' : 'team' }
  }
  const vacancy = g.team?.vacancy
  const closed = g.office || (g.business && g.business.mode !== 'open')
  if (closed && ['hire', 'offer', 'resumes', 'sign', 'temp', 'agencyNow', 'hireNow'].includes(op))
    return fail('รับสมัครได้เมื่อเปิดสาขา')
  if (op === 'resumes' || op === 'reopen') {
    const role = op === 'reopen' ? vacancy?.role : n
    const slot = op === 'reopen' ? vacancy?.shift : r
    if (!role || !unlocked(g, role) || slot === undefined || !R.shiftNames[slot])
      return fail('เลือกตำแหน่งและกะที่เปิดรับสมัคร')
    const t = team(g)
    if (!vacancy || vacancy.role !== role || vacancy.shift !== slot || op === 'reopen') {
      t.hiringRound = (t.hiringRound ?? 0) + 1
      t.vacancy = R.recruit(teamSeed(g) ^ Math.imul(t.hiringRound, 65537), role, slot)
    }
    return { page: 'team:' + R.resumes(t.vacancy!) }
  }
  if (op === 'sign') {
    const candidate = vacancy && R.selected(vacancy)
    if (!vacancy || !candidate || !R.agreed(candidate)) return fail('สัมภาษณ์และตกลงเงื่อนไขก่อนจ้าง')
    if (legacyContracts(g)) return { page: 'team:contracts' }
    const b = hire(g, vacancy.role, M.day(g), 0, 0, candidate.offer.wage, undefined, candidate)
    if (!b) return fail('ตรวจจำนวนพนักงานและตำแหน่งว่าง')
    delete g.team!.vacancy
    return { page: 'team:details:' + id(b) }
  }
  if (vacancy) {
    const dest = R.recruitmentAction(vacancy, op, n)
    if (dest) return { page: 'team:' + dest }
  }
  if (op === 'agencyNow' || op === 'temp' || op === 'hireNow') {
    if (legacyContracts(g)) return { page: 'team:contracts' }
    const quote = agencyOffer(g, n)
    const b =
      op === 'agencyNow'
        ? hire(g, n, M.day(g), quote.start, quote.span, 0, quote)
        : op === 'temp'
          ? hire(g, n, r, v, +z, 0)
          : hire(g, n, M.day(g), Math.floor(g.time % 1440), 0, r)
    if (!b) return fail('จ้างไม่ได้ ตรวจเงิน เวลา และตำแหน่ง')
    return { page: 'team:details:' + id(b) }
  }
  // Browsing services and old contracts must not change payroll.
  if (!enabled(g)) return { page }
  const t = g.team!
  if (['set', 'order', 'wake', 'post', 'sofa', 'tv'].includes(op)) {
    page = 'team:policy'
    if (op === 'order') t.crossFirst = !t.crossFirst
    if (op === 'wake') t.wake = !t.wake
    if (op === 'post' && roles.includes(n)) t.post[n] = !t.post[n]
    if (op === 'set' && Object.hasOwn(settings, s)) {
      const k = s as keyof typeof controls,
        choices = controls[k]
      const next = choices[(choices.indexOf(t[k]) + 1) % choices.length]
      if (k === 'budget' && next < t.used + reserved(t) - t.extra) return fail('งบต่ำกว่ายอดใช้และกันไว้')
      t[k] = next
    }
    if ((op === 'sofa' || op === 'tv') && !t[op]) {
      const cost = op === 'sofa' ? pay.sofa : pay.tv
      if (!M.hasFacility(g, 'break') || g.money < cost) return fail('ตรวจห้องพักผ่อนและเงินคงเหลือ')
      t[op] = true
      M.money(g, op === 'sofa' ? 'โซฟาพนักงาน' : 'ทีวีพนักงาน', -cost)
    }
  } else if (a?.role) {
    const p = member(g, a)
    if (op === 'clean' || op === 'serve') {
      page = 'team:work:' + n
      const guest = g.guests.find((b) => b.id === v)
      if (!M.getRoom(g, r) || !canHelp(g, a, op === 'clean' ? 1 : 2)) return fail('ยังรับงานไม่ได้')
      const problem =
        op === 'clean' ? M.clean(g, r, -1, false, n) : guest ? M.serve(g, guest, r, false, n) : 'ไม่พบแขก'
      if (problem) return fail(problem)
      page = 'team:person:' + n
    }
    if (op === 'ask' || op === 'chat' || op === 'praise' || op === 'warn') {
      page = 'team:talk:' + n
      const h = p.history[r]
      p.known++
      if (op === 'ask' || op === 'chat') {
        if (p.listened !== M.day(g)) {
          p.trustReason = 1
          p.trust = clip(p.trust + morale.listen)
          p.listened = M.day(g)
        }
        M.note(g, op === 'ask' ? cause(a, p) : 'ขอบคุณที่แวะมาคุย')
      } else if (h && !h.discussed) {
        h.discussed = true
        const change =
          op === 'praise'
            ? h.positive
              ? morale.fairPraise
              : morale.otherPraise
            : h.positive || p.trait !== 1
              ? morale.unfairWarning
              : morale.fairWarning
        h.text += ' · ' + (op === 'praise' ? 'ชม' : 'ตักเตือน') + ' ไว้ใจ ' + (change > 0 ? '+' : '') + change
        p.trustReason = op === 'praise' ? 2 : change < 0 ? 3 : 4
        p.trust = clip(p.trust + change)
        M.note(g, 'ความไว้วางใจ ' + (change > 0 ? '+' : '') + change)
      }
    }
    if (op === 'applyShift') {
      if (p.until || p.departing || !x || !R.shiftNames[r] || !p.weekly.some((s) => s[1]))
        return fail('ไม่สามารถเปลี่ยนกะประจำได้')
      // Keep today's shift and pay unchanged. Only future workdays use the new template.
      const activeDate = dutyDay(g, p)
      for (let today = M.day(g); today <= activeDate; today++) {
        const current = p.weekly[wd(today)]
        if (current[1] && current.some((item, i) => item !== presets[r][i])) p.dates[today] ??= [...current]
      }
      p.weekly = p.weekly.map((s) => (s[1] ? [...presets[r]] : s))
      return { page: 'team:week:' + n }
    }
    if (p.until) return { page }
    if (op === 'change' && Number.isInteger(r) && r >= 0 && r < 7 && (!v || nextDays(g).includes(v))) {
      page = `team:edit:${n}:${r}:${v}`
      const b: Shift = [...(v ? shift(p, v) : p.weekly[r])]
      if (+z === 7 && v) delete p.dates[v]
      else {
        if (presets[+z]) Object.assign(b, presets[+z])
        if (+z === 4 && shifts.adjustments.includes(+value)) {
          b[0] += +value
          b[1] -= +value
        }
        if (+z === 5 && shifts.adjustments.includes(+value)) b[1] += +value
        if (+z === 6)
          b[2] = b[2] + shifts.breakStep > b[1] - breakMinutes ? -1 : b[2] < 0 ? 0 : b[2] + shifts.breakStep
        if (
          b[0] < earliestStart ||
          b[1] > 1440 ||
          b[0] + b[1] > 1440 ||
          ((b[0] + b[1] <= 0 || b[1] < shifts.minShift) && +z !== 3)
        )
          return fail('เริ่มได้ตั้งแต่ ' + time(earliestStart) + ' น. ถึง ' + time(0) + ' น. วันถัดไป')
        if (b[2] + breakMinutes > b[1]) b[2] = -1
        if (v) p.dates[v] = b
        else p.weekly[r] = b
      }
    }
    if (op === 'spec' && !p.spec && p.xp.some((x) => x >= specializationXP) && [1, 2].includes(r)) {
      p.spec = r
      page = 'team:details:' + n
    }
    if (op === 'priority' || op === 'limit' || op === 'allow' || op === 'teach' || op === 'learn') {
      page = 'team:train:' + n
      if (op === 'limit')
        p.limit =
          p.limit >= shifts.maxHelpMinutes ? 0 : Math.min(shifts.maxHelpMinutes, p.limit + shifts.helpStep)
      if (op === 'priority') p.priority = (p.priority + 1) % 3
      if (!roles.includes(r)) return { page }
      if (op === 'allow' && p.xp[r]) {
        if (!p.help[r] && !staffAssigned(g, r)) {
          if (r === 1) g.autoClean = true
          if (r === 2) g.autoDesk = true
        }
        p.help[r] = !p.help[r]
      }
      if (op === 'learn') {
        if (g.money < pay.course) return fail('เงินไม่พอ')
        M.money(g, 'อบรม' + skills[r], -pay.course)
        p.xp[r] += growth.trainingXP
      }
      const b = find(g, v)
      if (op === 'teach' && b && member(g, b).xp[r] > p.xp[r] && (b.role || M.availableOwner(g)))
        p.xp[r] += growth.teachingXP
    }
    if (op === 'pay' || op === 'propose') {
      page = 'team:deal:' + n
      if (op === 'pay' && pay.steps.includes(r))
        p.wage = Math.max(pay.minimum, Math.min(pay.maximum, p.wage + r))
      if (op === 'propose') return { page, error: negotiate(g, a, r) }
    }
  }
  return { page }
}

export function dismissAll(g: Game) {
  if (!g.team) return
  const owner = member(g, g.actors[0])
  owner.covering = -1
  g.team.members = { 0: owner }
  delete g.team.proposedShifts
}
export function satisfaction(g: Game) {
  const staff = g.actors.filter((a) => a.role && !g.team?.members[id(a)]?.until)
  return staff.length && enabled(g) ? staff.reduce((s, a) => s + member(g, a).happy, 0) / staff.length : 0
}
export const resting = (g: Game, a: Actor) => (g.team?.members[id(a)]?.restUntil ?? 0) > g.time

function validShift(s: Shift) {
  return (
    Array.isArray(s) &&
    s.length === 3 &&
    s.every(Number.isInteger) &&
    s[0] >= earliestStart &&
    s[1] >= 0 &&
    s[1] <= 1440 &&
    (s[0] >= 0 || s[0] + s[1] > 0) &&
    s[0] + s[1] <= 1440 &&
    (s[2] === -1 || (s[2] >= 0 && s[2] < s[1]))
  )
}
const flags = (x: boolean[]) => Array.isArray(x) && x.length === 5 && x.every((v) => typeof v === 'boolean')
const num = (x: number) => Number.isFinite(x) && x >= 0 && x < 1e10
export function validTeam(g: Game) {
  if (!Array.isArray(g.actors) || !g.actors.every((a) => a && typeof a === 'object')) return false
  for (const a of g.actors) {
    if (a.resumeClean === undefined) continue
    if (
      !Number.isSafeInteger(a.resumeClean) ||
      !Array.isArray(a.held) ||
      !a.held.some((j) => j?.id === a.resumeClean && j.kind === 'clean')
    )
      return false
  }
  const t = g.team
  if (t === undefined) return true
  if (
    !t ||
    !t.members ||
    typeof t.members !== 'object' ||
    Array.isArray(t.members) ||
    (t.vacancy !== undefined && !R.validVacancy(t.vacancy)) ||
    (t.hiringRound !== undefined && !(Number.isSafeInteger(t.hiringRound) && t.hiringRound >= 0)) ||
    (t.proposedShifts !== undefined &&
      (t.active ||
        !t.proposedShifts ||
        typeof t.proposedShifts !== 'object' ||
        Array.isArray(t.proposedShifts) ||
        !Object.entries(t.proposedShifts).every(
          ([key, index]) => !!find(g, +key)?.role && Number.isInteger(index) && !!R.shiftNames[index],
        ))) ||
    !flags(t.post) ||
    ![t.used, t.extra].every(num) ||
    ![t.active, t.crossFirst, t.wake, t.sofa, t.tv].every((b) => typeof b === 'boolean') ||
    ![t.maxOT, t.budget, t.delay, t.energy, t.stress].every((v) => num(v) && Number.isInteger(v)) ||
    t.energy > 100 ||
    t.stress > 100 ||
    ![0, 1, 2].includes(t.replace)
  )
    return false
  if (
    new Set(g.actors.map(id)).size !== g.actors.length ||
    g.actors.some((a) => a.id !== undefined && a.id !== a.role && (a.id < 10 || a.id > g.seq + 100))
  )
    return false
  return Object.entries(t.members).every(([key, p]) => {
    const a = find(g, +key)
    return (
      !!a &&
      key === String(id(a)) &&
      !!p &&
      !!names[p.name] &&
      (p.person === undefined || validPerson(p.person)) &&
      (p.workdayPay === undefined || typeof p.workdayPay === 'boolean') &&
      !!traits[p.trait] &&
      (p.departing === undefined || (a.role > 0 && typeof p.departing === 'boolean')) &&
      (p.waiting === undefined ||
        (Array.isArray(p.waiting) && p.waiting.every((v) => num(v) && Number.isInteger(v)))) &&
      (p.trustReason === undefined || [0, 1, 2, 3, 4].includes(p.trustReason)) &&
      (a.role !== 0 || (!p.wage && !p.until && !p.leaving)) &&
      [p.trait, p.name, p.priority, p.spec].every(Number.isInteger) &&
      [0, 1, 2].includes(p.priority) &&
      !!specialties[p.spec] &&
      typeof p.leaving === 'boolean' &&
      typeof p.head === 'boolean' &&
      typeof p.overload === 'boolean' &&
      [
        p.known,
        p.wage,
        p.until,
        p.limit,
        p.helped,
        p.overtime,
        p.otJob,
        p.reserve,
        p.exceeded,
        p.blocked,
        p.restUntil,
        p.rested,
        p.delayed + 1,
        p.cover + 1,
        p.covering + 1,
        p.unhappy,
        p.listened,
      ].every(num) &&
      [p.stress, p.trust, p.happy].every((v) => num(v) && v <= 100) &&
      Number.isInteger(p.wage) &&
      Array.isArray(p.xp) &&
      p.xp.length === 5 &&
      p.xp.every((v) => num(v) && Number.isInteger(v)) &&
      flags(p.help) &&
      Array.isArray(p.weekly) &&
      p.weekly.length === 7 &&
      p.weekly.every(validShift) &&
      !!p.dates &&
      typeof p.dates === 'object' &&
      !Array.isArray(p.dates) &&
      Object.entries(p.dates).every(([k, s]) => Number.isInteger(+k) && +k > 0 && validShift(s)) &&
      Array.isArray(p.history) &&
      p.history.length <= formatLimits.history &&
      p.history.every(
        (h) =>
          !!h &&
          num(h.at) &&
          typeof h.text === 'string' &&
          h.text.length <= 300 &&
          typeof h.positive === 'boolean' &&
          typeof h.discussed === 'boolean',
      )
    )
  })
}
