import { benefits, longStayNights, premiumBudget, type Mix } from './amenities'
import * as C from './calendar'
import * as B from './business'
import { ensureNames, guestName, type Person } from './identity'
import { rules, formatLimits } from './data'
import * as X from './world'
import * as T from './team'
export { availableOwner, hasFacility, raise, budgetLeft, ownerSite } from './world'
import { catalog, guests as visitorData, personalities, positions, economy as E, faces } from './data'
const { clock: timeRules, start: opening, service, owner: ownerRules, history: historyLimits } = rules
const { arrivals: arrivalSettings, outing, routine: routineSettings } = visitorData
export const dayOffset = timeRules.dayStartHour * 60
export const durationText = (minutes: number) =>
  minutes % 60 === 0 ? minutes / 60 + ' ชั่วโมง' : minutes + ' นาที'
import * as Terrace from './terrace'
import * as Street from './street'
import * as Grounds from './grounds'
import * as Plot from './plot'
import * as Lift from './lift'
import grid from '../data/building.json'
export const numbers = catalog.starterRooms.map((r) => r.no)
export const chores = catalog.chores
export const roles = positions.map((p) => p.name)
export const names = faces.map((f) => f.name)
export const types = personalities.map((p) => p.name)
export const upgrades = catalog.starterRooms.map((r) => r.upgrade)
export const costs = [E.computer, E.renovation, positions[1].legacyHire!, positions[2].legacyHire!]
export const wages = positions.map((p) => p.legacyWage ?? p.daily)
export const price = (n: number) => n.toLocaleString('en-US')
export const two = (n: number) => String(n).padStart(2, '0')
export type Point = [number, number]
export const desks: Record<number, Point> = {
  0: [196, 461],
  201: [132, 333],
  301: [85, 205],
  302: [219, 205],
}
export const landings: Point[] = [
  [334, 461],
  [265, 333],
  [334, 205],
]
export const maxFloor = rules.limits.maxFloors
// Keep geometry available to previously built floors after lowering the construction cap.
for (let f = 4; f <= formatLimits.floors; f++) {
  const y = 461 - (f - 1) * 128
  landings.push([f % 2 ? 334 : 265, y])
  desks[f * 100 + 1] = [82, y]
  desks[f * 100 + 2] = [201, y]
}
for (let f = 2; f <= formatLimits.floors; f++)
  for (let slot = 1; slot <= 5; slot++) desks[f * 100 + slot] ??= [Plot.left(slot) + 22, Plot.baseline(f)]
export type Guest = {
  names?: Person[]
  relation?: 'solo' | 'couple' | 'family' | 'friends'
  nightly?: number[]
  checkout?: number
  returning?: boolean
  declinedMove?: number[]
  id: number
  face: number
  kind: number
  budget: number
  comfort: number
  nights: number
  people: number
  due: number
  online: boolean
  room: number
  rate: number
  expires: number
  tried: number[]
  booked: boolean
  eta?: number
  requestedAt?: number
  bookedAt?: number
  arrivedAt?: number
  originalDue?: number
  checkedInAt?: number
  entryX?: number
  elevator?: number
  entryGap?: number
  lounge?: { since: number; readyAt?: number }
}
export type Job = {
  privateRest?: boolean
  id: number
  kind: 'clean' | 'serve' | 'rest'
  room: number
  guest: number
  todo: number[]
  // Snapshot supply usage so loading an old job cannot reserve a different quantity.
  linenUnits?: number
  kitUnits?: number
  done: number
  total: number
}
export type Actor = {
  id?: number
  planned?: string
  riding?: Lift.Ride
  autoCleaning?: boolean
  resumeClean?: number
  role: number
  xy: Point
  dir: number
  energy: number
  queue: Job[]
  held: Job[]
  current: Job | null
  path: Point[]
}
export type LightMode = 'auto' | 'on' | 'off'
export type Room = {
  layout?: X.Layout
  build?: X.Order
  custom?: boolean
  light: LightMode
  no: number
  rate: number
  upgraded: boolean
  dirt: number[]
  stay: Guest | null
}
type Sale = {
  names?: Person[]
  nightly?: number[]
  relation?: Guest['relation']
  checkedInAt?: number
  bookedAt?: number
  eta?: number
  people?: number
  guest: number
  face: number
  room: number
  day: number
  nights: number
  rate: number
  online: boolean
}
type Entry = { day: number; title: string; amount: number }
type Totals = { opening: number; earn: number; spend: number; guests: number; work: number }
type Report = Totals & { last: number; day: number; week: boolean }
type Turnaway = { face: number; people?: number; since: number; fromX?: number }
export type Crew = {
  origin?: Point
  target?: Point
  elevator?: number
  from: number
  to: number
  // Credit preserves time worked outside the new hours in pre-0.2.5 saves.
  credit?: number
  started: number
}
export type Game = {
  ownerMode?: 0 | 1 | 2
  deck?: Terrace.Deck
  pickups?: Street.Pickup[]
  cabin?: Lift.Ride
  growth?: boolean
  grounds?: import('./grounds').Grounds
  decisionHold?: boolean
  folded?: boolean
  calendar?: C.Calendar
  business?: B.Business
  office?: boolean
  team?: T.Team
  site?: X.Site
  company?: X.Company
  absent?: boolean
  branch?: number
  pending?: X.Alert[]
  extras?: Crew[]
  renovations: number[]
  crew: Crew | null
  name: string
  uid: string
  time: number
  seed: number
  seq: number
  money: number
  linen: number
  dirty: number
  kits: number
  rooms: Room[]
  actors: Actor[]
  guests: Guest[]
  turnaways: Turnaway[]
  reservations: Guest[]
  bookingUpdates: { names?: Person[]; at: number; face: number; due: number; next: number }[]
  log: Entry[]
  history: Sale[]
  computer: boolean
  autoBook: boolean
  autoClean: boolean
  autoHelp: boolean
  autoDesk: boolean
  paused: boolean
  issue: null | { type: 'offer' | 'other' | 'wage'; id: number; amount: number }
  report: Report | null
  week: Report | null
  daily: Totals
  all: Totals
  speed: number
  nextWalk: number
  nextNet: number
  note: string
  noteId: number
}
const totals = (opening: number): Totals => ({ opening, earn: 0, spend: 0, guests: 0, work: 0 })
export const day = (g: Game) => Math.floor(g.time / 1440) + 1
export const clock = (g: Game) => {
  const m = Math.floor(g.time + dayOffset) % 1440
  return two(Math.floor(m / 60)) + ':' + two(m % 60)
}
// A hotel day starts at the configured hour. Derive poses from saved game time so loading,
// pausing and fast-forwarding cannot reset the guest's bedtime.
export const isNight = (g: Game) => g.time % 1440 >= timeRules.nightMinute
export const roomLights = ['auto', 'on', 'off'] as const
// Distances and poses are based on simulation time, so a save on the stairs
// needs no animation timers and a trip never changes a booking or the RNG.
const door: Point = [67, 461]
const outside: Point = [-18, 479]
const walkSpeed = rules.movement.guest
// Guests with suitcases climb a little slower than staff returning to an interrupted job.
const suitcaseSpeed = rules.movement.guestWithBag
const clerkDesk: Point = [230, 461]
export const partyGap = (size: number) => Math.min(26, 58 / Math.max(1, size - 1))
export const partySize = (g: { people?: number }) => g.people || 1
export const partyLabel = (v: { people: number; relation?: Guest['relation'] }) =>
  v.relation === 'friends'
    ? 'กลุ่มเพื่อน ' + v.people + ' คน'
    : v.people === 1
      ? 'มาคนเดียว'
      : v.people === 2
        ? 'มาคู่ 2 คน'
        : `ครอบครัว ${v.people} คน`
function drawPartySize(g: Game, mix: Mix) {
  // Keep the seeded order (couples, families, singles). A newly enabled
  // group size inherits the last weight unless explicitly configured.
  const weights = g.growth ? grid.partyWeights : visitorData.partyWeights
  const options = Array.from(
    { length: g.growth ? Math.max(1, ...g.rooms.map(X.capacity)) : rules.limits.maxGuestsPerRoom },
    (_, i) =>
      (weights[i] ?? weights.at(-1)!) * (100 + (i === 0 ? mix.solo : i === 1 ? mix.couple : mix.family)),
  )
  const single = options.shift()!
  options.push(single)
  return ((weightedIndex(g, options) + 1) % options.length) + 1
}
function weightedIndex(g: Game, weights: number[]) {
  let roll = rand(
    g,
    weights.reduce((total, n) => total + n, 0),
  )
  for (let i = 0; i < weights.length; i++) {
    if (roll < weights[i]) return i
    roll -= weights[i]
  }
  return 0
}
export const windowX = (no: number) =>
  no === 201 ? 190 : no === 301 ? 130 : no === 302 ? 267 : no % 100 === 2 ? 239 : 122
const plans = visitorData.destinations
export function measurePath(points: Point[], elevator = 0) {
  const distances = [0]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    const riding = elevator && a[0] === Lift.shaft && b[0] === Lift.shaft
    distances.push(distances[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1]) / (riding ? elevator : 1))
  }
  return { points, distances, length: distances.at(-1)! }
}
export function walkAt(path: ReturnType<typeof measurePath>, distance: number, step: number) {
  const { points, distances, length } = path
  const d = Math.max(0, Math.min(length, distance))
  const i = Math.max(
    1,
    distances.findIndex((edge) => edge >= d),
  )
  const a = points[i - 1],
    b = points[i]
  const u = (d - distances[i - 1]) / (distances[i] - distances[i - 1] || 1)
  const point: Point = [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]
  return {
    point,
    hidden: a[1] <= 461 && b[1] <= 461 && a[1] !== b[1] && u > 0 && u < 1,
    dir: (Math.sign(b[0] - a[0]) || -1) * step,
  }
}
const doorstep: Point = [door[0], outside[1]]
const routes = new Map<string, ReturnType<typeof measurePath>>()
function roomRoute(r: Room, lift = 0) {
  const no = r.no
  const room: Point = r.layout?.span ? [Plot.bounds(r).center, desks[no][1]] : [windowX(no), desks[no][1]]
  const key = [no, room[0], lift, !!r.layout?.span].join('-')
  if (!routes.has(key))
    routes.set(
      key,
      measurePath([room, ...Lift.via(room, door, lift, !!r.layout?.span), doorstep, outside], lift),
    )
  return routes.get(key)!
}
// A new arrival turns inside the door. Someone already at the desk only walks out.
const exitPath = measurePath([[161, 461], door, doorstep, outside])
const turnAt = exitPath.points[0][0] - 84
export function turnawayPosition(g: Game, v: Turnaway) {
  const traveled = (g.time - v.since) * suitcaseSpeed
  const incoming = v.fromX === undefined && traveled < exitPath.length - turnAt
  const d =
    v.fromX === undefined
      ? turnAt + Math.abs(exitPath.length - turnAt - traveled)
      : exitPath.points[0][0] - v.fromX + traveled
  if (!incoming && d >= exitPath.length) return null
  return walkAt(exitPath, d, incoming ? -1 : 1)
}
// The short lobby sofa uses a tighter spacing than the staircase.
export const seatSpacing = (count: number) => Math.min(0.63 * 32, 76 / Math.max(1, count))
export const seatedCount = (seats: Guest[]) => seats.reduce((count, v) => count + partySize(v), 0)
export function lobbyX(g: Game, guest: Guest) {
  const seats = loungeGuests(g)
  const i = seats.indexOf(guest)
  if (i < 0) return seats.length ? 161 : 144
  const count = seatedCount(seats)
  const leadSeat = seatedCount(seats.slice(0, i + 1)) - 1
  return 120 + (leadSeat - (count - 1) / 2) * seatSpacing(count)
}
function roomArrivalTime(room: Room, v: Guest) {
  const checkIn = v.checkedInAt ?? (v.due - 1) * 1440
  if (v.entryX === undefined) return checkIn
  const { distances } = roomRoute(room, v.elevator)
  const distance = distances.at(-3)! - (v.entryX - door[0])
  return checkIn + (distance + (partySize(v) - 1) * partyGap(partySize(v))) / suitcaseSpeed
}
// Stable per booking and hotel day. Looking at a room or reloading never rerolls the group.
const parties = Array.from({ length: formatLimits.guests + 1 }, (_, size) =>
  Array.from({ length: size }, (_, i) => i),
)
function outingMembers(g: Game, v: Guest) {
  const size = partySize(v)
  if (size === 1) return parties[1]
  const options = size === 2 ? outing.couplePlans : outing.familyPlans
  const seed = v.id + v.face * 3 + day(g) - 2
  const plan = options[seed % options.length]
  if (size <= 3) return plan
  // The first two members are adults. Children always have an adult with them.
  if (plan.length === 3) return parties[size]
  if (!plan.includes(2)) return plan
  const count = 1 + (Math.floor(seed / options.length) % (size - 2))
  return [
    ...plan.filter((i) => i < 2),
    ...Array.from({ length: count }, (_, i) => 2 + ((seed + i) % (size - 2))),
  ]
}
export function trip(g: Game, r: Room, member?: number) {
  const v = r.stay
  if (!v) return null
  const clockStart = (day(g) - 1) * 1440
  const variant = (v.face + day(g) - 1) % plans.length
  const path = roomRoute(r)
  const { length } = path
  const span = (partySize(v) - 1) * partyGap(partySize(v))
  const duration = (length + span) / walkSpeed
  const checkIn = v.checkedInAt ?? (v.due - 1) * 1440
  const roomArrival = roomArrivalTime(r, v)
  const entering = g.time < roomArrival && v.entryX !== undefined
  const leave = Math.max(
    clockStart + outing.firstDeparture + variant * outing.departureStep,
    checkIn + outing.afterCheckIn,
    roomArrival,
  )
  if (
    !entering &&
    (day(g) >= v.due + v.nights ||
      leave > clockStart + outing.lastDeparture ||
      leave + 2 * duration > clockStart + outing.latestReturn)
  )
    return null
  const arrive = entering
    ? roomArrival
    : Math.min(
        clockStart + outing.latestReturn,
        leave + duration * 2 + outing.visitMinutes + variant * outing.visitStep,
      )
  const destination = entering ? 'เดินขึ้นห้อง' : plans[variant]
  const stage = entering
    ? 'checkin'
    : g.time < leave
      ? 'planned'
      : g.time >= arrive
        ? 'home'
        : g.time < leave + duration
          ? 'outbound'
          : g.time >= arrive - duration
            ? 'returning'
            : 'away'
  const traveling = entering || stage === 'outbound' || stage === 'returning'
  const away = traveling || stage === 'away'
  const time = (Math.ceil(arrive) + dayOffset) % 1440
  const label = two(Math.floor(time / 60)) + ':' + two(time % 60)
  const members = entering ? parties[partySize(v)] : outingMembers(g, v)
  if (member !== undefined && !members.includes(member)) return null
  const result = { stage, destination, arrive, leave, label, away, traveling, members }
  if (!traveling) return { ...result, point: null, dir: 1 }
  const step = stage === 'outbound' ? 1 : -1
  const speed = entering ? suitcaseSpeed : walkSpeed
  // Each family member follows the same path, including both stair landings.
  const spacing =
    entering && v.entryGap !== undefined
      ? v.entryGap +
        (partyGap(partySize(v)) - v.entryGap) * Math.min(1, (g.time - checkIn) / routineSettings.walkMinutes)
      : partyGap(partySize(v))
  const distance =
    (step === 1 ? g.time - leave : arrive - g.time) * speed - span + (member ?? members[0]) * spacing
  if (distance < 0) {
    const point: Point = [path.points[0][0] + distance, path.points[0][1]]
    return { ...result, point, dir: step }
  }
  const actual = entering && v.elevator ? roomRoute(r, v.elevator) : path
  const pose = walkAt(actual, distance, step)
  if (entering && v.elevator && g.cabin && pose.point[0] === Lift.shaft && g.time <= g.cabin.end)
    pose.point[1] = Lift.height(g.cabin, g.time)
  return { ...result, ...pose, point: g.growth && pose.hidden ? null : pose.point }
}
export function guestLocation(g: Game, r: Room) {
  if (g.deck?.visit?.room === r.no) return Terrace.status(g.deck.visit)
  const journey = trip(g, r)
  if (!journey?.away) return ''
  if (journey.stage === 'checkin') return 'กำลังเดินขึ้นห้อง'
  const inside = partySize(r.stay!) - journey.members.length
  if (inside > 0) return `ในห้อง ${inside} คน · ข้างนอก ${journey.members.length} คน`
  return journey.stage === 'outbound'
    ? 'กำลังออกไปเที่ยว'
    : journey.stage === 'returning'
      ? 'กำลังกลับห้อง'
      : 'ออกไปเที่ยว'
}
export const staffExit: Point = [360, 461]
const atPoint = (xy: Point, goal: Point) => xy[0] === goal[0] && xy[1] === goal[1]
const idle = (a: Actor) => !a.current && !a.queue.length && !a.held.length
export const ownerMode = (g: Game) => g.ownerMode ?? (g.growth ? 2 : 0)
export function autoOwnerAvailable(g: Game, role: number) {
  const owner = g.actors[0]
  if (!ownerMode(g) || !X.ready(g, owner, role) || (role !== 2 && T.coveringDesk(g, owner))) return false
  if (idle(owner)) return true
  if (role === 2 && T.coveringDesk(g, owner) && !owner.current && !owner.queue.length) return true
  return (
    role === 2 &&
    !!owner.autoCleaning &&
    owner.current?.kind === 'clean' &&
    !owner.held.length &&
    !owner.queue.length
  )
}
export const behindBuilding = (a: Actor) =>
  a.role !== 2 && idle(a) && !a.path.length && atPoint(a.xy, staffExit)
export const restingAtDesk = (a: Actor) =>
  a.role === 0 && idle(a) && !a.path.length && atPoint(a.xy, desks[0])

export const activityNames = {
  window: 'ชมวิว',
  walk: 'เดินเล่น',
  read: 'อ่านหนังสือ',
  phone: 'เล่นมือถือ',
  tea: 'จิบชา',
  photo: 'ถ่ายรูป',
  stretch: 'ยืดเส้น',
  play: 'เล่นบอล',
  sleep: 'นอนหลับ',
}
type Routine = { member: number; activity: keyof typeof activityNames; x: number; dir: number }
const pastimes = routineSettings.adults as Routine['activity'][]
const games = routineSettings.children as Routine['activity'][]
// Each member has a different pace and sequence. Reserve a walking area for
// each person, starting and ending at their position along the window.
function routine(v: Guest, no: number, i: number, dayNo: number, elapsed: number, left: number): Routine {
  const size = partySize(v),
    place = size - 1 - i
  const seed = (v.id - 1) * 7 + v.face * 11 + v.kind * 3 + i * 17 + (dayNo - 1) * 13
  const pace =
    routineSettings.activityMinutes + (seed % routineSettings.paceLevels) * routineSettings.paceStep
  const width =
    (windowX(no) -
      (no === 302 ? 182 : no >= 400 && no % 100 === 2 ? 156 : 45) -
      (size - 1) * partyGap(size)) /
    size
  const doorX = windowX(no) - place * partyGap(size)
  const plan = i >= 2 ? games : pastimes
  const at = (t: number): Routine => {
    if (t < routineSettings.windowMinutes) return { member: i, activity: 'window', x: doorX, dir: -1 }
    const slot = Math.floor((t - routineSettings.windowMinutes) / pace)
    const phase = (t - routineSettings.windowMinutes) % pace
    const target = (k: number) =>
      k < 0 ? doorX : doorX - width * (place + ((seed + k) % 2 === 0 ? 0.92 : 0.08))
    const x = target(slot),
      prev = target(slot - 1)
    const dir = slot % 2 === 0 ? 1 : -1
    if (phase < routineSettings.walkMinutes && Math.abs(x - prev) > 2)
      return {
        member: i,
        activity: 'walk',
        x: prev + ((x - prev) * phase) / routineSettings.walkMinutes,
        dir: Math.sign(x - prev),
      }
    const activity = plan[(seed + slot) % plan.length]
    return { member: i, activity, x, dir: activity === 'read' ? 1 : dir }
  }
  if (left < routineSettings.returnMinutes) {
    const from = at(elapsed + left - routineSettings.returnMinutes).x
    return {
      member: i,
      activity: Math.abs(from - doorX) > 2 ? 'walk' : 'window',
      x: doorX + ((from - doorX) * left) / routineSettings.returnMinutes,
      dir: 1,
    }
  }
  return at(elapsed)
}
// A different minute per room, stable through midnight, reloads and the 06:00 hotel-day change.
export function sleepSchedule(g: Game, no: number, v: Guest) {
  const pattern = (v.id - 1 + v.face * 3) % visitorData.bedtimes.length
  if (!g.growth) return { bed: visitorData.bedtimes[pattern], rise: visitorData.wakeTimes[pattern] }
  const { bedStart, riseStart, window, bedStep, riseStep } = visitorData.sleep
  const room = (Plot.level(no) - 2) * grid.cells + (no % 100) - 1
  return {
    bed: bedStart + ((room * bedStep) % window) + (pattern % 2) * window,
    rise: riseStart + ((room * riseStep) % window) + ((v.id + v.face) % 2) * window,
  }
}
export function roomScene(g: Game, r: Room) {
  const journey = trip(g, r)
  const v = r.stay
  const present = v
    ? parties[partySize(v)].filter(
        (i) => (!journey?.away || !journey.members.includes(i)) && (!g.growth || !Grounds.away(g, r.no, i)),
      )
    : []
  const owner = g.actors[0]
  const resting = owner.current?.kind === 'rest' && owner.current.room === r.no && !owner.path.length
  const minute = g.time % 1440
  let routines: Routine[] = []
  let pose: 'empty' | Routine['activity'] = 'empty'
  let position = 1 // 0 at the bed, 1 at the window
  let direction = -1
  if (resting) pose = 'sleep'
  else if (v && present.length) {
    const arrived = roomArrivalTime(r, v)
    const { bed, rise } = sleepSchedule(g, r.no, v)
    const earlyMorning = minute < rise && v.due < day(g)
    if (minute >= bed - routineSettings.transitionMinutes || earlyMorning) {
      const bedtime = (day(g) - 1) * 1440 + bed - (earlyMorning ? 1440 : 0)
      const remaining = Math.max(bedtime, arrived + routineSettings.transitionMinutes) - g.time
      position = Math.min(1, Math.max(0, remaining / routineSettings.transitionMinutes))
      pose = remaining > 0 ? 'walk' : 'sleep'
    } else if (minute >= rise && minute < rise + routineSettings.transitionMinutes && v.due < day(g)) {
      position = (minute - rise) / routineSettings.transitionMinutes
      direction = 1
      pose = 'walk'
    } else {
      const base = Math.max(
        arrived,
        v.due < day(g) ? (day(g) - 1) * 1440 + rise + routineSettings.transitionMinutes : 0,
        journey?.stage === 'home' ? journey.arrive : journey?.away ? journey.leave : 0,
      )
      const elapsed = Math.max(0, g.time - base)
      const timeLeft =
        journey?.stage === 'planned'
          ? journey.leave - g.time
          : journey?.away
            ? journey.arrive - g.time
            : bed - routineSettings.transitionMinutes - minute
      routines = present.map((i) => routine(v, r.no, i, day(g), elapsed, timeLeft))
      pose = routines[0].activity
    }
  }
  const working = g.actors.some(
    (a) => a.current?.kind === 'clean' && a.current.room === r.no && !a.path.length,
  )
  const autoOn = working || renovation(g, r.no)?.working || (pose !== 'sleep' && pose !== 'empty')
  const lit = pose !== 'sleep' && (r.light === 'auto' ? autoOn : r.light === 'on')
  return { pose, position, direction, lit, resting, present, routines }
}
export const getRoom = (g: Game, n: number) => g.rooms.find((r) => r.no === n)!
export const staff = (g: Game, n: number) =>
  n >= 10
    ? g.actors.find((a) => a.id === n)
    : (g.actors.find((a) => a.role === n && !a.current && T.onDuty(g, a)) ??
      g.actors.find((a) => a.role === n && T.onDuty(g, a)) ??
      g.actors.find((a) => a.role === n))
export const workerId = (a: Actor) => a.id ?? a.role
export const estimate = X.estimate
// Stagger people sharing a desk without changing the destination of their jobs.
export function deskOffset(g: Game, a: Actor) {
  if (a.role !== 2 || a.xy[1] !== 461 || a.path.length || a.xy[0] !== clerkDesk[0]) return 0
  const peers = g.actors.filter(
    (o) => o.role === 2 && o.xy[1] === 461 && o.xy[0] === clerkDesk[0] && !o.path.length && T.onDuty(g, o),
  )
  const i = peers.indexOf(a)
  return i <= 0 ? 0 : [29, -53, 54, -80][(i - 1) % 4]
}
export const isWalking = (a: Actor) => a.path.length > 0
export const isPaused = (g: Game) => !!(g.paused || g.decisionHold || X.blocker(g))
export const jobs = (a: Actor): Job[] => [...(a.current ? [a.current] : []), ...a.held, ...a.queue]
// Both cleaners refer to the same job. Stock, queue counts and progress belong to the room.
export const allJobs = (g: Game) => [...new Set(g.actors.flatMap(jobs))]
export const cleaners = (g: Game, j: Job) => g.actors.filter((a) => j.kind === 'clean' && a.current === j)
export const canJoin = (g: Game, j: Job, role: number) => {
  const a = staff(g, role)
  if (!a || j.kind !== 'clean' || !X.ready(g, a, 1) || !idle(a)) return false
  // Keep a place for everyone returning from an interruption.
  const count = cleaners(g, j).length,
    held = g.actors.filter((worker) => worker.held.includes(j))
  return (
    count + held.length < rules.limits.maxCleanersPerRoom &&
    (count > 0 || held.some((worker) => worker.resumeClean === j.id))
  )
}
export const guestJob = (g: Game, v: Guest) => allJobs(g).find((j) => j.guest === v.id)
export function waitingDecision(g: Game, v: Guest): boolean {
  return (
    g.issue?.id === v.id ||
    !!g.pending?.some(
      (p) => p.key === 'wake:' + v.id || p.key === 'request:' + v.id || p.key === 'discount:' + v.id,
    )
  )
}
export const label = (j: Job) =>
  j.kind === 'serve'
    ? 'ต้อนรับแขก'
    : j.kind === 'rest'
      ? j.privateRest
        ? 'พักห้องเจ้าของ'
        : j.room
          ? 'นอนห้อง ' + j.room
          : 'พักหลังเคาน์เตอร์'
      : (j.todo.length === 1 && j.total <= service.cleaningMinutes[j.todo[0]]
          ? chores[j.todo[0]]
          : 'เก็บห้อง') +
        ' ' +
        j.room
export const percent = (j: Job) => Math.min(100, Math.floor((j.done * 100) / j.total))
export const roomTask = (g: Game, n: number) => allJobs(g).find((j) => j.room === n && j.kind !== 'serve')
export const status = (g: Game, r: Room) =>
  r.build
    ? (renovation(g, r.no)?.label ?? 'รอช่าง')
    : r.layout && !X.rentable(r) && !roomTask(g, r.no)
      ? X.categories[r.layout.type]
      : r.stay
        ? guestLocation(g, r) || 'มีแขก'
        : g.renovations.includes(r.no) && !promised(g, r.no) && !roomTask(g, r.no)
          ? renovation(g, r.no)!.label
          : roomTask(g, r.no)?.kind === 'rest'
            ? 'เจ้าของพัก'
            : r.dirt.some((x) => x > 0)
              ? g.actors.some((a) => a.current?.kind === 'clean' && a.current.room === r.no && !a.path.length)
                ? 'กำลังทำความสะอาด'
                : 'รอเก็บ'
              : waitingForRoom(g, r.no) || allJobs(g).some((j) => j.room === r.no && j.kind === 'serve')
                ? 'รอเช็กอิน'
                : g.site?.repair?.room === r.no
                  ? 'กำลังซ่อม'
                  : promised(g, r.no)
                    ? 'จองแล้ว'
                    : 'ว่าง'
export const note = (g: Game, msg: string) => {
  g.note = msg
  g.noteId++
}
function rand(g: Game, n: number) {
  g.seed = (Math.imul(1664525, g.seed) + 1013904223) >>> 0
  return Math.floor((g.seed * n) / 4294967296)
}
export function createActor(role: number): Actor {
  return {
    role,
    xy: role === 0 ? [...desks[201]] : role === 1 ? [125, 461] : [...clerkDesk],
    dir: role === 2 ? -1 : 1,
    energy: opening.energy,
    current: null,
    queue: [],
    held: [],
    path: [],
  }
}
function guest(g: Game, online = false): Guest {
  const first = g.seq === 0
  const profile = C.season(g)
  const { mix } = benefits(g)
  const budgetAt = (i: number) => visitorData.baseBudget + i * visitorData.budgetStep
  const v: Guest = {
    id: ++g.seq,
    face: first ? visitorData.first.face : rand(g, names.length),
    kind: first
      ? visitorData.first.kind
      : weightedIndex(
          g,
          personalities.map((p) => 100 + (p.id === 2 ? mix.rush : p.id === 3 ? mix.value : 0)),
        ),
    budget: first
      ? visitorData.first.budget
      : budgetAt(
          weightedIndex(
            g,
            Array.from(
              { length: visitorData.budgetLevels },
              (_, i) => 100 + (budgetAt(i) >= premiumBudget ? mix.premium : 0),
            ),
          ),
        ),
    comfort: weightedIndex(g, [100, 100 + mix.comfort]),
    people: drawPartySize(g, mix),
    nights: first
      ? visitorData.first.nights
      : visitorData.stayWeights.length -
        weightedIndex(
          g,
          visitorData.stayWeights
            .map((w, i) => w * (100 + (i + 1 >= longStayNights ? mix.longStay : 0)))
            .reverse(),
        ),
    due:
      day(g) +
      (online ? 1 + rand(g, Math.max(1, Math.round(arrivalSettings.maxAdvanceDays * profile.advance))) : 0),
    room: 0,
    rate: 0,
    online,
    requestedAt: online ? g.time : undefined,
    arrivedAt: online ? undefined : g.time,
    expires: g.time + (online ? visitorData.requestTimeout : visitorData.walkInTimeout),
    tried: [],
    booked: false,
  }
  const season = online ? C.season(g, v.due) : profile
  if (!first) {
    v.budget = Math.round(v.budget * season.budget)
    v.nights = Math.min(30, v.nights + season.extraNights)
  }
  const seed = (parseInt(g.uid.slice(0, 8), 16) ^ g.seed ^ Math.imul(v.id, 1097)) >>> 0
  const past = g.history.find((h) => h.names && h.people === v.people)
  if (past && seed % 10000 < C.config.repeatChance * 10000) {
    v.names = past.names
    v.face = past.face
    v.relation = past.relation
    v.returning = true
  } else ensureNames(v, seed, season.foreign)
  return v
}
export function createGame(name = opening.hotelName): Game {
  const total = service.cleaningMinutes.reduce((a, b) => a + b, 0)
  const done = (total * opening.cleaningProgress) / 100
  let progress = done
  const remaining = service.cleaningMinutes.map((minutes) => {
    const spent = Math.min(minutes, progress)
    progress -= spent
    return minutes - spent
  })
  const g: Game = {
    name,
    calendar: C.create(),
    uid: Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join(
      '',
    ),
    time: 0,
    seq: 0,
    seed: opening.seed,
    money: E.initialCash,
    linen: opening.linen,
    dirty: opening.dirtyLinen,
    kits: opening.kits,
    actors: [createActor(0)],
    rooms: numbers.map((no) => ({
      no,
      rate: catalog.starterRooms.find((r) => r.no === no)!.rate,
      upgraded: false,
      light: 'auto',
      dirt: no === 201 ? remaining : chores.map(() => 0),
      stay: null,
    })),
    guests: [],
    turnaways: [],
    renovations: [],
    crew: null,
    reservations: [],
    bookingUpdates: [],
    history: [],
    log: [],
    computer: false,
    autoBook: false,
    autoClean: false,
    autoHelp: opening.autoHelp,
    autoDesk: false,
    paused: false,
    issue: null,
    report: null,
    week: null,
    daily: totals(E.initialCash),
    all: totals(E.initialCash),
    speed: 1,
    nextWalk: opening.nextWalk,
    nextNet: 0,
    note: '',
    noteId: 0,
  }
  g.guests.push(guest(g))
  if (
    done < total &&
    (!remaining[1] || g.linen >= service.linenPerRoom) &&
    (!remaining[4] || g.kits >= service.kitsPerRoom)
  )
    g.actors[0].current = {
      id: ++g.seq,
      kind: 'clean',
      room: 201,
      guest: 0,
      linenUnits: service.linenPerRoom,
      kitUnits: service.kitsPerRoom,
      todo: remaining.flatMap((m, i) => (m > 0 ? [i] : [])),
      done,
      total,
    }
  return g
}
export function money(g: Game, title: string, amount: number, onDay = day(g)) {
  X.recordCost(g, amount, onDay)
  g.money += amount
  for (const rec of [g.daily, g.all]) amount > 0 ? (rec.earn += amount) : (rec.spend -= amount)
  g.log.unshift({ day: onDay, title, amount })
  if (g.log.length > historyLimits.ledger) g.log.length = historyLimits.ledger
}
function floor(y: number) {
  return (461 - y) / 128
}
// Rejoin a diagonal stair at its endpoint even after an interruption mid-flight.
export function route(start: Point, end: Point) {
  const points: Point[] = []
  let f = floor(start[1])
  const goal = floor(end[1])
  if (f !== goal) {
    const step = goal > f ? 1 : -1
    f = step > 0 ? Math.ceil(f) : Math.floor(f)
    points.push(landings[f])
    while (f !== goal) {
      f += step
      points.push(landings[f])
    }
  }
  points.push(end)
  return points.filter(([x, y]) => x !== start[0] || y !== start[1]).map(([x, y]): Point => [x, y])
}
export function start(a: Actor, j: Job | undefined) {
  // Only the interrupted worker resumes automatic duties. A manual helper
  // may share this same room job but must keep their own queue semantics.
  if (a.autoCleaning && a.current?.kind === 'clean' && a.held.includes(a.current))
    a.resumeClean = a.current.id
  a.autoCleaning = j?.kind === 'clean' && j.id === a.resumeClean
  if (a.autoCleaning) delete a.resumeClean
  delete a.planned
  a.current = j ?? null
  if (!j) {
    a.path = []
    return
  }
  const desk = j.privateRest
    ? staffExit
    : j.kind === 'serve' && a.role === 2
      ? clerkDesk
      : desks[j.kind === 'serve' ? 0 : j.room]
  const destination: Point = j.kind === 'clean' && a.role === 1 ? [desk[0] + 40, desk[1]] : desk
  a.path = route(a.xy, destination)
}
export function next(a: Actor) {
  start(a, a.held.pop() ?? a.queue.shift())
}
export function assign(a: Actor, j: Job, urgent: boolean) {
  if (!a.current) start(a, j)
  else if (urgent) {
    a.held.push(a.current)
    start(a, j)
  } else a.queue.push(j)
}
export function changeQueue(g: Game, role: number, id: number, change: number) {
  const a = staff(g, role)!
  const i = a.queue.findIndex((j) => j.id === id)
  if (i < 0) return
  if (!change) {
    const [j] = a.queue.splice(i, 1)
    const v = g.guests.find((v) => v.id === j.guest)
    if (v && !v.booked && !v.lounge) {
      v.room = 0
      v.rate = 0
    }
  } else if (a.queue[i + change]) {
    const j = a.queue.splice(i, 1)[0]
    a.queue.splice(i + change, 0, j)
  }
}
export function clean(g: Game, n: number, part = -1, urgent = false, role = 0, availableOnly = false) {
  const r = getRoom(g, n)
  const existing = roomTask(g, n)
  const worker = staff(g, role)
  if (!worker || !X.ready(g, worker, 1)) return 'ไม่มีคนที่รับงานนี้ได้ในกะนี้'
  if (g.site?.repair?.room === n || r.build || !X.rentable(r)) return 'ห้องยังไม่เปิดให้บริการ'
  if (r.stay) return 'มีคนใช้ห้องอยู่'
  if (!existing && blocksCleaning(g, n)) return 'ห้องนี้กันไว้ให้ทีมช่างแล้ว'
  if (existing) {
    if (!canJoin(g, existing, role) || (part >= 0 && !existing.todo.includes(part))) return 'มีงานอยู่แล้ว'
    start(worker, existing)
    return ''
  }
  const available = stock(g)
  const todo = chores
    .map((_, i) => i)
    .filter((i) => {
      if (!r.dirt[i] || (part >= 0 && part !== i)) return false
      if (availableOnly && i === 1) return available.linen >= service.linenPerRoom
      if (availableOnly && i === 4) return available.kits >= service.kitsPerRoom
      return true
    })
  if (!todo.length) return 'ห้องส่วนนี้สะอาดแล้ว'
  if (todo.includes(1) && available.linen < service.linenPerRoom) return 'ผ้าสะอาดไม่พอ · ส่งซักที่เมนูบริหาร'
  if (todo.includes(4) && available.kits < service.kitsPerRoom) return 'ของใช้ไม่พอ · ซื้อที่เมนูบริหาร'
  const total = todo.reduce((sum, i) => sum + r.dirt[i], 0)
  assign(
    worker,
    {
      id: ++g.seq,
      kind: 'clean',
      room: n,
      guest: 0,
      todo,
      total,
      done: 0,
      linenUnits: service.linenPerRoom,
      kitUnits: service.kitsPerRoom,
    },
    urgent,
  )
  return ''
}
export function cleanTogether(g: Game, n: number, part: number) {
  const maid = staff(g, 1)
  if (rules.limits.maxCleanersPerRoom < 2) return 'กำหนดให้เก็บห้องทีละคน'
  if (!maid || !idle(maid) || !idle(g.actors[0]) || roomTask(g, n)) return 'เจ้าของและแม่บ้านต้องว่างทั้งคู่'
  const problem = clean(g, n, part)
  if (problem) return problem
  return clean(g, n, part, false, 1)
}
export function rest(g: Game, n: number) {
  if (!X.availableOwner(g)) return 'เจ้าของไม่ได้อยู่สาขานี้'
  if (n && g.site?.repair?.room === n) return 'กำลังซ่อมห้อง'
  if (n && g.renovations.includes(n)) return 'ห้องนี้กันไว้ให้ทีมช่างแล้ว'
  if (n && g.guests.some((v) => v.room === n && v.booked)) return 'มีแขกจองห้องนี้แล้ว'
  if (
    n &&
    ((!X.ownerRoom(getRoom(g, n)) && status(g, getRoom(g, n)) !== 'ว่าง') ||
      roomTask(g, n) ||
      g.reservations.some(
        (v) =>
          v.room === n &&
          (v.due - 1) * 1440 + arrivalMinute(v) <= g.time + ownerRules.restMinutes + ownerRules.restBuffer,
      ))
  )
    return 'ห้องไม่ว่างตลอดเวลาพัก'
  if (jobs(g.actors[0]).some((j) => j.kind === 'rest')) return 'จัดเวลาพักไว้แล้ว'
  assign(
    g.actors[0],
    { id: ++g.seq, kind: 'rest', room: n, guest: 0, todo: [], done: 0, total: ownerRules.restMinutes },
    true,
  )
  return ''
}
function overlap(a: Guest, b: Guest) {
  return C.nightlyConflict(a, b)
}
// A dirty room can still be offered for tonight, with a wait in the lounge.
// Same-day reservations and holds, including lounge holds, consume capacity.
export function availability(g: Game) {
  let full = true,
    canWait = false
  for (const r of g.rooms) {
    if (
      g.site?.repair?.room === r.no ||
      !X.rentable(r) ||
      r.stay ||
      g.renovations.includes(r.no) ||
      promised(g, r.no) ||
      roomTask(g, r.no)?.kind === 'rest'
    )
      continue
    full = false
    if (r.dirt.some(Boolean) || roomTask(g, r.no)?.kind === 'clean') canWait = true
  }
  return { full, canWait }
}
export const loungeGuests = (g: Game) => g.guests.filter((v) => v.lounge)
export const waitingForRoom = (g: Game, n: number) => g.guests.find((v) => v.lounge && v.room === n)
function fitsDates(g: Game, r: Room, v: Guest) {
  if (
    g.site?.repair?.room === r.no ||
    !X.rentable(r) ||
    (partySize(v) > X.capacity(r) && !((v.booked || v.lounge) && v.room === r.no))
  )
    return false
  // Keep pre-existing reservations and lounge holds, but offer no new stays.
  if (X.activeCrew(g, r.no) || (g.renovations.includes(r.no) && !v.booked && !v.lounge)) return false
  if (v.tried.includes(r.no) || ((v.booked || v.lounge) && r.no !== v.room)) return false
  if (!v.online && !v.booked && !v.lounge && C.late(g, v)) v = { ...v, checkout: C.offer(g, r, v).checkout }
  if (r.stay && overlap(r.stay, v)) return false
  return ![...g.guests, ...g.reservations].some((o) => o.id !== v.id && o.room === r.no && overlap(o, v))
}
export function free(g: Game, r: Room, v: Guest) {
  if (!fitsDates(g, r, v)) return false
  if (v.online && !v.booked && v.due > day(g)) return true
  if (r.stay || r.dirt.some(Boolean) || roomTask(g, r.no)) return false
  if (allJobs(g).some((j) => j.kind === 'serve' && j.room === r.no)) return false
  return !g.guests.some((o) => o.id !== v.id && o.room === r.no && (o.lounge || o.booked))
}
// An arriving guest may hold a dirty room, but only a real check-in charges them.
function seatWaitingGuests(g: Game) {
  for (const v of g.guests) {
    if ((v.online && !v.booked) || v.lounge || (v.room && !v.booked) || guestJob(g, v)) continue
    if (g.rooms.some((r) => free(g, r, v))) continue
    const options = g.rooms.filter(
      (r) =>
        !r.stay &&
        r.dirt.some(Boolean) &&
        fitsDates(g, r, v) &&
        !waitingForRoom(g, r.no) &&
        !allJobs(g).some((j) => j.room === r.no && j.kind !== 'clean'),
    )
    const r = options.sort(
      (a, b) => Number(!!roomTask(g, b.no)) - Number(!!roomTask(g, a.no)) || a.rate - b.rate,
    )[0]
    if (!r) continue
    if (!v.booked) {
      v.room = r.no
      C.lock(g, r, v)
    }
    v.lounge = { since: g.time }
    v.expires = Math.min(v.expires, g.time + patience(v))
    note(g, guestName(v) + ' นั่งรอห้อง ' + r.no + ' ที่ห้องรับรอง')
  }
}
// A last room may have been assigned while another walk-in was still at reception.
function releaseWalkIns(g: Game) {
  if (!g.guests.some((v) => !v.online && !v.booked && !v.room) || !availability(g).full) return
  g.guests = g.guests.filter((v) => {
    if (v.online || v.booked || v.room || v.lounge || guestJob(g, v)) return true
    g.turnaways.push({ face: v.face, people: v.people, since: g.time, fromX: lobbyX(g, v) })
    return false
  })
}
function readyForCheckIn(g: Game, n: number) {
  const v = waitingForRoom(g, n)
  if (!v || v.lounge!.readyAt !== undefined || getRoom(g, n).dirt.some(Boolean)) return
  v.lounge!.readyAt = g.time
  v.expires = Math.max(
    g.time + arrivalSettings.readyWaitMin,
    Math.min(v.expires, g.time + arrivalSettings.readyWaitMax),
  )
  note(g, 'ห้อง ' + n + ' พร้อมแล้ว · รับ' + guestName(v) + ' ที่ห้องรับรอง')
}
export const allowed = (g: Game, v: Guest) => g.rooms.filter((r) => free(g, r, v))
export function decline(g: Game, v: Guest) {
  if (guestJob(g, v) || v.booked) return
  g.guests = g.guests.filter((o) => o.id !== v.id)
  note(g, guestName(v) + ' เดินทางต่อแล้ว')
}
const guestValue = (g: Game, r: Room, v: Guest) =>
  estimate(r, g) + (v.comfort && r.upgraded ? E.comfortBonus : 0)
// Keep the advertised budget intact. A guest can stretch for a particular
// room, but only up to both their personal ceiling and the room's value.
export function acceptsQuote(g: Game, r: Room, v: Guest, rate = C.offer(g, r, v).rate) {
  if (v.booked) return true
  if (rate <= v.budget) return v.online || v.kind === 2 || rate <= guestValue(g, r, v)
  const p = personalities[v.kind]
  return (
    rate * 100 <= v.budget * (100 + p.extraBudgetPct) &&
    rate * 100 <= guestValue(g, r, v) * (100 + p.extraValuePct)
  )
}
export function counterRate(g: Game, r: Room, v: Guest) {
  return Math.min(v.budget, guestValue(g, r, v) + (v.kind === 0 ? E.bargainMargin : 0))
}
export function book(g: Game, v: Guest, n: number, agreed?: number) {
  const r = getRoom(g, n)
  if (!g.computer || !v.online || v.booked || !free(g, r, v) || !g.guests.includes(v))
    return 'วันที่เข้าพักซ้อนกับการจองอื่น'
  if (B.closed(g)) return 'สาขานี้หยุดรับจองใหม่'
  if (
    agreed === undefined
      ? !acceptsQuote(g, r, v)
      : !Number.isInteger(agreed) || agreed <= 0 || agreed > v.budget
  )
    return 'แขกไม่รับราคานี้ ลองลดราคาหรือเสนอห้องอื่น'
  v.room = n
  C.lock(g, r, v, agreed)
  v.booked = true
  v.bookedAt = g.time
  g.guests = g.guests.filter((o) => o !== v)
  g.reservations.push(v)
  note(g, 'จองห้อง ' + n + ' สำเร็จ · วันที่ ' + C.date(g, v.due))
  return ''
}
export function serve(g: Game, v: Guest, n: number, urgent = true, role = 0) {
  if (waitingDecision(g, v)) return 'กรุณาตอบคำถามของแขกคนนี้ก่อน'
  const person = staff(g, role)
  if (!person || !X.ready(g, person, 2)) return 'ไม่มีคนรับแขกที่สาขานี้'
  const r = getRoom(g, n)
  if ((v.online && !v.booked) || !g.guests.includes(v) || guestJob(g, v) || !free(g, r, v))
    return 'ห้องนี้ยังไม่พร้อม'
  if (!v.booked && !v.lounge) {
    v.room = n
    C.lock(g, r, v)
  }
  assign(
    person,
    { id: ++g.seq, kind: 'serve', room: n, guest: v.id, todo: [], done: 0, total: service.checkInMinutes },
    urgent,
  )
  return ''
}
function checkIn(g: Game, v: Guest) {
  const r = getRoom(g, v.room)
  v.entryX = lobbyX(g, v)
  if (g.growth)
    v.elevator = Lift.reserve(g, [v.entryX, 461], Plot.target(g, r.no), partySize(v), suitcaseSpeed)
  if (v.lounge && partySize(v) > 1) v.entryGap = seatSpacing(seatedCount(loungeGuests(g)))
  delete v.lounge
  v.checkedInAt = g.time
  r.stay = v
  if (!C.late(g, v) || C.departure(v) <= g.time) v.due = day(g)
  g.guests = g.guests.filter((o) => o !== v)
  money(g, 'ห้อง ' + r.no + ' · ' + guestName(v) + ' ' + v.nights + ' คืน', C.total(v))
  g.all.guests++
  g.daily.guests++
  g.history.unshift({
    guest: v.id,
    names: v.names,
    nightly: v.nightly,
    relation: v.relation,
    checkedInAt: g.time,
    bookedAt: v.bookedAt,
    eta: v.eta,
    face: v.face,
    people: v.people,
    room: r.no,
    day: day(g),
    nights: v.nights,
    rate: v.rate,
    online: v.online,
  })
  X.recordGuest(g, v)
  g.history.length = Math.min(historyLimits.stays, g.history.length)
  note(g, `${guestName(v)} เช็กอิน ${r.no} · +฿${price(C.total(v))}`)
}
function negotiate(g: Game, v: Guest) {
  if (v.due < day(g) && !(C.late(g, v) && C.departure(v) > g.time)) {
    const delayed = { ...v, due: day(g) }
    if (
      g.reservations.some((b) => b.room === v.room && overlap(delayed, b)) ||
      g.guests.some((b) => b.id !== v.id && b.room === v.room && overlap(delayed, b))
    ) {
      g.guests = g.guests.filter((o) => o !== v)
      note(g, guestName(v) + ' รอนานเกินไป · ห้องมีจองถัดไป')
      return
    }
    v.due = day(g)
  }
  if (v.booked) {
    checkIn(g, v)
    return
  }
  const r = getRoom(g, v.room)
  if (acceptsQuote(g, r, v, v.rate)) {
    checkIn(g, v)
    return
  }
  if (v.kind === 0 || v.rate > v.budget)
    g.issue = { type: 'offer', id: v.id, amount: Math.min(counterRate(g, r, v), v.rate - 1) }
  else if (v.kind === 1) g.issue = { type: 'other', id: v.id, amount: 0 }
  else {
    decline(g, v)
    note(g, guestName(v) + ' · ห้องยังไม่คุ้มราคา')
  }
}
export function canReoffer(g: Game, v: Guest) {
  return !v.booked && allowed(g, { ...v, lounge: undefined, room: 0, tried: [...v.tried, v.room] }).length > 0
}
export function answer(g: Game, yes: boolean, otherRoom = false) {
  const ev = g.issue
  if (!ev) return
  g.issue = null
  if (ev.type === 'wage') {
    if (!yes) {
      for (const a of g.actors.slice(1))
        for (const j of jobs(a)) {
          const v = g.guests.find((o) => o.id === j.guest)
          if (v && !v.booked && !v.lounge) {
            v.room = 0
            v.rate = 0
          }
        }
      g.actors = g.actors.filter((a) => a.role === 0)
      T.dismissAll(g)
      g.autoBook = false
      g.autoClean = false
      g.autoDesk = false
    }
    money(g, 'ค่าแรงวันที่ ' + (day(g) - 1), -ev.amount, day(g) - 1)
    report(g)
    X.finalizeReports(g)
    return
  }
  const v = g.guests.find((v) => v.id === ev.id)!
  if (otherRoom && !canReoffer(g, v)) {
    g.issue = ev
    return
  }
  if (!yes) {
    decline(g, v)
    return
  }
  if (ev.type === 'offer' && !otherRoom) {
    v.rate = ev.amount
    v.nightly = Array(v.nights).fill(ev.amount)
    checkIn(g, v)
  } else {
    delete v.lounge
    v.tried.push(v.room)
    delete v.nightly
    delete v.checkout
    v.room = 0
    v.rate = 0
    v.expires = g.time + arrivalSettings.reofferWait
    note(g, 'เลือกห้องใหม่ให้' + guestName(v) + ' ที่เมนูบริการ')
  }
}

// A single external crew accepts the first available room in booking order.
// Room number 0 is the street. Recreate both walking paths from the saved clock.
export const renovationMinutes = E.renovationMinutes
const opensAt = timeRules.contractorStart * 60
const closesAt = timeRules.contractorEnd * 60
export const contractorStart = two(timeRules.contractorStart) + ':00'
export const contractorHours = contractorStart + '–' + two(timeRules.contractorEnd) + ':00'
export function contractorsOnDuty(time: number) {
  const m = (time + dayOffset) % 1440
  return m >= opensAt && m < closesAt
}
// Measure only the part of each interval that falls inside working hours.
function workClock(time: number) {
  const t = time + dayOffset,
    span = closesAt - opensAt
  return Math.floor(t / 1440) * span + Math.max(0, Math.min(span, (t % 1440) - opensAt))
}
export const contractorMinutes = (from: number, to: number) => Math.max(0, workClock(to) - workClock(from))
const travelElapsed = (time: number, c: Crew) => contractorMinutes(c.started, time) + (c.credit ?? 0)
export const crewElapsed = (time: number, c: Crew) => travelElapsed(time, c) - (workStart(c) - c.started)
const crewSpeed = rules.movement.contractor
const crewRoutes = new Map<string, ReturnType<typeof measurePath>[]>()
export function newCrew(g: Game, from: number, to: number): Crew {
  const c: Crew = { from, to, started: g.time, credit: 0 }
  if (g.growth) {
    c.origin = from ? Plot.target(g, from) : door
    c.target = to ? Plot.target(g, to) : door
    if (contractorsOnDuty(g.time))
      c.elevator = Lift.reserve(g, c.origin, c.target, 2, crewSpeed, from ? 0 : 115 / crewSpeed)
  }
  return c
}
function crewPaths({ from, to, origin, target, elevator }: Crew) {
  const key = [from, to, origin, target, elevator].join('-')
  const cached = crewRoutes.get(key)
  if (cached) return cached
  const paths = [0, 1].map((i) => {
    const spot = (n: number): Point => {
      const p = n === from ? origin : target
      return p ? [p[0] - 9 + i * 18, p[1]] : [desks[n][0] - 15 + i * 43, desks[n][1]]
    }
    const street: Point = [-26 - i * 44, outside[1]]
    if (!from)
      return measurePath([street, doorstep, door, ...Lift.via(door, spot(to), elevator, !!origin)], elevator)
    const start = spot(from)
    return measurePath(
      to
        ? [start, ...Lift.via(start, spot(to), elevator, !!origin)]
        : [start, ...Lift.via(start, door, elevator, !!origin), doorstep, street],
      elevator,
    )
  })
  crewRoutes.set(key, paths)
  return paths
}
export function workStart(c: Crew) {
  return c.started + Math.max(...crewPaths(c).map((p) => p.length)) / crewSpeed
}
export function crewPositions(g: Game, crew = g.crew) {
  const c = crew
  if (!c || !contractorsOnDuty(g.time)) return []
  const travel = travelElapsed(g.time, c) * crewSpeed
  return crewPaths(c).map((path, i) => {
    const walking = travel < path.length
    const pose = walkAt(path, travel, 1)
    return {
      hidden: pose.hidden,
      point: pose.point,
      dir: walking ? pose.dir : i === 0 ? 1 : -1,
      walking,
      working: !!c.to && crewElapsed(g.time, c) >= 0,
    }
  })
}
function promised(g: Game, n: number) {
  return g.guests.some((v) => v.room === n) || g.reservations.some((v) => v.room === n && v.due <= day(g))
}
export function renovationWait(g: Game, n: number) {
  if (getRoom(g, n).stay) return 'รอแขกเช็กเอาต์'
  if (g.site?.repair?.room === n) return 'รอซ่อมเสร็จ'
  const r = getRoom(g, n)
  if (r.no >= 400 && r.no % 100 === 2 && g.rooms.some((o) => o.no === r.no - 1 && o.build?.floor))
    return 'รอสร้างชั้น'
  if (promised(g, n)) return 'รอแขกที่กันห้องไว้'
  const j = roomTask(g, n)
  return !j ? '' : j.kind === 'rest' ? 'รอเจ้าของพักเสร็จ' : 'รอเก็บห้องเสร็จ'
}
export function renovation(g: Game, n: number) {
  const index = g.renovations.indexOf(n)
  if (index < 0) return null
  const c = X.activeCrew(g, n)
  const active = c?.to === n
  const elapsed = active ? crewElapsed(g.time, c) : -1
  const offDuty = !contractorsOnDuty(g.time)
  const working = !offDuty && elapsed >= 0
  const percent = elapsed >= 0 ? Math.min(99, Math.floor((elapsed * 100) / X.duration(g, n))) : 0
  const label =
    offDuty && (active || !renovationWait(g, n))
      ? (active ? 'ช่างพัก · ทำต่อ ' : 'รอช่าง ') + contractorStart
      : working
        ? getRoom(g, n).build
          ? 'กำลังก่อสร้าง'
          : 'กำลังปรับปรุง'
        : active
          ? 'ช่างกำลังเดินมา'
          : renovationWait(g, n) || 'รอทีมช่าง'
  return { index, active, working, percent, label, offDuty }
}
export function cancelRenovation(g: Game, n: number) {
  const task = renovation(g, n)
  if (!task || task.active) return 'ทีมช่างออกเดินทางแล้ว ยกเลิกไม่ได้'
  if (getRoom(g, n).build) return X.cancelOrder(g, n)
  g.renovations.splice(task.index, 1)
  money(g, 'คืนค่าจ้างช่างห้อง ' + n, costs[1])
  note(g, 'ยกเลิกคิวห้อง ' + n + ' · คืน ฿' + price(costs[1]))
  return ''
}
function advanceCrew(g: Game) {
  X.advanceExtras(g)
  if (!g.crew && !g.renovations.length) return
  const c = g.crew
  let from = 0
  if (c) {
    if (crewElapsed(g.time, c) < (c.to ? X.duration(g, c.to) : 0) && (c.to || contractorsOnDuty(g.time)))
      return
    g.crew = null
    if (c.to) {
      const r = getRoom(g, c.to)
      X.finishBuild(g, r)
      g.renovations.splice(g.renovations.indexOf(c.to), 1)
      B.migrateRoom(g, r)
      note(g, 'ช่างทำงานห้อง ' + c.to + ' เสร็จแล้ว')
      from = c.to
    }
  }
  if (!contractorsOnDuty(g.time)) return
  const to = g.renovations.find((n) => !X.activeCrew(g, n) && !renovationWait(g, n)) ?? 0
  if (from || to) g.crew = newCrew(g, from, to)
}

export function blocksCleaning(g: Game, n: number) {
  return X.activeCrew(g, n) != null || (g.renovations.includes(n) && !promised(g, n))
}
export function buy(g: Game, what: number, n = 0) {
  if (what === 4 || what === 5) {
    const laundry = what === 5
    if (laundry && !g.dirty) return 'ไม่มีผ้ารอซัก'
    const cost = laundry ? g.dirty * E.outsourcedWash : E.serviceKit * E.kitPackSize
    if (g.money < cost && (laundry ? g.linen : g.kits) > 0) return 'เงินไม่พอ'
    money(g, laundry ? 'ซักผ้า ' + g.dirty + ' ชุด' : 'ซื้อของใช้ ' + E.kitPackSize + ' ชุด', -cost)
    if (laundry) {
      g.linen += g.dirty
      g.dirty = 0
    } else g.kits += E.kitPackSize
    note(g, laundry ? 'รับผ้าสะอาดแล้ว' : 'เติมของใช้แล้ว')
    return ''
  }
  if (g.money < costs[what]) return 'เงินยังไม่พอ'
  if (!what) {
    if (g.computer) return 'มีคอมพิวเตอร์แล้ว'
    g.computer = true
    g.nextNet = g.time + arrivalSettings.onlineFirst
  } else if (what === 1) {
    const r = getRoom(g, n)
    if (!r || !X.rentable(r) || r.upgraded || g.renovations.includes(n))
      return 'ห้องนี้ปรับปรุงแล้วหรืออยู่ในคิวช่าง'
    g.renovations.push(n)
    money(g, 'จ้างช่างปรับปรุงห้อง ' + n, -costs[1])
    note(g, 'เพิ่มห้อง ' + n + ' ในคิวช่างแล้ว')
    return ''
  } else {
    if (g.actors.length - 1 >= rules.limits.maxStaffPerBranch) return 'พนักงานเต็มแล้ว'
    if (staff(g, what - 1)) return 'จ้างแล้ว'
    g.actors.push(createActor(what - 1))
    if (what === 2) g.autoClean = true
    if (what === 3) g.autoDesk = true
  }
  const title = ['ซื้อคอมพิวเตอร์', 'ปรับปรุงห้อง ' + n, 'จ้างแม่บ้าน', 'จ้างพนักงานต้อนรับ'][what]
  money(g, title, -costs[what])
  note(g, title + ' สำเร็จ')
  return ''
}
function work(g: Game, a: Actor, dt: number) {
  const j = a.current
  if (g.growth && a.riding) {
    a.xy = [Lift.shaft, Lift.height(a.riding, g.time)]
    if (g.time >= a.riding.end) {
      delete a.riding
      delete a.planned
      a.path = []
    } else return
  }
  const takingBreak = a.role > 0 && T.resting(g, a) && X.hasFacility(g, 'break')
  if (takingBreak) {
    if (!atPoint(a.path.at(-1) ?? a.xy, staffExit)) {
      if (g.growth) Lift.journey(g, a, staffExit, 'break')
      else a.path = route(a.xy, staffExit)
    }
    if (B.feature(g, 5)?.premium) a.energy = Math.min(100, a.energy + B.config.breakBoost * dt)
    if (!a.path.length) return
  }
  if ((!takingBreak && !T.onDuty(g, a)) || (!a.role && !X.availableOwner(g))) return
  // Recheck the destination even mid-walk: a room can become available at any time.
  if (!takingBreak && !j && !X.repairing(g, a)) {
    if (!idle(a) && !T.coveringDesk(g, a)) return
    const goBehind = a.role === 1 || a.role >= 3 || (a.role === 0 && a.energy >= 100 && availability(g).full)
    const goal = T.coveringDesk(g, a) ? desks[0] : goBehind ? staffExit : a.role === 2 ? clerkDesk : desks[0]
    if (!atPoint(a.path.at(-1) ?? a.xy, goal)) {
      if (g.growth) Lift.journey(g, a, goal, 'idle' + goal[0])
      else a.path = route(a.xy, goal)
    }
    if (!a.path.length) {
      if (a.role === 0 && !goBehind) a.energy = Math.min(100, a.energy + dt * ownerRules.deskRecovery)
      return
    }
  }
  if (g.growth && j && !takingBreak) {
    const dest = j.privateRest
      ? staffExit
      : j.kind === 'serve' && a.role === 2
        ? clerkDesk
        : j.room && j.kind !== 'serve'
          ? Plot.target(g, j.room, a.role === 1 ? 1 : 0)
          : desks[0]
    Lift.journey(g, a, dest, 'job' + j.id)
  }
  const speed =
    T.efficiency(g, a) *
    (a.role === 0
      ? ownerRules.minEfficiency +
        (1 - ownerRules.minEfficiency) * Math.min(1, a.energy / ownerRules.slowBelow)
      : 1)
  if (g.growth && j?.kind === 'serve' && !a.path.length) {
    const v = g.guests.find((v) => v.id === j.guest)
    if (v?.arrivedAt !== undefined && g.time < v.arrivedAt + Street.arrivalMinutes(v)) return
  }
  if (j && a.role === 0 && j.kind !== 'rest') {
    g.daily.work += dt
    g.all.work += dt
    a.energy = Math.max(0, a.energy - dt * ownerRules.workFatigue)
  }
  if (a.path.length) {
    const [x, y] = a.path[0]
    if (g.growth && x === Lift.shaft && a.xy[0] === Lift.shaft && y !== a.xy[1]) {
      Lift.enter(g, a, y)
      return
    }
    const dx = x - a.xy[0],
      dy = y - a.xy[1],
      len = Math.hypot(dx, dy)
    const d = dt * rules.movement.staff * speed
    if (dx !== 0) a.dir = Math.sign(dx)
    if (d >= len) {
      a.xy = [x, y]
      a.path.shift()
      if (!a.path.length) a.dir = a.xy[1] === 461 ? -1 : 1
    } else {
      a.xy[0] += (d * dx) / len
      a.xy[1] += (d * dy) / len
    }
    return
  }
  if (!j || takingBreak) return
  const amount = Math.min(j.total - j.done, j.kind === 'rest' ? dt : dt * speed)
  j.done += amount
  if (j.kind === 'rest')
    a.energy = Math.min(
      100,
      a.energy +
        amount * (j.privateRest ? B.bedRecovery(g) : j.room ? X.bedRate(g, j.room) : ownerRules.counterSleep),
    )
  if (j.kind === 'clean') {
    const r = getRoom(g, j.room)
    let left = amount
    while (j.todo.length && left > 0) {
      const i = j.todo[0],
        used = Math.min(left, r.dirt[i])
      r.dirt[i] -= used
      left -= used
      if (r.dirt[i] < 1e-6) {
        r.dirt[i] = 0
        if (i === 1) g.linen -= j.linenUnits ?? 1
        if (i === 4) g.kits -= j.kitUnits ?? 1
        j.todo.shift()
      }
    }
  }
  if (j.total - j.done > 1e-6) return
  // Finishing once releases all workers, including one paused for an urgent job.
  for (const worker of g.actors) {
    if (worker.current === j) {
      if (j.kind !== 'rest') T.completed(g, worker, j.kind === 'clean' ? 1 : 2)
      if (g.growth && !worker.role && j.kind === 'serve' && T.coveringDesk(g, worker) && worker.held.length)
        start(worker, undefined)
      else next(worker)
    } else if (worker.held.includes(j)) {
      worker.held = worker.held.filter((task) => task !== j)
      if (worker.resumeClean === j.id) delete worker.resumeClean
    }
  }
  if (j.kind === 'serve') {
    const v = g.guests.find((o) => o.id === j.guest)
    if (v) negotiate(g, v)
  } else if (j.kind === 'clean') {
    const remaining = getRoom(g, j.room).dirt.some(Boolean)
    note(g, remaining ? 'เก็บห้อง ' + j.room + ' ได้บางส่วน' : 'ทำความสะอาด ' + j.room + ' แล้ว')
    readyForCheckIn(g, j.room)
  } else note(g, 'พักผ่อนเต็มที่แล้ว')
}
function report(g: Game) {
  C.archive(g)
  const d = day(g) - 1
  const week = d === timeRules.summaryDay && !g.week
  g.report = { ...(week ? g.all : g.daily), day: d, last: g.money, week }
  if (week) g.week = { ...g.report }
  g.daily = totals(g.money)
}
function endDay(g: Game) {
  B.dailyCosts(g)
  const wage =
    g.business?.mode === 'paused'
      ? B.leaveWages(g)
      : T.enabled(g)
        ? T.wagesDue(g, day(g) - 1)
        : g.actors.reduce((s, a) => s + (wages[a.role] || 0), 0)
  T.closeDay(g)
  if (wage > 0 && wage > g.money) {
    g.issue = { type: 'wage', amount: wage, id: 0 }
    return
  }
  if (wage) money(g, 'ค่าแรงวันที่ ' + (day(g) - 1), -wage, day(g) - 1)
  report(g)
}
function autoCleanRoom(g: Game, worker: Actor, options: Room[], assist = true) {
  // Redirect an automatic helper if another room becomes dirty. The first
  // cleaner keeps the original job, its supplies and the progress already made.
  const split =
    worker.autoCleaning &&
    worker.current?.kind === 'clean' &&
    !worker.held.length &&
    !worker.queue.length &&
    cleaners(g, worker.current).length > 1
  if (!idle(worker) && !split) return
  for (const r of options) {
    if (roomTask(g, r.no)) continue
    if (clean(g, r.no, -1, false, workerId(worker), !!g.growth)) continue
    if (split) next(worker)
    worker.autoCleaning = true
    return
  }
  if (split || !assist) return
  for (const r of options) {
    const j = roomTask(g, r.no)
    if (j && canJoin(g, j, workerId(worker)) && !clean(g, r.no, -1, false, workerId(worker))) {
      worker.autoCleaning = true
      return
    }
  }
}
// Check-in times are measured from the start of the hotel day.
export const arrivalMinute = (v: Guest) => v.eta ?? arrivalSettings.defaultCheckIn
export function timeText(t: number) {
  const minute = Math.floor(t + dayOffset) % 1440
  return two(Math.floor(minute / 60)) + ':' + two(minute % 60)
}
export const waitLeft = (g: Game, v: Guest) => Math.max(0, Math.ceil(v.expires - g.time))
function patience(v: Guest) {
  return v.booked ? visitorData.confirmedWait : personalities[v.kind].patience
}
function timeOut(g: Game, v: Guest) {
  for (const a of g.actors) {
    a.queue = a.queue.filter((j) => j.guest !== v.id)
    a.held = a.held.filter((j) => j.guest !== v.id)
  }
  if (!v.online || v.booked)
    g.turnaways.push({ face: v.face, people: v.people, since: g.time, fromX: lobbyX(g, v) })
  g.guests = g.guests.filter((o) => o !== v)
  note(g, guestName(v) + (v.online && !v.booked ? ' ถอนคำขอจองแล้ว' : ' รอนานเกินไป จึงเดินทางต่อ'))
}
export function stock(g: Game) {
  const tasks = allJobs(g).filter((j) => j.kind === 'clean')
  const unused = (total: number, i: number) =>
    tasks.reduce(
      (left, j) => left - (j.todo.includes(i) ? ((i === 1 ? j.linenUnits : j.kitUnits) ?? 1) : 0),
      total,
    )
  const linen = unused(g.linen, 1),
    kits = unused(g.kits, 4)
  const alerts: string[] = []
  if (linen <= E.lowStock) alerts.push(linen <= 0 ? 'ผ้าสะอาดหมด' : 'ผ้าสะอาดเหลือ ' + linen + ' ชุด')
  if (kits <= E.lowStock) alerts.push(kits <= 0 ? 'ของใช้หมด' : 'ของใช้เหลือ ' + kits + ' ชุด')
  return { linen, kits, alerts }
}
// Confirmed online arrivals plus checked-in guests. Pending requests never take a slot.
export function bookingDay(g: Game, date: number) {
  const future = [...g.reservations, ...g.guests.filter((v) => v.booked)]
    .filter((v) => v.due === date)
    .map((v) => ({
      names: v.names,
      face: v.face,
      people: v.people,
      nights: v.nights,
      room: v.room,
      eta: arrivalMinute(v),
      bookedAt: v.bookedAt,
      actual: undefined,
      waiting: g.guests.includes(v) ? v : undefined,
    }))
  const past = g.history
    .filter((h) => h.online && h.day === date)
    .map((h) => ({
      names: h.names,
      face: h.face,
      people: h.people,
      nights: h.nights,
      room: h.room,
      eta: h.eta ?? arrivalSettings.defaultCheckIn,
      bookedAt: h.bookedAt,
      actual: h.checkedInAt,
      waiting: undefined,
    }))
  return [...future, ...past].sort((a, b) => a.eta - b.eta || a.room - b.room)
}

export function bookingRequests(g: Game) {
  return g.guests.filter((v) => v.online && !v.booked)
}
// A flexible guest may propose the next affordable stay, never beyond three extra days.
export function alternativeDate(g: Game, v: Guest) {
  if (!v.online || v.booked || !personalities[v.kind].flexible) return null
  for (let due = v.due + 1; due <= (v.originalDue ?? v.due) + visitorData.maxRescheduleDays; due++) {
    if (allowed(g, { ...v, due }).some((r) => acceptsQuote(g, r, { ...v, due }))) return due
  }
  return null
}
function recordBooking(g: Game, v: Guest, next: number) {
  g.bookingUpdates.unshift({ names: v.names, at: g.time, face: v.face, due: v.due, next })
  g.bookingUpdates.length = Math.min(g.bookingUpdates.length, historyLimits.bookingUpdates)
}
export function shiftBooking(g: Game, v: Guest) {
  if (!g.guests.includes(v)) return 'ไม่พบคำขอจอง'
  const next = alternativeDate(g, v)
  if (!next) return 'ยังไม่มีวันอื่นที่แขกสะดวก'
  recordBooking(g, v, next)
  v.originalDue ??= v.due
  v.due = next
  note(g, guestName(v) + ' เปลี่ยนมาเข้าพักวันที่ ' + C.date(g, next))
  return ''
}
function handleOnline(g: Game, v: Guest) {
  let options = allowed(g, v)
  if (!options.length) {
    if (g.site?.fullPolicy === 2 && alternativeDate(g, v)) {
      X.raise(
        g,
        'request:' + v.id,
        'วันที่ขอเต็ม · ' + guestName(v),
        'แขกสะดวกเลื่อนมาวันที่ ' + C.date(g, alternativeDate(g, v)!),
        'เลื่อนวัน',
        'ปฏิเสธ',
      )
      return
    }
    if (g.site?.fullPolicy === 1 || shiftBooking(g, v)) {
      recordBooking(g, v, 0)
      decline(g, v)
      note(g, 'ห้องเต็ม · พนักงานปฏิเสธคำขอของ' + guestName(v) + ' แล้ว')
      return
    }
    options = allowed(g, v)
  }
  if (!g.autoBook) return
  const r = options
    .filter((r) => acceptsQuote(g, r, v))
    .sort((a, b) => C.offer(g, a, v).total - C.offer(g, b, v).total)[0]
  if (r) book(g, v, r.no)
  else {
    if (g.site?.fullPolicy === 2)
      X.raise(
        g,
        'discount:' + v.id,
        'ขอส่วนลด · ' + guestName(v),
        'แขกเสนอ ฿' + price(v.budget) + ' ต่อคืน · ตกลงแล้วจะยืนยันการจองทันที',
        'รับราคา',
        'ปฏิเสธ',
      )
    else {
      decline(g, v)
      note(g, guestName(v) + ' ถอนคำขอเพราะราคาเกินงบ')
    }
  }
}
function automaticStaff(g: Game, role: number) {
  return g.actors
    .filter((a) => a.role && X.ready(g, a, role))
    .sort((a, b) => Number(a.role !== role) - Number(b.role !== role))
}
export function automaticWorker(g: Game, role: number, candidates = automaticStaff(g, role)) {
  const enabled = role === 2 ? g.autoDesk : role === 1 ? g.autoClean : true
  return (
    (enabled ? candidates.find(idle) : undefined) ?? (autoOwnerAvailable(g, role) ? g.actors[0] : undefined)
  )
}
function automate(g: Game) {
  const clerks = g.guests.length || (!g.growth && g.autoHelp) ? automaticStaff(g, 2) : []
  const waiting = [...g.guests].sort((a, b) => a.expires - b.expires)
  for (const v of waiting) {
    if (guestJob(g, v)) continue
    if (v.online && !v.booked) {
      if (g.computer && (clerks.length || (g.autoBook && autoOwnerAvailable(g, 2)))) handleOnline(g, v)
      continue
    }
    // Select again after every check-in. serve() reserves this group and its
    // room immediately, before the next clerk considers the next group.
    const clerk = automaticWorker(g, 2, clerks)
    if (!clerk) continue
    const options = allowed(g, v).sort((a, b) => C.offer(g, a, v).total - C.offer(g, b, v).total)
    const r = options.find((room) => acceptsQuote(g, room, v)) ?? options[0]
    if (r) serve(g, v, r.no, clerk.role === 0, workerId(clerk))
  }
  const options = g.rooms.filter((r) => !r.stay && r.dirt.some(Boolean) && !blocksCleaning(g, r.no))
  if (!options.length) return
  const priority = (r: Room) => waitingForRoom(g, r.no)?.lounge?.since ?? Infinity
  options.sort((a, b) => priority(a) - priority(b))
  if (g.autoClean)
    for (const a of automaticStaff(g, 1)) if (!T.coveringDesk(g, a)) autoCleanRoom(g, a, options)
  const owner = g.actors[0],
    mode = ownerMode(g)
  if (mode && X.ready(g, owner, 1) && !T.coveringDesk(g, owner)) autoCleanRoom(g, owner, options, mode === 2)
  else if (
    !g.growth &&
    g.autoHelp &&
    X.availableOwner(g) &&
    clerks.some((a) => !a.path.length && atPoint(a.xy, clerkDesk))
  )
    autoCleanRoom(g, owner, options)
}
function arrivals(g: Game) {
  const d = day(g),
    m = g.time % 1440
  {
    for (const r of g.rooms)
      if (r.stay && C.departure(r.stay) <= g.time) {
        if (g.growth) Street.checkout(g, r)
        X.wear(r, r.stay)
        r.stay = null
        r.dirt = [...service.cleaningMinutes]
        g.dirty += service.linenPerRoom
        note(g, 'ห้อง ' + r.no + ' เช็กเอาต์แล้ว · รอทำความสะอาด')
      }
  }
  for (const v of [...g.guests]) {
    if (v.booked && v.arrivedAt === undefined) {
      v.arrivedAt = v.lounge?.since ?? g.time
      v.expires = v.arrivedAt + patience(v)
    }
    if (g.actors.some((a) => a.current?.guest === v.id)) continue
    if (v.expires <= g.time || v.due < d) timeOut(g, v)
    else if (v.lounge && v.lounge.readyAt === undefined) readyForCheckIn(g, v.room)
  }
  for (const v of [...g.reservations])
    if (v.due < d || (v.due === d && m >= arrivalMinute(v))) {
      v.arrivedAt = g.time
      v.expires = g.time + patience(v)
      g.reservations = g.reservations.filter((o) => o !== v)
      g.guests.unshift(v)
      X.afterWalk(g, v)
      note(g, 'แขกจองห้อง ' + v.room + ' มาถึงแล้ว')
    }
  if (g.turnaways.length) g.turnaways = g.turnaways.filter((v) => turnawayPosition(g, v) !== null)
  if (B.closed(g)) return
  if (g.time >= g.nextWalk && g.site?.night === 2 && X.inNight(g))
    g.nextWalk = g.time + arrivalSettings.nightRetry
  if (g.time >= g.nextWalk) {
    if (availability(g).full) {
      const v = guest(g)
      g.turnaways.push({ face: v.face, people: v.people, since: g.time })
    } else if (g.guests.filter((v) => !v.online).length < arrivalSettings.walkInLimit) {
      const walk = guest(g)
      g.guests.push(walk)
      X.afterWalk(g, walk)
      note(g, 'มีแขกรอที่เคาน์เตอร์')
    }
    g.nextWalk =
      g.time +
      Math.ceil(
        (arrivalSettings.walkInInterval + rand(g, arrivalSettings.walkInVariation)) /
          C.season(g).demand /
          (1 + benefits(g).walkIn / 100),
      )
    if (g.site?.night !== 1 && g.nextWalk % 1440 > arrivalSettings.walkInCutoff)
      g.nextWalk = d * 1440 + arrivalSettings.nextDayFirst
  }
  if (g.computer && g.time >= g.nextNet) {
    if (g.guests.filter((v) => v.online && !v.booked).length < arrivalSettings.onlineLimit) {
      const v = guest(g, true)
      v.eta =
        arrivalSettings.firstSlot +
        ((v.id + v.face * 3) % arrivalSettings.slotCount) * arrivalSettings.slotMinutes
      v.expires = Math.min(v.expires, d * 1440)
      g.guests.push(v)
      note(g, 'มีคำขอจองออนไลน์')
    }
    g.nextNet =
      g.time + Math.ceil(arrivalSettings.onlineInterval / C.season(g).demand / (1 + benefits(g).online / 100))
  }
}
// A logical step advances at most one hotel minute, regardless of playback speed.
export function tick(g: Game, minutes: number) {
  while (minutes > 1e-7 && !isPaused(g)) {
    const dt = Math.min(1, minutes, day(g) * 1440 - g.time)
    if (g.time + dt >= day(g) * 1440) B.beforeClose(g)
    X.eachBranch(g, (b) => step(b, dt))
    if (g.report) X.finalizeReports(g)
    X.advanceTrip(g)
    B.afterStep(g)
    minutes -= dt
  }
}
function step(g: Game, dt: number) {
  g.report = null
  const midnight = day(g) * 1440
  g.time += dt
  if (g.growth && !g.office) {
    Street.tick(g)
    Grounds.tick(g, dt)
    Terrace.tick(g)
  }
  if (g.time >= midnight) {
    endDay(g)
    return
  }
  if (g.office) return
  if (g.business?.mode === 'paused') {
    X.operations(g, dt, true)
    advanceCrew(g)
    return
  }
  const stockBefore = stock(g)
  T.teamTick(g, dt)
  X.operations(g, dt)
  arrivals(g)
  advanceCrew(g)
  seatWaitingGuests(g)
  automate(g)
  releaseWalkIns(g)
  for (const a of g.actors) {
    work(g, a, dt)
    if (g.issue) break
  }
  const after = stock(g)
  if (
    (after.linen < stockBefore.linen &&
      ((stockBefore.linen > E.lowStock && after.linen <= E.lowStock) || after.linen <= 0)) ||
    (after.kits < stockBefore.kits &&
      ((stockBefore.kits > E.lowStock && after.kits <= E.lowStock) || after.kits <= 0))
  )
    note(g, after.alerts.join(' · ') + ' · แตะบริการ')
}
