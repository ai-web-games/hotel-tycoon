import * as M from './game'
import type { Game, Guest, Room, Point } from './game'
import * as Lift from './lift'
import { target } from './plot'
import { street as cfg } from '../data/scene.json'
import { movement } from '../data/rules.json'
import type { Layer } from './layers'

const speed = movement.guestWithBag
const door: Point = [67, 461],
  curb: Point = [67, 484]
const bay = 94
const rearDoorOffset = 42
export const taxiFor = (v: Guest, pickup = false) =>
  (v.id * 37 + v.face * 17 + (pickup ? 13 : 0)) % 100 < cfg.taxiPercent

// One continuous pavement and carriageway in world coordinates, including both wings.
export const road = `<g pointer-events="none">
<defs>
 <pattern id="paving" width="39" height="24" x="0" y="470" patternUnits="userSpaceOnUse"><rect width="39" height="24" fill="#b29374"/><rect x=".6" y=".5" width="37.8" height="22" rx="2" fill="#ead7b9"/><path d="M2 2h35" stroke="#fff1d1"/></pattern>
 <pattern id="kerb" width="46" height="6" y="493" patternUnits="userSpaceOnUse"><rect width="46" height="6" fill="#fff3d1"/><rect width="23" height="6" fill="#cf6049"/><path d="M0 5h46" stroke="#562e3a" opacity=".3"/></pattern>
 <pattern id="tar" width="94" height="24" patternUnits="userSpaceOnUse"><rect width="94" height="24" fill="#535866"/><path d="M1 9h10m8 9h5m37-15h3m13 8h9" stroke="#464b57"/><path d="M14 2h4m18 10h8m38 9h4" stroke="#666977"/></pattern>
</defs>
<path fill="url(#paving)" d="M-390 470H780v24H-390z"/>
<path fill="url(#tar)" d="M-390 493H780v56H-390z"/>
<path fill="url(#kerb)" d="M-390 493H780v6H-390z"/>
<path d="M-390 501H780" stroke="#343c49" stroke-width="4"/>
<path d="M-390 540H780" stroke="#f8d16b" stroke-width="2" stroke-dasharray="29 19"/>
<path d="M35 492h64l-6 8H41Z" fill="#dec49d"/><path d="M43 496h48" stroke="#f0b24a" stroke-width="4" stroke-dasharray="3 2"/>
<path d="M46 505h42m-42 10h42m-42 10h42m-42 10h42m-42 10h42" stroke="#efe9d5" stroke-width="6" opacity=".85"/>
</g>`
const wheel =
  '<circle r="10" fill="#242e3d" stroke="#283240" stroke-width="2"/><circle r="6" fill="#c6d8da"/><circle r="3" fill="#57737d"/>'
const cab = `<g class="taxi"><ellipse cx="0" cy="0" rx="59" ry="5" fill="#222d3f80"/>
<path d="M-54-9v-15q0-5 13-7l13-14q4-3 10-3h28q9 0 24 18l17 4q5 2 5 9v8Z" fill="#ffc43b" stroke="#644428" stroke-width="2"/>
<path d="M-34-30l10-12h12v12zm27 0v-12H9q7 0 18 12Z" fill="#235962"/>
<path d="M-30-32l8-9h7l-6 9zm25 0v-9h12l-7 9Z" fill="#80cfda"/>
<path d="M-54-25h109v16H-54Z" fill="#138271"/><path d="M-53-25H54" stroke="#fff3a1" stroke-width="2"/>
<path d="M-9-25v15m-9-11h5m9 0h5" stroke="#164d51" stroke-width="2"/>
<path d="M-56-11h9m92 0h13" stroke="#dbe1dc" stroke-width="4" stroke-linecap="round"/>
<rect x="46" y="-24" width="10" height="6" rx="2" fill="#fff4c8"/><rect x="-54" y="-25" width="6" height="8" rx="2" fill="#ff6756"/>
<rect x="-18" y="-59" width="28" height="12" rx="3" fill="#fff6d6" stroke="#774738"/><text x="-4" y="-50" text-anchor="middle" font-weight="800" font-size="10" fill="#133e43">TAXI</text>
<g transform="translate(-33 -9)">${wheel}</g><g transform="translate(33 -9)">${wheel}</g></g>`

export type Pickup = {
  id: number
  face: number
  people: number
  start: number
  from: Point
  factor: number
  taxi: boolean
  stop: number
}
function exitPath(p: Pickup) {
  const dest: Point = [p.taxi ? p.stop : cfg.pedestrianStartX, curb[1]]
  return M.measurePath([p.from, ...Lift.via(p.from, door, p.factor, true), curb, dest], p.factor)
}
const cached = new WeakMap<Pickup, ReturnType<typeof exitPath>>()
function route(p: Pickup) {
  let value = cached.get(p)
  if (!value) cached.set(p, (value = exitPath(p)))
  return value
}
const boardAt = (p: Pickup) => p.start + (route(p).length + (p.people - 1) * M.partyGap(p.people)) / speed
export function checkout(g: Game, r: Room) {
  const v = r.stay!,
    from = target(g, r.no)
  const line = (g.pickups ??= [])
  // Never park two pickups in the same bay during the checkout rush.
  const space = [bay, bay + 110, bay + 220].find((x) => !line.some((item) => item.taxi && item.stop === x))
  const taxi = space !== undefined && taxiFor(v, true)
  const stop = space ?? bay
  const p: Pickup = {
    id: v.id,
    face: v.face,
    people: M.partySize(v),
    start: g.time,
    from,
    factor: Lift.reserve(g, from, door, M.partySize(v), speed),
    taxi,
    stop,
  }
  line.push(p)
}
export function tick(g: Game) {
  if (g.pickups?.length)
    g.pickups = g.pickups.filter((p) => g.time < boardAt(p) + (p.taxi ? cfg.boarding + cfg.driveAway : 0))
}
export function leaving(g: Game, p: Pickup, i: number) {
  const d = (g.time - p.start) * speed - i * M.partyGap(p.people)
  const path = route(p)
  if (d >= path.length) return null
  const a = M.walkAt(path, d, 1)
  if (a.hidden) return null
  return { point: Lift.project(a.point), dir: a.dir }
}
const approach = (taxi: boolean) =>
  M.measurePath([[taxi ? bay : cfg.pedestrianStartX, 484], curb, door, [153, 461]])
const arrivalPaths = [approach(false), approach(true)]
export const arrivalMinutes = (v: Guest) =>
  (taxiFor(v) ? cfg.approach : 0) + arrivalPaths[Number(taxiFor(v))].length / speed
export function entering(g: Game, v: Guest, i = 0) {
  if (v.arrivedAt === undefined || (v.online && !v.booked)) return undefined
  const taxi = taxiFor(v)
  const path = arrivalPaths[Number(taxi)]
  const gap = i * Math.min(20, 92 / M.partySize(v))
  const d = (g.time - v.arrivedAt - (taxi ? cfg.approach : 0)) * speed - gap
  if (d < 0) return null
  return d >= path.length - gap ? undefined : M.walkAt(path, d, 1)
}
export function traffic(g: Game) {
  const parts: Layer[] = []
  function vehicle(key: string, dt: number, x: number, wait = cfg.boarding) {
    if (dt < -cfg.approach || dt >= wait + cfg.driveAway) return
    x += rearDoorOffset
    const px =
      dt < 0
        ? x - (x + 460) * (dt / cfg.approach) ** 2
        : x + (850 - x) * (Math.max(0, dt - wait) / cfg.driveAway) ** 2
    parts.push({ key, art: cab, transform: 'translate(' + px.toFixed(1) + ' 534) scale(.87)' })
  }
  for (const v of g.guests)
    if (v.arrivedAt !== undefined && (!v.online || v.booked) && taxiFor(v))
      vehicle('drop-' + v.id, g.time - v.arrivedAt - cfg.approach, bay)
  for (const p of g.pickups ?? [])
    if (p.taxi) {
      const span = ((p.people - 1) * M.partyGap(p.people)) / speed
      vehicle('pickup-' + p.id, g.time - boardAt(p) + span, p.stop, cfg.boarding + span)
    }
  return parts
}
