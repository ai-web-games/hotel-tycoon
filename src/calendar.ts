import config from '../data/calendar.json'
import { rules, economy, formatLimits, guests } from './data'
import type { Game, Guest, Room } from './game'
export { config }
export type Daily = {
  day: number
  earn: number
  spend: number
  guests: number
  work: number
  occupied: number
  rooms: number
}
export type Calendar = {
  opening: string
  location: number
  auto: boolean
  firstNight: boolean
  lateDiscount: number
  lateFlat: number
  checkoutHour: number
  days: Daily[]
  since: number
}
const dayMs = 86400000
const pad = (n: number) => String(n).padStart(2, '0')
export function today() {
  const d = new Date()
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}
// Only the opening date comes from the device. Use UTC day arithmetic without DST shifts.
export function move(iso: string, offset: number) {
  return new Date(Date.parse(iso) + dayMs * offset).toISOString().slice(0, 10)
}
export function validISO(s: string) {
  return (
    typeof s === 'string' &&
    /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    move(s, 0) === s
  )
}
export const businessDay = (g: Game) => 1 + Math.floor(g.time / 1440)
export const civilDay = (g: Game, t = g.time) => 1 + Math.floor((t + rules.clock.dayStartHour * 60) / 1440)
export const proposedOpening = (g: Game) => move(today(), 1 - civilDay(g))
export function create(opening = today(), location = 0, since = 1): Calendar {
  return {
    opening,
    location,
    since,
    days: [],
    firstNight: false,
    auto: false,
    lateDiscount: 0,
    lateFlat: 0,
    checkoutHour: config.lateCheckoutHours[0],
  }
}
export const isoDay = (g: Game, d = civilDay(g)) => move(g.calendar?.opening || '2024-01-01', d - 1)
export const weekday = (g: Game, d: number) => (new Date(isoDay(g, d)).getUTCDay() + 6) % 7
export function date(g: Game, d = civilDay(g), short = false) {
  if (!g.calendar) return 'วันที่ ' + d
  const [year, month, day] = isoDay(g, d).split('-')
  return day + '/' + month + (short ? '' : '/' + year)
}
export const location = (g: Game) => config.locations[g.calendar?.location ?? 0]
export function season(g: Game, d = civilDay(g)) {
  const region = location(g),
    iso = isoDay(g, d),
    month = +iso.slice(5, 7),
    md = month * 100 + Number(iso.slice(8))
  const f = region.festivals.find((e) =>
    e.to >= e.from ? md >= e.from && md <= e.to : md >= e.from || md <= e.to,
  )
  const profile =
    config.seasons[
      f ? 'festival' : region.high.includes(month) ? 'high' : region.low.includes(month) ? 'low' : 'normal'
    ]
  return f ? { ...profile, name: f.name } : profile
}
export const recommended = (g: Game, r: Room, d = businessDay(g)) =>
  Math.max(economy.minRate, Math.min(economy.maxRate, Math.round(r.rate * season(g, d).rate)))
export const rate = (g: Game, r: Room, d = businessDay(g)) =>
  g.calendar?.auto && !r.custom ? recommended(g, r, d) : r.rate
export const late = (g: Game, v: Guest) =>
  !v.online && civilDay(g, v.arrivedAt ?? g.time) > 1 + Math.floor((v.arrivedAt ?? g.time) / 1440)
export function offer(g: Game, r: Room, v: Guest) {
  const c = g.calendar
  if (v.booked || v.lounge) return { rate: v.rate, total: total(v), nightly: v.nightly, checkout: v.checkout }
  const prices = Array.from({ length: v.nights }, (_, i) => rate(g, r, v.due + (c?.firstNight ? 0 : i)))
  let checkout: number | undefined
  if (c && late(g, v)) {
    prices[0] = c.lateFlat || Math.max(1, Math.round((prices[0] * (100 - c.lateDiscount)) / 100))
    checkout = (c.checkoutHour * 60 - rules.clock.dayStartHour * 60 + 1440) % 1440
  }
  const sum = prices.reduce((a, b) => a + b, 0)
  return { rate: Math.ceil(sum / v.nights), total: sum, nightly: prices, checkout }
}
export function lock(g: Game, r: Room, v: Guest, fixed?: number) {
  const q = offer(g, r, v)
  v.rate = fixed ?? q.rate
  v.nightly = fixed !== undefined ? Array(v.nights).fill(fixed) : q.nightly
  v.checkout = q.checkout
}
export const total = (v: { rate: number; nights: number; nightly?: number[] }) =>
  v.nightly?.reduce((a, b) => a + b, 0) ?? v.rate * v.nights
export const departure = (v: Guest) =>
  (v.due + v.nights - 1) * 1440 + (v.checkout ?? rules.clock.checkoutMinute)
export function visitStart(v: Guest) {
  return (v.due - 1) * 1440 + (v.eta ?? guests.arrivals.defaultCheckIn)
}
export function nightlyConflict(a: Guest, b: Guest) {
  if (a.due === b.due) return true
  const [first, next] = a.due < b.due ? [a, b] : [b, a]
  return (
    first.due + first.nights > next.due ||
    (first.due + first.nights === next.due &&
      first.checkout !== undefined &&
      departure(first) > visitStart(next))
  )
}
export function snapshot(g: Game, d = businessDay(g)): Daily {
  const rooms = g.rooms.filter((r) => !r.build && (!r.layout || r.layout.type <= 2))
  const { earn, spend, guests, work } = g.daily
  return {
    day: d,
    earn,
    spend,
    guests,
    work,
    occupied: rooms.filter((r) => r.stay).length,
    rooms: rooms.length,
  }
}
export function archive(g: Game) {
  const c = g.calendar
  if (!c) return
  const day = businessDay(g) - 1
  if (c.days.at(-1)?.day !== day) c.days.push(snapshot(g, day))
}
export const periods = ['วัน', 'สัปดาห์', 'เดือน', 'ปี']
export function range(g: Game, mode: number, offset: number) {
  const n = businessDay(g),
    iso = isoDay(g, n),
    dt = new Date(iso)
  let start = n + offset,
    end = start
  if (mode === 1) {
    start = n - weekday(g, n) + 7 * offset
    end = start + 6
  }
  if (mode >= 2) {
    const month = mode === 2 ? dt.getUTCMonth() + offset : 0
    const year = dt.getUTCFullYear() + (mode === 3 ? offset : 0)
    start = n + (Date.UTC(year, month, 1) - dt.getTime()) / dayMs
    end = n + (Date.UTC(year, month + (mode === 2 ? 1 : 12), 1) - dt.getTime()) / dayMs - 1
  }
  return { start, end }
}
export function validDays(days: Daily[], max: number) {
  return (
    Array.isArray(days) &&
    days.length <= max &&
    days.every(
      (v, i) =>
        v &&
        Number.isInteger(v.day) &&
        v.day > 0 &&
        v.day <= max &&
        (!i || days[i - 1].day < v.day) &&
        [v.earn, v.spend, v.guests, v.occupied, v.rooms, v.work].every((n) => Number.isFinite(n) && n >= 0) &&
        v.occupied <= v.rooms,
    )
  )
}
export function valid(g: Game) {
  const c = g.calendar
  return (
    c === undefined ||
    !!(
      c &&
      validISO(c.opening) &&
      Number.isInteger(c.location) &&
      location(g) &&
      typeof c.auto === 'boolean' &&
      typeof c.firstNight === 'boolean' &&
      Number.isInteger(c.since) &&
      c.since > 0 &&
      c.since <= businessDay(g) &&
      Number.isInteger(c.lateDiscount) &&
      c.lateDiscount >= 0 &&
      c.lateDiscount < 100 &&
      Number.isInteger(c.checkoutHour) &&
      c.checkoutHour >= 0 &&
      c.checkoutHour < 24 &&
      Number.isInteger(c.lateFlat) &&
      c.lateFlat >= 0 &&
      c.lateFlat <= formatLimits.rate &&
      validDays(c.days, businessDay(g))
    )
  )
}
