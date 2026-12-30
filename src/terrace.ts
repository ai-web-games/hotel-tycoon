import * as M from './game'
import * as Lift from './lift'
import * as Plot from './plot'
import * as Grounds from './grounds'
import { departure } from './calendar'
import { closed } from './business'
import { terrace as cfg } from '../data/scene.json'
import { movement } from '../data/rules.json'
import type { Game, Point, Room } from './game'

export type Visit = {
  room: number
  guest: number
  people: number
  floor: number
  activity: number
  start: number
  factor: number
  stage: 'up' | 'stay' | 'down'
}
export type Deck = { mode: number; next: number; visit?: Visit }
export const floor = (g: Game) => Math.max(3, ...g.rooms.map((r) => Plot.level(r.no))) + 1
export const options = () => [
  'อัตโนมัติ',
  ...cfg.activities.map((k) => M.activityNames[k as keyof typeof M.activityNames]),
  'ปิดรับแขก',
]
export const visiting = (g: Game, no: number, i: number) => {
  const v = g.deck?.visit
  return v?.room === no && i < v.people
}
const speed = movement.guest
const spot = (level: number): Point => [143, Plot.baseline(level)]
function path(g: Game, v: Visit) {
  const a = Plot.target(g, v.room),
    b = spot(v.floor)
  const [from, to] = v.stage === 'down' ? [b, a] : [a, b]
  return M.measurePath([from, ...Lift.via(from, to, v.factor, true)], v.factor)
}
const duration = (g: Game, v: Visit) => (path(g, v).length + (v.people - 1) * M.partyGap(v.people)) / speed
export function position(g: Game, v: Visit, i: number) {
  const elapsed = g.time - v.start
  if (v.stage === 'stay') {
    const activity = cfg.activities[v.activity]
    const pt: Point = [v.people === 1 ? 143 : i ? 177 : 109, Plot.baseline(v.floor)]
    return { point: Lift.project(pt), dir: i ? -1 : 1, activity }
  }
  const track = path(g, v)
  const pose = M.walkAt(track, elapsed * speed - i * M.partyGap(v.people), 1)
  if (pose.hidden) return null
  const [x, y] = Lift.project(pose.point)
  const ratio = y === Plot.baseline(v.floor) ? Math.min(1, Math.max(0, (320 - x) / 141)) : 0
  return {
    point: [x + (v.people === 1 ? 0 : (i ? 1 : -1) * ratio * 42), y] as Point,
    dir: pose.dir,
    activity: 'walking',
  }
}
function eligible(g: Game, r: Room, mode: number) {
  const guest = r.stay
  if (!guest) return
  const trip = M.trip(g, r)
  if (trip?.away || Grounds.away(g, r.no, 0)) return
  const people = M.partySize(guest) === 2 && !Grounds.away(g, r.no, 1) ? 2 : 1
  const scene = M.roomScene(g, r)
  if (scene.pose === 'sleep' || !scene.present.includes(0)) return
  const day = (M.day(g) - 1) * 1440
  const limit = Math.min(
    day + cfg.closeHour * 60 - M.dayOffset,
    day + M.sleepSchedule(g, r.no, guest).bed,
    trip?.stage === 'planned' ? trip.leave : Infinity,
    departure(guest),
  )
  const v: Visit = {
    room: r.no,
    guest: guest.id,
    people,
    floor: floor(g),
    start: g.time,
    stage: 'up',
    factor: 0,
    activity: mode ? mode - 1 : (guest.id + Math.floor(g.time / cfg.scanMinutes)) % cfg.activities.length,
  }
  // Allow enough time to walk both ways even if the lift is busy on the return.
  if (g.time + Math.ceil(duration(g, v)) * 2 + cfg.activityMinutes + 2 >= limit) return
  v.factor = Lift.reserve(g, Plot.target(g, r.no), spot(v.floor), people, speed)
  return v
}
export function invite(g: Game) {
  const deck = (g.deck ??= { mode: 0, next: 0 })
  if (deck.visit) return 'มีแขกใช้ดาดฟ้าอยู่'
  if (deck.mode > cfg.activities.length || closed(g)) return 'ยังไม่เปิดรับแขก'
  const hour = ((g.time + M.dayOffset) % 1440) / 60
  if (hour < cfg.openHour || hour >= cfg.closeHour) return 'อยู่นอกเวลาเปิดดาดฟ้า'
  const offset = Math.floor(g.time / cfg.scanMinutes) % g.rooms.length
  for (let i = 0; i < g.rooms.length; i++) {
    const v = eligible(g, g.rooms[(i + offset) % g.rooms.length], deck.mode)
    if (v) {
      deck.visit = v
      return ''
    }
  }
  return 'ยังไม่มีแขกที่ว่างพอจะขึ้นไปและกลับทัน'
}
export function tick(g: Game) {
  const deck = (g.deck ??= { mode: 0, next: 0 })
  const v = deck.visit
  if (!v) {
    if (g.time >= deck.next) {
      deck.next = g.time + cfg.scanMinutes
      if (g.rooms.some((r) => r.stay)) invite(g)
    }
    return
  }
  if (M.getRoom(g, v.room)?.stay?.id !== v.guest || v.floor !== floor(g)) {
    delete deck.visit
    return
  }
  if (g.time - v.start < (v.stage === 'stay' ? cfg.activityMinutes : duration(g, v))) return
  v.start = g.time
  if (v.stage === 'up') v.stage = 'stay'
  else if (v.stage === 'stay') {
    v.stage = 'down'
    v.factor = Lift.reserve(g, spot(v.floor), Plot.target(g, v.room), v.people, speed)
  } else {
    delete deck.visit
    deck.next = g.time + cfg.breakMinutes
  }
}
export function status(v: Visit) {
  return v.stage === 'up'
    ? 'กำลังขึ้นดาดฟ้า'
    : v.stage === 'down'
      ? 'กำลังกลับจากดาดฟ้า'
      : options()[v.activity + 1] + 'บนดาดฟ้า'
}
export const opening = cfg.openHour.toString().padStart(2, '0') + ':00 – ' + cfg.closeHour + ':00 น.'
