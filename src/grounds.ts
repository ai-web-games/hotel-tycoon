import * as A from './amenities'
import { markup, type Layer } from './layers'
import cfg from '../data/grounds.json'
import * as M from './game'
import { visiting } from './terrace'
import * as Lift from './lift'
import * as Plot from './plot'
import type { Game } from './game'
import { closed } from './business'
import { departure, weekday } from './calendar'
import { floorNo, repairing, ready, rentable } from './world'
import { resting } from './team'
import { drawPerson, nameRandom, fullName } from './identity'

const { services, roles, lifts, plotsPerSide: plots } = cfg
type Side = 'left' | 'right'
type Visit = {
  room: number
  guest: number
  member: number
  face: number
  fee: number
  start: number
  slot: number
  remaining: number
  returning?: number
  door?: M.Point
  outward?: number
  inward?: number
}
type Host = { key: number; role: number; since: number }
type Venue = {
  level?: number
  kind: number
  side: Side
  plot: number
  enabled: boolean
  open: number
  close: number
  access: number
  outsiders: boolean
  fee: number
  hosts: Host[]
  stock: number
  served: number
  revenue: number
  visits: Visit[]
}
type Worker = {
  id: number
  role: number
  twoShift?: boolean
  shift: number
  off: number
  paid: number
  candidate: number
  until: number
  help: boolean
  prepaid: boolean
}
type Change = 'upgrade' | 'demolish'
type Order = { change?: Change; kind: number; side: Side; plot: number; remaining: number }
export type Grounds = {
  venues: Venue[]
  lift: number
  orders: Order[]
  roster: Worker[]
  scan: number
  billed: number
  serial: number
}

const initial = (g: Game): Grounds => ({
  venues: [],
  lift: 0,
  orders: [],
  roster: [],
  serial: 0,
  scan: -1,
  billed: M.day(g),
})
function venue(kind: number, side: Side, plot: number): Venue {
  const c = services[kind]
  return {
    kind,
    level: 1,
    side,
    plot,
    enabled: true,
    open: c.open,
    close: c.close,
    fee: c.fee,
    hosts: [],
    access: 0,
    outsiders: false,
    stock: c.stock ? cfg.pack : 0,
    served: 0,
    revenue: 0,
    visits: [],
  }
}
export function install(g: Game, kinds: number[], lift = 0) {
  g.grounds = {
    ...initial(g),
    lift,
    venues: kinds.map((k, i) => venue(k, i % 2 ? 'right' : 'left', Math.floor(i / 2))),
  }
}
export const liftLevel = (g: Game) => g.grounds?.lift ?? 0
export const liftStats = (g: Game) => lifts[liftLevel(g) - 1] ?? { speed: 0, capacity: 0 }
const rank = (v: Venue) => v.level ?? 1
const capacity = (v: Venue, level = rank(v)) =>
  services[v.kind].capacity + (cfg.upgrades[level - 2]?.addedCapacity ?? 0)
const pacePercent = (v: Venue, level = rank(v)) => cfg.upgrades[level - 2]?.speedPercent ?? 100
const priceOf = (k: number, percent: number) => Math.ceil((services[k].price * percent) / 100)
const changing = (s: Grounds, v: Venue) => s.orders.some((o) => o.kind === v.kind)
export function value(g: Game) {
  const s = g.grounds
  if (!s) return 0
  return Math.floor(
    cfg.resale *
      (s.venues.reduce(
        (a, v) =>
          a +
          services[v.kind].price +
          cfg.upgrades.slice(0, rank(v) - 1).reduce((total, u) => total + priceOf(v.kind, u.costPercent), 0),
        0,
      ) +
        lifts.slice(0, s.lift).reduce((a, l) => a + l.price, 0)),
  )
}
export const away = (g: Game, room: number, member: number) =>
  visiting(g, room, member) ||
  !!g.grounds?.venues.some((v) => v.visits.some((t) => t.room === room && t.member === member))

// Worker keys below zero belong to this branch's service roster. Nonnegative keys
// refer to the existing hotel team, so a helper cannot cover two counters.
const onShift = (g: Game, w: Worker) => {
  if (w.until) return w.until > g.time ? 1 : 0
  const t = g.time + M.dayOffset - (w.twoShift ? cfg.shifts : cfg.legacyShifts)[w.shift] * 60
  const day = Math.floor(t / 1440) + 1
  return ((t % 1440) + 1440) % 1440 < (w.twoShift ? cfg.shiftHours : cfg.legacyShiftHours) * 60 &&
    weekday(g, day) !== w.off
    ? day + 1
    : 0
}
const wage = (w: Worker) => roles[w.role].wage + w.candidate * 30
const workerName = (g: Game, id: number, candidate = 0) => {
  const seed = parseInt(g.uid.slice(0, 8), 16) ^ Math.imul(g.branch ?? 1, 0x9e3779b9) ^ (117 * id + candidate)
  return fullName(drawPerson(nameRandom(seed), 0.08))
}
const inHours = (v: Venue, time: number) => {
  const hour = Math.floor((time + M.dayOffset) / 60) % 24
  return v.open < v.close ? hour >= v.open && hour < v.close : hour >= v.open || hour < v.close
}
const waiting = (v: Venue) => v.visits.filter((t) => t.returning === undefined)
const active = (v: Venue) => waiting(v).filter((t) => t.remaining < services[v.kind].duration)
const offsite = (g: Game, v: Venue, key: number) =>
  g.grounds!.venues.some((o) => o !== v && o.hosts.some((h) => h.key === key))
function teamFor(g: Game, v: Venue): Host[] {
  const pool = g.grounds!.roster.filter((w) => onShift(g, w) && !offsite(g, v, -w.id))
  const found: Host[] = []
  // Select qualified primary employees before trying a second skill or the owner.
  const add = (role: number, key: number) => {
    found.push(v.hosts.find((h) => h.key === key && h.role === role) ?? { key, role, since: g.time })
  }
  const missing = services[v.kind].roles.filter((role) => {
    const primary = pool.filter((w) => w.role === role)
    for (const w of primary) add(role, -w.id)
    return !primary.length
  })
  for (const role of missing) {
    const helper = pool.find(
      (w) => w.help && w.candidate && roles[w.role].secondary === role && !found.some((h) => h.key === -w.id),
    )
    if (helper) {
      add(role, -helper.id)
      continue
    }
    // Desk-trained employees can serve tables or operate the retail checkout.
    const core = g.actors.find(
      (a) =>
        a.role &&
        [2, 6].includes(role) &&
        !M.jobs(a).length &&
        !a.path.length &&
        ready(g, a, 2) &&
        !resting(g, a) &&
        !offsite(g, v, M.workerId(a)),
    )
    if (core) add(role, M.workerId(core))
    else if (
      !found.some((h) => !h.key) &&
      !offsite(g, v, 0) &&
      M.autoOwnerAvailable(g, 1) &&
      !g.actors[0].path.length &&
      !resting(g, g.actors[0]) &&
      !repairing(g, g.actors[0])
    )
      add(role, 0)
  }
  return found
}
function staffed(v: Venue, team: Host[]) {
  return services[v.kind].roles.every((role) => team.some((h) => h.role === role))
}
export function problems(g: Game): string[] {
  if (closed(g) || !g.grounds) return []
  const messages: string[] = []
  for (const v of g.grounds.venues) {
    const c = services[v.kind]
    if (!v.enabled || changing(g.grounds, v)) continue
    if (c.stock && !v.stock) messages.push('บริการ · ' + c.title + ' รอเติม' + c.supply)
    else if (
      v.visits.some((t) => t.returning === undefined && arrival(v, t) <= g.time) &&
      !staffed(v, v.hosts)
    )
      messages.push('บริการ · ' + c.title + ' ขาดคนเข้าเวร')
  }
  return messages
}
export function coverage(g: Game): number[] {
  return g.grounds?.venues.flatMap((v) => v.hosts.filter((h) => h.key >= 0).map((h) => h.key)) ?? []
}

// Both renderers and the service clock use this one polyline, measured in scene pixels.
// Point zero is in the lobby. The edge joins the central path in either wing.
function plotPoint(plot: number) {
  const rows = Math.ceil(plots / 2)
  return [
    195 + (plot % 2 ? 1 : -1) * (cfg.plotWidth / 2 + 14),
    414 - (rows - 1 - Math.floor(plot / 2)) * (cfg.plotHeight + 14),
  ]
}
function route(v: Venue, outside = false) {
  const [x, y] = plotPoint(v.plot)
  const edge = v.side === 'left' ? 390 : 0
  return [
    [outside ? 390 - edge : edge, 484],
    [195, 484],
    [195, y],
    [x, y],
  ]
}
const lobbyDistance = (v: Venue) => 128 + 23 + (v.side === 'left' ? 67 : 390 - 67)
function travel(v: Venue, outside = false) {
  const points = route(v, outside)
  return (
    ((outside ? 0 : lobbyDistance(v)) +
      points
        .slice(1)
        .reduce((sum, p, i) => sum + Math.abs(p[0] - points[i][0]) + Math.abs(p[1] - points[i][1]), 0)) /
    cfg.walkSpeed
  )
}
const foyer: M.Point = [195, 461]
function indoors(t: Visit, returning = false) {
  const lift = returning ? t.inward : t.outward
  const points = t.door ? [t.door, ...Lift.via(t.door, foyer, lift, true)] : []
  const lengths = points.slice(1).map(([x, y], i) => {
    const [a, b] = points[i]
    return Math.hypot(x - a, y - b) / (lift && a === Lift.shaft && x === a ? lift : 1)
  })
  return { points, lengths, distance: lengths.reduce((a, b) => a + b, 0) }
}
function arrival(v: Venue, t: Visit) {
  return t.start + travel(v, !t.room) + indoors(t).distance / cfg.walkSpeed
}
function sendBack(g: Game, v: Venue, t: Visit) {
  t.returning = g.time
  if (t.door) t.inward = Lift.reserve(g, foyer, t.door, 1, cfg.walkSpeed, travel(v))
}
function roomFor(g: Game, v: Venue) {
  const c = services[v.kind],
    n = waiting(v).length
  return n < capacity(v) + c.queue && (!c.stock || v.stock > n)
}
function schedule(g: Game, v: Venue, scan: number) {
  if (!v.enabled || changing(g.grounds!, v) || !inHours(v, g.time) || !roomFor(g, v)) return
  const c = services[v.kind],
    hour = Math.floor((g.time + M.dayOffset) / 60) % 24
  if (v.kind === 1 && ![6, 7, 8, 9, 11, 12, 13, 17, 18, 19, 20].includes(hour)) return
  const hosts = teamFor(g, v)
  if (!staffed(v, hosts)) return
  function invite(room: number, guest: number, member: number, face: number, end: number) {
    const t: Visit = {
      room,
      guest,
      member,
      face,
      start: g.time,
      slot: 0,
      remaining: c.duration,
      fee: room && v.access ? 0 : v.fee,
    }
    if (t.fee > c.fee && (scan * 37 + guest * 13 + member * 7) % t.fee >= c.fee) return
    if (room) t.door = Plot.target(g, room)
    let earliest = arrival(v, t)
    for (const role of c.roles) {
      const onSite = Math.min(...hosts.filter((h) => h.role === role).map((h) => h.since + travel(v)))
      earliest = Math.max(earliest, onSite)
    }
    if (c.slots) {
      t.slot = Math.ceil(earliest / c.slots) * c.slots
      if (v.kind === 4) {
        const reserved = waiting(v)
        while (reserved.filter((other) => other.slot === t.slot).length >= capacity(v)) t.slot += c.slots
      }
      if (!inHours(v, t.slot)) return
    }
    if (
      Math.max(earliest, t.slot) +
        (c.duration * 100) / pacePercent(v) +
        travel(v) +
        indoors(t).distance / cfg.walkSpeed >=
      end
    )
      return
    if (t.door) t.outward = Lift.reserve(g, t.door, foyer, 1, cfg.walkSpeed)
    v.hosts = hosts
    v.visits.push(t)
  }
  for (const r of g.rooms) {
    const p = r.stay
    if (!p || hour < 6 || hour >= 23) continue
    for (let i = 0; i < p.people && roomFor(g, v); i++) {
      if ((scan + p.id + i * 3) % 5 || away(g, r.no, i)) continue
      const trip = M.trip(g, r, i)
      if (trip?.away) continue
      const face =
        i === 0 ? p.face : (p.face + (i === 1 ? (p.face % 3 === 2 ? 5 : 1) : 2 + i)) % M.names.length
      invite(r.no, p.id, i, face, Math.min(departure(p), trip?.stage === 'planned' ? trip.leave : Infinity))
    }
  }
  if (roomFor(g, v) && v.outsiders && (scan + v.kind) % A.outsiderEvery(v.kind) === 0)
    invite(0, 0, 0, (scan + v.kind) % M.names.length, Infinity)
}
function progress(g: Game, v: Venue, dt: number) {
  const c = services[v.kind]
  v.visits = v.visits.filter(
    (t) =>
      (t.returning === undefined ||
        g.time < t.returning + travel(v, !t.room) + indoors(t, true).distance / cfg.walkSpeed) &&
      (!t.room ||
        g.rooms.some((r) => r.no === t.room && r.stay?.id === t.guest && departure(r.stay) > g.time)),
  )
  if (!waiting(v).length) {
    v.hosts = []
    return
  }
  v.hosts = teamFor(g, v)
  // A relief worker starts travelling at shift start. The incumbent can keep
  // serving until the next worker reaches the counter during the overlap.
  const present = v.hosts.filter((h) => g.time >= h.since + travel(v))
  const covered = staffed(v, present)
  const pace =
    ((present.length > c.roles.length && [1, 2, 5].includes(v.kind) ? 1.25 : 1) * pacePercent(v)) / 100
  const busy = active(v)
  let places = capacity(v) - busy.length
  for (const t of waiting(v)) {
    if (g.time < arrival(v, t)) continue
    if (!covered || t.slot > g.time || (!busy.includes(t) && places <= 0)) {
      if (g.time > Math.max(t.slot, arrival(v, t)) + 120) sendBack(g, v, t)
      continue
    }
    if (!busy.includes(t)) {
      if (v.kind === 6 && busy.length && busy[0].slot !== t.slot) continue
      places--
    }
    t.remaining = Math.max(0, t.remaining - dt * pace)
    if (t.remaining) continue
    // The persisted return leg is also the receipt. Restoring a save cannot sell twice.
    sendBack(g, v, t)
    if (c.stock) v.stock--
    if (t.fee) M.money(g, c.title + (t.room ? ' · ห้อง ' + t.room : ' · ลูกค้าภายนอก'), t.fee)
    v.revenue += t.fee
    v.served++
  }
  if (!waiting(v).length) v.hosts = []
}
export function upkeep(g: Game) {
  const s = g.grounds
  return s
    ? (lifts[s.lift - 1]?.upkeep ?? 0) + s.venues.reduce((sum, v) => sum + services[v.kind].upkeep, 0)
    : 0
}
export function tick(g: Game, dt: number) {
  const s = g.grounds
  if (!s || g.office || dt <= 0 || g.paused) return
  if (s.billed < M.day(g)) {
    const cost = upkeep(g)
    if (cost) M.money(g, 'ค่าดูแลลิฟต์และพื้นที่บริการ', -cost, M.day(g) - 1)
    s.billed = M.day(g)
  }
  // Already paid contractors finish their FIFO queue even while the hotel is closing.
  let available = s.orders.length ? M.contractorMinutes(g.time - dt, g.time) : 0
  while (s.orders.length && available > 0) {
    const order = s.orders[0]
    const used = Math.min(available, order.remaining)
    order.remaining -= used
    available -= used
    if (order.remaining > 1e-7) break
    s.orders.shift()
    if (order.kind < 0) {
      s.lift++
      M.note(g, 'ติดตั้งลิฟต์ระดับ ' + s.lift + ' แล้ว')
    } else {
      const name = services[order.kind].title
      if (order.change === 'demolish') {
        s.venues = s.venues.filter((v) => v.kind !== order.kind)
        M.note(g, 'รื้อ' + name + ' แล้ว · สร้างบริการใหม่ได้')
      } else if (order.change === 'upgrade') {
        const v = at(s, order.kind)!
        v.level = rank(v) + 1
        M.note(g, name + ' พร้อมใช้ระดับ ' + v.level)
      } else {
        s.venues.push(venue(order.kind, order.side, order.plot))
        M.note(g, name + ' พร้อมเปิด · ตั้งราคาและจ้างทีมได้แล้ว')
      }
    }
  }
  s.roster = s.roster.filter((w) => !w.until || w.until > g.time)
  if (closed(g)) {
    for (const v of s.venues) {
      v.visits = []
      v.hosts = []
    }
    return
  }
  for (const w of s.roster) {
    const shift = onShift(g, w)
    if (shift && !w.until && shift > w.paid) {
      if (!w.prepaid)
        M.money(g, 'ค่าแรง ' + roles[w.role].title + ' · ' + workerName(g, w.id, w.candidate), -wage(w))
      w.prepaid = false
      w.paid = shift
    }
  }
  for (const v of s.venues) if (v.visits.length) progress(g, v, dt)
  const scan = Math.floor(g.time / cfg.demandInterval)
  if (scan === s.scan) return
  s.scan = scan
  for (let i = 0; i < s.venues.length; i++) schedule(g, s.venues[(scan + i) % s.venues.length], scan)
}

const int = (n: number, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max
const minutes = (n: number) => Number.isFinite(n) && n >= 0
const wing = (s: string): s is Side => s === 'left' || s === 'right'
const validPlot = (side: string, plot: number) => wing(side) && int(plot, plots - 1)
const unlocked = (s: Grounds, role: number) => s.venues.some((v) => services[v.kind].roles.includes(role))
const unique = (keys: (number | string)[]) => new Set(keys).size === keys.length
export function valid(g: Game): boolean {
  const s = g.grounds
  if (s === undefined) return true
  if (
    !s ||
    !int(s.serial) ||
    !int(s.lift, lifts.length) ||
    !int(s.scan + 1) ||
    !int(s.billed) ||
    !Array.isArray(s.venues) ||
    !Array.isArray(s.orders) ||
    !Array.isArray(s.roster)
  )
    return false
  const all = [...s.venues, ...s.orders.filter((o) => !o?.change)]
  if (
    all.some((v) => !v || !int(v.kind + 1, services.length) || !validPlot(v.side, v.plot)) ||
    !unique(all.map((v) => v.kind)) ||
    !unique(all.filter((v) => v.kind >= 0).map((v) => v.side + v.plot))
  )
    return false
  if (
    !unique(s.orders.map((o) => o.kind)) ||
    s.orders.some((o) => {
      if (!minutes(o.remaining) || !o.remaining) return true
      if (o.change !== undefined) {
        const v = at(s, o.kind)
        if (!v || !Array.isArray(v.visits) || v.visits.length || v.side !== o.side || v.plot !== o.plot)
          return true
        if (o.change === 'demolish')
          return (
            o.remaining > cfg.demolition.minutes ||
            s.roster.some((w) => services[v.kind].roles.includes(w?.role))
          )
        return o.change !== 'upgrade' || o.remaining > (cfg.upgrades[rank(v) - 1]?.minutes ?? 0)
      }
      return o.remaining > (o.kind < 0 ? (lifts[s.lift]?.minutes ?? 0) : services[o.kind].minutes)
    })
  )
    return false
  for (const v of s.venues) {
    const c = services[v.kind]
    if (
      !c ||
      (v.level !== undefined && (!int(v.level, cfg.upgrades.length + 1) || v.level < 1)) ||
      !int(v.fee, cfg.maxPrice) ||
      v.fee < cfg.step ||
      !int(v.open, 23) ||
      !int(v.close, 23) ||
      !int(v.access, 2) ||
      !int(v.stock, 999) ||
      !int(v.revenue) ||
      !int(v.served) ||
      typeof v.enabled !== 'boolean' ||
      typeof v.outsiders !== 'boolean' ||
      !Array.isArray(v.visits) ||
      !Array.isArray(v.hosts) ||
      v.hosts.some(
        (h) => !h || !c.roles.includes(h.role) || !Number.isSafeInteger(h.key) || !minutes(h.since),
      ) ||
      v.hosts.length > s.roster.length + g.actors.length
    )
      return false
    for (const t of v.visits) {
      if (
        !t ||
        !int(t.room) ||
        !int(t.guest) ||
        !int(t.member) ||
        !int(t.face, M.names.length - 1) ||
        !int(t.fee, cfg.maxPrice) ||
        !minutes(t.start) ||
        !minutes(t.slot) ||
        !minutes(t.remaining) ||
        t.remaining > c.duration ||
        (t.returning !== undefined ? !minutes(t.returning) : !t.remaining)
      )
        return false
      if (
        t.room &&
        !g.rooms.some((r) => r.no === t.room && r.stay?.id === t.guest && r.stay.people > t.member)
      )
        return false
      if (t.room) {
        const [x, y] = Plot.target(g, t.room)
        if (!Array.isArray(t.door) || t.door[0] !== x || t.door[1] !== y) return false
      } else if (t.door !== undefined) return false
      for (const speed of [t.inward, t.outward])
        if (speed !== undefined && !(speed === 0 || (minutes(speed) && speed >= 1 && speed <= 100)))
          return false
    }
    if (waiting(v).length > capacity(v) + c.queue || (c.stock && waiting(v).length > v.stock)) return false
  }
  return (
    unique(s.venues.flatMap((v) => v.visits.filter((t) => t.room).map((t) => t.room + ':' + t.member))) &&
    unique(s.venues.flatMap((v) => v.hosts.map((h) => h.key))) &&
    s.roster.every(
      (w) =>
        w &&
        int(w.id, s.serial) &&
        w.id > 0 &&
        unlocked(s, w.role) &&
        int(w.off + 1, 7) &&
        (w.twoShift === undefined || typeof w.twoShift === 'boolean') &&
        int(w.shift, (w.twoShift ? cfg.shifts : cfg.legacyShifts).length - 1) &&
        int(w.paid) &&
        int(w.candidate, 1) &&
        minutes(w.until) &&
        typeof w.help === 'boolean' &&
        typeof w.prepaid === 'boolean',
    ) &&
    unique(s.roster.map((w) => w.id))
  )
}

const money = (n: number) => '฿' + M.price(n)
const where = (s: string, i: number) => (s === 'left' ? 'ฝั่งซ้าย ' : 'ฝั่งขวา ') + (i + 1)
const level = (g: Game) =>
  Math.max(
    1,
    Math.min(3, Math.floor((g.rooms.filter(rentable).length + (g.grounds?.venues.length ?? 0)) / 2)),
  )
const prefix = 'grounds:'
const target = (k: number) => (k < 0 ? 'lift' : 'service:' + k)
const taken = (s: Grounds, side: string, i: number) =>
  [...s.orders, ...s.venues].find((v) => v.kind >= 0 && v.side === side && v.plot === i)
const at = (s: Grounds, k: number) => s.venues.find((v) => v.kind === k)
const error = (error: string) => ({ error })
const go = (page: string) => ({ page: prefix + page })
const opOf = (cmd: string) => (cmd.startsWith(prefix) ? cmd.slice(prefix.length) : cmd).split(':')
function cannotPay(g: Game, amount: number) {
  if (amount > g.money) return 'เงินกองกลางขาด ' + money(amount - g.money)
  if (amount > M.budgetLeft(g)) return 'เกินงบสาขา · ปรับวงเงินในเมนูบริหารหรือรอวันถัดไป'
  return ''
}
const startPage = [
  'home',
  'details',
  'upgrade',
  'demolish',
  'plot',
  'build',
  'lift',
  'service',
  'team',
  'post',
  'resume',
  'interview',
  'worker',
  'release',
  'hours',
]
function blockedChange(s: Grounds, v: Venue, kind: Change) {
  if (changing(s, v)) return 'มีงานช่างในแปลงนี้แล้ว'
  if (kind === 'demolish' && s.roster.some((w) => services[v.kind].roles.includes(w.role)))
    return 'จัดการพนักงานประจำก่อนทุบ และรอให้กะชั่วคราวสิ้นสุด'
  if (v.visits.length) return 'พักรับคิวแล้วรอให้ลูกค้าออกจากพื้นที่ก่อน'
  if (kind === 'upgrade' && !cfg.upgrades[rank(v) - 1]) return 'อัปเกรดเต็มระดับแล้ว'
  return ''
}
export function act(g: Game, cmd: string): { error?: string; page?: string } {
  const [op, raw, p, q, r] = opOf(cmd)
  const k = Number(raw),
    a = Number(p),
    b = Number(q),
    candidate = Number(r)
  if (g.office) return error('เลือกโรงแรมที่เปิดกิจการก่อน')
  if (startPage.includes(op)) return go(opOf(cmd).join(':'))
  if (closed(g)) return error('สาขาปิดอยู่ · เปิดกิจการก่อนจัดการพื้นที่บริการ')
  const s = g.grounds ?? initial(g)
  if (op === 'confirm') {
    const lift = k === -1
    if (
      (!lift && (!int(k, services.length - 1) || !wing(p) || !validPlot(p, b) || taken(s, p, b))) ||
      s.orders.some((o) => o.kind === k) ||
      at(s, k)
    )
      return error('พื้นที่หรือบริการนี้ถูกจองแล้ว')
    if (!lift && level(g) < services[k].level) return error('เพิ่มห้องพักหรือบริการให้ถึงระดับที่กำหนดก่อน')
    if (lift && a !== s.lift) return error('ระดับลิฟต์เปลี่ยนแล้ว · ตรวจราคาอีกครั้ง')
    const c = lift ? lifts[s.lift] : services[k]
    if (!c) return error('ลิฟต์เต็มระดับแล้ว')
    const reason = cannotPay(g, c.price)
    if (reason) return error(reason)
    M.money(g, lift ? 'ติดตั้งลิฟต์ระดับ ' + (s.lift + 1) : 'สร้าง' + services[k].title, -c.price)
    s.orders.push({ kind: k, side: p === 'right' ? p : 'left', plot: lift ? 0 : b, remaining: c.minutes })
    g.grounds = s
    return go(target(k))
  }
  const v = at(s, k)
  if (!v) return error('รอช่างก่อสร้างให้เสร็จก่อน')
  const c = services[k]
  if (changing(s, v)) return error('รอช่างทำงานให้เสร็จก่อน')
  if (op === 'authorize' && (p === 'upgrade' || p === 'demolish')) {
    if (b !== rank(v)) return error('ระดับเปลี่ยนแล้ว · ตรวจราคาอีกครั้ง')
    const reason = blockedChange(s, v, p)
    if (reason) return error(reason)
    const change = p === 'upgrade' ? cfg.upgrades[rank(v) - 1] : cfg.demolition
    const cost = priceOf(k, change.costPercent)
    const budget = cannotPay(g, cost)
    if (budget) return error(budget)
    M.money(g, (p === 'upgrade' ? 'อัปเกรด' : 'ทุบ') + c.title, -cost)
    s.orders.push({ kind: k, side: v.side, plot: v.plot, change: p, remaining: change.minutes })
    return go(target(k))
  }
  if (op === 'stock' && c.stock) {
    if (v.stock + cfg.pack > 999) return error('คลังเต็ม')
    const cost = cfg.pack * c.stock,
      reason = cannotPay(g, cost)
    if (reason) return error(reason)
    M.money(g, c.supply + ' · ' + c.title, -cost)
    v.stock += cfg.pack
  } else if (op === 'toggle') v.enabled = !v.enabled
  else if (op === 'outside') v.outsiders = !v.outsiders
  else if (op === 'fee' && [1, -1].includes(a))
    v.fee = Math.max(cfg.step, Math.min(cfg.maxPrice, v.fee + a * cfg.step))
  else if (op === 'access' && int(a, 2)) v.access = a
  else if ((op === 'open' || op === 'close') && [1, -1].includes(a)) {
    v[op] = (v[op] + a + 24) % 24
    return go('hours:' + k)
  } else if (op === 'hire' || op === 'temp') {
    const temp = op === 'temp'
    if (!c.roles.includes(a) || (!temp && (!int(b, cfg.shifts.length - 1) || !int(candidate, 1))))
      return error('ตรวจสอบตำแหน่งและกะอีกครั้ง')
    if (
      s.roster.some(
        (w) => w.role === a && (temp ? w.until > g.time : !w.until && w.twoShift && w.shift === b),
      )
    )
      return error('มีคนประจำกะนี้แล้ว · แตะชื่อเพื่อจัดเวร')
    const w: Worker = {
      id: s.serial + 1,
      role: a,
      shift: temp ? 0 : b,
      twoShift: true,
      off: -1,
      paid: 0,
      candidate: temp ? 0 : candidate,
      until: temp ? g.time + cfg.temporaryHours * 60 : 0,
      help: !temp && candidate > 0,
      prepaid: !temp,
    }
    const amount = temp ? cfg.temporaryPay : wage(w),
      reason = cannotPay(g, amount)
    if (reason) return error(reason)
    M.money(g, (temp ? 'จ้างชั่วคราว ' : 'ค่าแรงกะแรก ') + roles[a].title, -amount)
    s.serial++
    s.roster.push(w)
    return go('team:' + k)
  } else {
    const w = s.roster.find((w) => w.id === a && c.roles.includes(w.role))
    if (!w || w.until) return error('ไม่พบพนักงานประจำในตำแหน่งนี้')
    if (op === 'fire') {
      s.roster = s.roster.filter((o) => o !== w)
      for (const place of s.venues) place.hosts = place.hosts.filter((h) => h.key !== -w.id)
      return go('team:' + k)
    }
    if (op === 'shift' && int(b, cfg.shifts.length - 1)) {
      if (
        s.roster.some(
          (other) =>
            other !== w && other.role === w.role && other.twoShift && !other.until && other.shift === b,
        )
      )
        return error('มีคนประจำกะนี้แล้ว')
      w.shift = b
      w.twoShift = true
    } else if (op === 'off' && int(b + 1, 7)) w.off = b
    else if (op === 'help' && w.candidate) w.help = !w.help
    else return error('ตรวจสอบเวรอีกครั้ง')
    return go('worker:' + k + ':' + a)
  }
  return go('details:' + k)
}
let person: typeof import('./art').person = () => ''
export function setPerson(draw: typeof person) {
  const cache = new Map<string, string>()
  person = (...args) => {
    const key = args.join(',')
    let art = cache.get(key)
    if (art === undefined) cache.set(key, (art = draw(...args)))
    return art
  }
  drawings.clear()
}

const btn = (text: string, cmd: string, cls = '', disabled = false) =>
  `<button class="${cls}" data-act="grounds:${cmd}"${disabled ? ' disabled' : ''}>${text}</button>`
const stat = (label: string, val: string | number) =>
  `<div class="stat"><span>${label}</span><b>${val}</b></div>`
const group = (html: string) => '<div class="grounds-actions">' + html + '</div>'
const hourText = (h: number) => M.two(h) + ':00'
const rangeText = (v: Venue) =>
  v.open === v.close ? '24 ชั่วโมง' : hourText(v.open) + '–' + hourText(v.close)
const shiftText = (n: number) =>
  hourText(cfg.shifts[n]) + '–' + hourText((cfg.shifts[n] + cfg.shiftHours) % 24)
const back = (page = 'home', title = 'พื้นที่และอาคาร') => btn('‹ ' + title, page, 'plain')
const crew = (k: number) => services[k].roles.map((i) => roles[i].title).join(' + ')
const totalTime = (s: Grounds) => Math.ceil(s.orders.reduce((a, o) => a + o.remaining, 0))
const options = (names: string[], current: number, cmd: string) =>
  group(names.map((name, i) => btn(name, cmd + ':' + i, current === i ? 'selected' : '')).join(''))
const access = ['รายครั้ง', 'ใช้ฟรี', 'รวมค่าห้อง']
const shifts = ['กลางวัน', 'กลางคืน']
const workerShift = (w: Worker) =>
  w.twoShift
    ? shiftText(w.shift)
    : 'กะเดิม ' +
      hourText(cfg.legacyShifts[w.shift]) +
      '–' +
      hourText((cfg.legacyShifts[w.shift] + cfg.legacyShiftHours) % 24)
const vacancy = (k: number, role: number, shift: number) => [k, role, shift].join(':')
const preview = (k: number) => `<svg viewBox="-80 -87 160 96" aria-hidden="true">${shop(k, false)}</svg>`
function status(g: Game, v: Venue) {
  const c = services[v.kind]
  if (closed(g) || !v.enabled) return 'ปิดรับคิว'
  if (!inHours(v, g.time)) return 'เปิด ' + hourText(v.open)
  if (c.stock && v.stock <= waiting(v).length) return 'เติม' + c.supply
  if (!roomFor(g, v)) return 'เต็ม'
  if (!staffed(v, teamFor(g, v))) return 'ขาดคน'
  return 'พร้อมใช้'
}
function plotButton(g: Game, s: Grounds, side: Side, i: number) {
  const t = taken(s, side, i)
  if (!t)
    return btn(
      '<strong>＋</strong><span>สร้าง · ' + (i + 1) + '</span>',
      'plot:' + side + ':' + i,
      'grounds-empty',
    )
  return btn(
    preview(t.kind) +
      '<b>' +
      services[t.kind].title +
      '</b><small>' +
      ('remaining' in t ? orderLabel(g, s, t) : 'ระดับ ' + rank(t) + ' · ' + status(g, t)) +
      '</small>',
    target(t.kind),
    'grounds-plot',
  )
}
const shortSegments: typeof A.segments = {
  solo: 'คนเดียว',
  couple: 'คู่รัก',
  family: 'ครอบครัว',
  longStay: 'พักหลายคืน',
  premium: 'งบสูง',
  comfort: 'รักความสะดวก',
  value: 'เน้นคุ้มค่า',
  rush: 'คนรีบ',
}
function audience(mix: A.Benefit['mix'], labels = A.segments) {
  return (Object.keys(A.segments) as (keyof typeof A.segments)[])
    .filter((key) => mix[key])
    .sort((a, b) => mix[b]! - mix[a]!)
    .map((key) => labels[key])
    .join(' · ')
}
const demand = (b: Pick<A.Benefit, 'walkIn' | 'online'>) =>
  stat('ความถี่แขกใหม่', 'หน้าร้าน +' + b.walkIn + '% · ออนไลน์ +' + b.online + '%')
function previewBenefits(b: A.Benefit, active = true) {
  const price = b.perFloor ? '+' + b.perFloor + '% ต่อชั้น สูงสุด ' + b.price + '%' : '+' + b.price + '%'
  return (
    '<div class="perks">' +
    stat(active ? 'โบนัสรีวิวต่อกลุ่ม' : 'พักโบนัสชั่วคราว', '+' + (b.review / 100).toFixed(2) + ' ★') +
    stat('ราคาประเมิน', price) +
    '<p>กลุ่มที่สนใจ · ' +
    audience(b.mix) +
    '</p>' +
    demand(b) +
    '</div>'
  )
}
function impact(g: Game) {
  const b = A.benefits(g)
  const floors = g.rooms.filter(rentable).map((r) => b.priceAt(floorNo(r.no)))
  const low = Math.min(...floors),
    high = Math.max(...floors)
  const range = !floors.length ? 'ยังไม่มีห้อง' : '+' + low + (high > low ? '–' + high : '') + '%'
  return (
    '<details class="perks"><summary>โบนัสสาขา · +' +
    b.review.toFixed(2) +
    ' ★ · ห้อง ' +
    range +
    '</summary>' +
    demand(b) +
    (audience(b.mix) ? '<p>กลุ่มที่สนใจ · ' + audience(b.mix) + '</p>' : '') +
    '<p>คิดโบนัสเมื่อสร้างเสร็จและเปิดรับคิว แม้ให้ใช้ฟรีหรือนอกเวลาบริการ รีวิวเพิ่มเมื่อเช็กอิน สูงสุด 5 ดาว</p>' +
    '<p>ราคาประเมินเป็นคำแนะนำ ราคาขายและยอดจองเดิมคงเดิม' +
    (g.computer ? '' : ' · ต้องมีคอมพิวเตอร์จึงจะรับจองออนไลน์ได้') +
    '</p></details>'
  )
}
function home(g: Game, s: Grounds) {
  const lift = s.orders.find((o) => o.kind < 0)
  const summary = lift
    ? 'รอช่าง'
    : s.lift
      ? 'ระดับ ' + s.lift + ' · ' + liftStats(g).capacity + ' คน'
      : 'ติดตั้ง ' + money(lifts[0].price)
  return (
    '<div class="grounds-banner"><b>ระดับ ' +
    level(g) +
    ' · ' +
    s.venues.length +
    ' บริการ</b><span>ดูแล ' +
    money(upkeep(g)) +
    '/วัน</span></div>' +
    impact(g) +
    btn('<span>ลิฟต์ตึกหลัก</span><b>' + summary + ' ›</b>', 'lift', 'row') +
    (s.orders.length
      ? '<p>คิวช่าง ' + s.orders.length + ' งาน · เหลือรวม ' + M.durationText(totalTime(s)) + '</p>'
      : '') +
    (['left', 'right'] as const)
      .map(
        (side) =>
          '<h3>' +
          (side === 'left' ? 'ฝั่งซ้าย' : 'ฝั่งขวา') +
          '</h3><div class="grounds-grid">' +
          Array.from({ length: plots }, (_, i) => plotButton(g, s, side, i)).join('') +
          '</div>',
      )
      .join('') +
    '<p>ทุก 2 ห้องพักหรือบริการที่สร้างเสร็จจะเพิ่ม 1 ระดับ · ระดับ 2 ใช้ 4 แห่ง ระดับ 3 ใช้ 6 แห่ง</p>'
  )
}
function orderLabel(g: Game, s: Grounds, o: Order) {
  if (s.orders[0] !== o) return 'คิวช่าง ' + (s.orders.indexOf(o) + 1)
  if (!M.contractorsOnDuty(g.time)) return 'รอช่าง ' + M.contractorStart
  return (
    (o.change === 'upgrade' ? 'อัปเกรด' : o.change === 'demolish' ? 'รื้อถอน' : 'ก่อสร้าง') +
    ' ' +
    Math.ceil(o.remaining) +
    ' นาที'
  )
}
function orderSummary(g: Game, s: Grounds, o: Order) {
  const i = s.orders.indexOf(o)
  const time = Math.ceil(s.orders.slice(0, i + 1).reduce((a, o) => a + o.remaining, 0))
  const full =
    o.change === 'upgrade'
      ? cfg.upgrades[rank(at(s, o.kind)!) - 1].minutes
      : o.change === 'demolish'
        ? cfg.demolition.minutes
        : o.kind < 0
          ? lifts[s.lift].minutes
          : services[o.kind].minutes
  return (
    (o.kind >= 0 ? '<div class="grounds-preview">' + preview(o.kind) + '</div>' : '') +
    '<h3>' +
    orderLabel(g, s, o) +
    '</h3>' +
    '<progress class="grounds-progress" max="' +
    full +
    '" value="' +
    (full - o.remaining) +
    '"></progress>' +
    stat('เวลางานที่เหลือรวมคิวก่อนหน้า', M.durationText(time)) +
    stat('เวลาช่าง', M.contractorHours) +
    '<p>ชำระแล้ว · ช่างทำต่อวันถัดไปหากไม่เสร็จ</p>' +
    (o.change === 'demolish' ? '<p>เมื่อรื้อเสร็จ แตะแปลงว่างเพื่อสร้างบริการอื่นได้</p>' : '') +
    back()
  )
}
function confirm(g: Game, cost: number, cmd: string, blocked = '') {
  const reason = blocked || cannotPay(g, cost)
  return (
    stat('เวลาช่าง', M.contractorHours) +
    stat('เงินคงเหลือหลังยืนยัน', money(g.money - cost)) +
    (reason ? '<p class="grounds-error">' + reason + '</p>' : '') +
    btn('ยืนยัน · ' + money(cost), cmd, 'primary', !!reason || closed(g))
  )
}
function liftPanel(g: Game, s: Grounds) {
  const c = lifts[s.lift],
    current = lifts[s.lift - 1]
  return (
    '<div class="grounds-banner">ตึกหลัก<b>' +
    (s.lift ? 'ระดับ ' + s.lift + ' · ' + current.capacity + ' คน' : 'ใช้บันได') +
    '</b></div>' +
    (current ? previewBenefits(A.lifts[s.lift - 1]) : '') +
    (c
      ? '<h3>' +
        (s.lift ? 'อัปเกรดเป็นระดับ ' + (s.lift + 1) : 'ติดตั้งลิฟต์') +
        '</h3>' +
        stat('ความจุ', c.capacity + ' คน') +
        previewBenefits(A.lifts[s.lift]) +
        '<p>คิดจากจำนวนชั้นเหนือชั้นล็อบบี้ ใช้โบนัสของระดับล่าสุด</p>' +
        stat('ความเร็วเทียบรุ่นแรก', '×' + c.speed) +
        stat('ค่าดูแล', money(c.upkeep) + '/วัน') +
        stat('เวลาติดตั้ง', M.durationText(c.minutes)) +
        (s.orders.length ? stat('เวลารอคิวช่าง', M.durationText(totalTime(s))) : '') +
        '<p>ติดตั้งข้างบันได · พื้นที่ห้องพักคงเดิม</p>' +
        confirm(g, c.price, 'confirm:-1:' + s.lift)
      : stat('ระดับสูงสุด · ความเร็ว ×' + current.speed, money(current.upkeep) + '/วัน')) +
    back()
  )
}
function teamPanel(g: Game, s: Grounds, v: Venue) {
  const k = v.kind
  const hosts = teamFor(g, v)
  return (
    services[k].roles
      .map((role) => {
        const key = hosts.find((h) => h.role === role)?.key
        const title =
          key === undefined
            ? 'ขาดคน'
            : !key
              ? 'เจ้าของช่วยแทน'
              : key > 0
                ? 'ทีมต้อนรับช่วยแทน'
                : s.roster.find((w) => w.id === -key)?.role === role
                  ? 'มีคนเข้าเวร'
                  : 'ทีมบริการช่วยแทน'
        return (
          '<h3>' +
          roles[role].title +
          ' · ' +
          title +
          '</h3>' +
          s.roster
            .filter((w) => w.role === role)
            .map((w) => {
              const label = workerName(g, w.id, w.candidate) + (onShift(g, w) ? ' · เข้าเวร' : ' · นอกกะ')
              return w.until
                ? stat(label, 'ถึง ' + M.timeText(w.until))
                : btn(
                    '<span>' +
                      label +
                      '<small>' +
                      workerShift(w) +
                      '</small></span><b>' +
                      money(wage(w)) +
                      ' ›</b>',
                    'worker:' + k + ':' + w.id,
                    'row',
                  )
            })
            .join('') +
          btn('ประกาศรับสมัคร · ' + money(roles[role].wage) + '/กะ', 'post:' + vacancy(k, role, 0), 'full') +
          btn(
            'จ้างชั่วคราว ' + cfg.temporaryHours + ' ชม. · ' + money(cfg.temporaryPay),
            'temp:' + k + ':' + role,
            'full',
            s.roster.some((w) => w.role === role && w.until > g.time),
          )
        )
      })
      .join('') +
    '<p>เลือกคนประจำก่อน ตามด้วยผู้มีทักษะเสริม และเจ้าของที่เปิดโหมดอัตโนมัติ หากไม่มีคน ระบบจะพักรับคิว</p>' +
    back(target(k), services[k].title)
  )
}
function hiring(g: Game, s: Grounds, op: string, k: number, role: number, shift: number, candidate: number) {
  const base = vacancy(k, role, shift)
  const details = (i: number) =>
    '<b>' +
    workerName(g, s.serial + 1, i) +
    '</b><small>' +
    (i ? 'มีประสบการณ์ 2 ปี' : 'จบหลักสูตรฝึกงาน') +
    ' · ' +
    money(roles[role].wage + 30 * i) +
    '/กะ</small>'
  if (op === 'post') {
    const filled = s.roster.some((w) => w.role === role && !w.until && w.twoShift && w.shift === shift)
    return (
      '<p>2 กะ · ' +
      cfg.shiftHours +
      ' ชั่วโมงต่อกะ รวมส่งเวร 1 ชั่วโมง</p>' +
      options(shifts, shift, 'post:' + k + ':' + role) +
      stat('เวลาทำงาน', shiftText(shift)) +
      (filled
        ? '<p>ตำแหน่งกะนี้มีคนแล้ว · จัดเวรที่ชื่อพนักงาน</p>'
        : '<h3>เรซูเม่ผู้สมัคร</h3>' +
          [0, 1]
            .map((i) => btn('<span>' + details(i) + '</span>›', 'resume:' + base + ':' + i, 'row'))
            .join('') +
          btn('จ้างด่วน · ' + money(roles[role].wage), 'hire:' + base + ':0', 'primary') +
          '<p>จ้างด่วนรับผู้สมัครคนแรกและจ่ายค่าแรงกะแรกทันที</p>') +
      back('team:' + k, 'ทีมบริการ')
    )
  }
  return (
    '<div class="grounds-candidate">' +
    details(candidate) +
    '</div>' +
    stat('กะ' + shifts[shift], shiftText(shift)) +
    (op === 'interview'
      ? '<h3>ช่วยงานอื่นได้ไหม</h3><p>' +
        (candidate
          ? 'เคยเป็น' + roles[roles[role].secondary].title + ' ช่วยแทนได้ตอนว่างค่ะ'
          : 'ตอนนี้ขอทำงานหลักก่อนครับ') +
        '</p>'
      : btn('สัมภาษณ์เรื่องทักษะเสริม', 'interview:' + base + ':' + candidate, 'full')) +
    btn(
      'จ้างและจ่ายกะแรก · ' + money(roles[role].wage + candidate * 30),
      'hire:' + base + ':' + candidate,
      'primary',
    ) +
    back('post:' + base, 'ผู้สมัคร')
  )
}
const days = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.']
function workerPanel(w: Worker, k: number, release: boolean) {
  const base = k + ':' + w.id
  if (release)
    return (
      '<p>พนักงานจะออกจากกะทันที ค่าแรงที่จ่ายแล้วไม่คืน</p>' +
      btn('ยืนยันเลิกจ้าง', 'fire:' + base, 'danger') +
      back('worker:' + base, 'จัดเวร')
    )
  return (
    stat(roles[w.role].title, money(wage(w)) + '/กะ') +
    stat('เข้าเวร', workerShift(w)) +
    (w.twoShift ? '' : '<p>คงกะเดิมไว้จนกว่าจะเลือกกะใหม่</p>') +
    group(
      shifts
        .map((name, i) =>
          btn(
            name + '<small>' + shiftText(i) + '</small>',
            'shift:' + base + ':' + i,
            w.twoShift && w.shift === i ? 'selected' : '',
          ),
        )
        .join(''),
    ) +
    '<h3>วันหยุดประจำสัปดาห์</h3>' +
    group(
      ['ไม่มี', ...days]
        .map((day, i) => btn(day, 'off:' + base + ':' + (i - 1), i - 1 === w.off ? 'selected' : ''))
        .join(''),
    ) +
    (w.candidate
      ? btn(
          'ช่วยแทน' + roles[roles[w.role].secondary].title + (w.help ? ' · เปิด' : ' · ปิด'),
          'help:' + base,
          'full',
        )
      : '') +
    btn('เลิกจ้าง', 'release:' + base, 'danger') +
    back('team:' + k, 'ทีมบริการ')
  )
}
function adjustment(cmd: string, value: string) {
  return (
    '<div class="grounds-adjust">' +
    btn('−', cmd + ':-1') +
    '<b>' +
    value +
    '</b>' +
    btn('＋', cmd + ':1') +
    '</div>'
  )
}
function overview(g: Game, v: Venue) {
  const k = v.kind,
    c = services[k],
    busy = active(v).length
  const job = cfg.upgrades[rank(v) - 1]
  return (
    '<div class="venueHero">' +
    preview(k) +
    '<div><strong>' +
    status(g, v) +
    '</strong><small>' +
    where(v.side, v.plot) +
    ' · ' +
    rangeText(v) +
    '</small></div></div>' +
    '<div class="venueMetrics"><span>ใช้บริการ<b>' +
    busy +
    '/' +
    capacity(v) +
    '</b></span><span>รอและเดินมา<b>' +
    (waiting(v).length - busy) +
    '</b></span><span>รายรับรวม<b>' +
    money(v.revenue) +
    '</b></span></div>' +
    stat('ผู้เข้าพัก', v.access ? access[v.access] : money(v.fee) + '/คน') +
    btn(
      '<span>ข้อมูลเชิงลึก<small>โบนัส รายได้ ราคา และเวลาเปิด</small></span><i>›</i>',
      'details:' + k,
      'row',
    ) +
    btn('<span>ทีมบริการ<small>' + crew(k) + '</small></span><i>›</i>', 'team:' + k, 'row') +
    group(
      (job
        ? btn('อัปเกรด · ' + money(priceOf(k, job.costPercent)), 'upgrade:' + k, 'primary')
        : '<span>ระดับสูงสุด</span>') + btn('ทุบบริการ', 'demolish:' + k, 'danger'),
    )
  )
}
function changePanel(g: Game, s: Grounds, v: Venue, op: Change) {
  const k = v.kind,
    level = rank(v),
    next = cfg.upgrades[level - 1],
    c = services[k]
  if (op === 'upgrade' && !next) return '<p>อัปเกรดเต็มระดับแล้ว</p>' + back(target(k), c.title)
  const upgrade = op === 'upgrade',
    change = upgrade ? next : cfg.demolition
  const price = priceOf(k, change.costPercent)
  const reason = blockedChange(s, v, op)
  const people = s.roster.filter((w) => c.roles.includes(w.role))
  const before = A.serviceBenefit(k, level),
    after = A.serviceBenefit(k, level + 1)
  const compare = (name: string, x: number, y: number, suffix = '') =>
    stat(name, x + suffix + ' → ' + y + suffix)
  return (
    '<div class="venueHero">' +
    preview(k) +
    '<div><strong>' +
    c.title +
    '</strong><small>' +
    where(v.side, v.plot) +
    ' · ระดับ ' +
    level +
    '</small></div></div>' +
    (upgrade
      ? compare('ความจุ', capacity(v), capacity(v, level + 1), ' ' + c.unit) +
        compare('ความเร็วบริการ', pacePercent(v), pacePercent(v, level + 1), '%') +
        compare('คะแนนรีวิว', before.review / 100, after.review / 100, ' ★') +
        compare('ราคาประเมินห้อง', before.price, after.price, '%') +
        compare('แขกหน้าร้าน', before.walkIn, after.walkIn, '%') +
        compare('จองออนไลน์', before.online, after.online, '%') +
        '<p>พักบริการและโบนัสระหว่างรอช่าง คงทีมงาน ราคา สต็อก และยอดสะสมไว้</p>'
      : '<p>ทุบแล้วเสียระดับ โบนัส และของในคลังบริการนี้ ไม่มีเงินคืน เมื่อช่างรื้อเสร็จจึงใช้แปลงนี้สร้างอย่างอื่นได้</p>' +
        (people.length
          ? '<h3>ยังมีพนักงาน ' +
            people.length +
            ' คน</h3>' +
            people
              .map((w) =>
                stat(
                  workerName(g, w.id, w.candidate),
                  w.until ? 'ถึง ' + M.timeText(w.until) : workerShift(w),
                ),
              )
              .join('') +
            btn('จัดการพนักงาน', 'team:' + k, 'full')
          : '')) +
    (v.visits.length && v.enabled ? btn('พักรับคิวใหม่', 'toggle:' + k, 'full') : '') +
    stat(upgrade ? 'ค่าอัปเกรด' : 'ค่ารื้อถอน', money(price)) +
    stat('เวลาทำงาน', M.durationText(change.minutes)) +
    (s.orders.length ? stat('รอคิวก่อนหน้า', M.durationText(totalTime(s))) : '') +
    confirm(g, price, 'authorize:' + k + ':' + op + ':' + level, reason)
  )
}
function venuePanel(g: Game, v: Venue) {
  const k = v.kind,
    c = services[k],
    n = active(v).length,
    q = waiting(v)
  const arrived = q.filter((t) => g.time >= arrival(v, t)).length
  const team = teamFor(g, v)
  const help = c.roles.filter((role) => !team.some((h) => h.role === role)).map((role) => roles[role].title)
  return (
    '<div class="grounds-banner"><span>' +
    where(v.side, v.plot) +
    ' · ' +
    rangeText(v) +
    '</span><b>' +
    status(g, v) +
    '</b></div>' +
    stat(
      'ว่าง ' + (capacity(v) - n) + '/' + capacity(v) + ' ' + c.unit,
      'คิว ' + (arrived - n) + ' · กำลังมา ' + (q.length - arrived),
    ) +
    stat('ใช้บริการแล้ว ' + v.served + ' คน', 'รายรับ ' + money(v.revenue)) +
    stat('ค่าดูแล', money(c.upkeep) + '/วัน') +
    stat(
      'ความเร็วบริการ ' + pacePercent(v) + '%',
      'ประมาณ ' + Math.ceil((c.duration * 100) / pacePercent(v)) + ' นาที/คน',
    ) +
    previewBenefits(A.serviceBenefit(k, rank(v)), v.enabled) +
    '<p>' +
    (v.enabled ? 'ได้โบนัสทุกแบบ รวมถึงใช้ฟรีและรวมค่าห้อง' : 'เปิดรับคิวเพื่อรับโบนัสอีกครั้ง') +
    '</p>' +
    (c.slots ? stat('รอบถัดไป', M.timeText((Math.floor(g.time / c.slots) + 1) * c.slots)) : '') +
    (q.length
      ? '<details><summary>ดูกิจกรรม ' +
        q.length +
        ' คน</summary>' +
        q
          .map((t) =>
            stat(
              t.room ? 'ห้อง ' + t.room + ' · คนที่ ' + (t.member + 1) : 'ลูกค้าภายนอก',
              t.remaining < c.duration
                ? c.action + ' · ' + Math.ceil((t.remaining * 100) / pacePercent(v)) + ' นาที'
                : t.slot
                  ? 'จองรอบ ' + M.timeText(t.slot)
                  : g.time < arrival(v, t)
                    ? 'กำลังเดินมา'
                    : 'รอคิว',
            ),
          )
          .join('') +
        '</details>'
      : '') +
    btn(
      '<span>ทีมบริการ<small>' +
        (help.length ? 'ขาด ' + help.join(' + ') : crew(k)) +
        '</small></span><b>จัดเวร ›</b>',
      'team:' + k,
      'row',
    ) +
    (c.stock
      ? btn(
          '<span>' +
            c.supply +
            ' · ' +
            v.stock +
            ' ชุด<small>เติม ' +
            cfg.pack +
            ' ชุด</small></span><b>' +
            money(c.stock * cfg.pack) +
            '</b>',
          'stock:' + k,
          'row',
        )
      : '') +
    group(btn(v.enabled ? 'พักรับคิว' : 'เปิดรับคิว', 'toggle:' + k) + btn('ตั้งเวลา', 'hours:' + k)) +
    '<h3>สิทธิ์ผู้เข้าพัก</h3>' +
    options(access, v.access, 'access:' + k) +
    (v.access === 2 ? '<p>รวมบริการในค่าห้องที่ตกลงไว้ · ไม่คิดเงินเพิ่มเมื่อใช้งาน</p>' : '') +
    '<h3>ราคาต่อคน</h3>' +
    adjustment('fee:' + k, money(v.fee)) +
    btn('ลูกค้าภายนอก · ' + (v.outsiders ? 'รับในราคารายครั้ง' : 'ไม่รับ'), 'outside:' + k, 'full') +
    '<p>ราคามีผลกับคิวใหม่ · ยิ่งตั้งราคาสูงกว่าราคาแนะนำ ' +
    money(c.fee) +
    ' ยิ่งมีคนใช้น้อย</p>' +
    back()
  )
}
export function panel(g: Game, cmd: string): [string, string] {
  const s = g.grounds ?? initial(g)
  const [op, raw, p, q, r] = opOf(cmd)
  const k = Number(raw),
    a = Number(p),
    b = Number(q),
    candidate = Number(r)
  if (op === 'plot' && validPlot(raw, a)) {
    const occupied = taken(s, raw, a)
    if (occupied) return panel(g, target(occupied.kind))
    const list = services
      .map((c, i) => {
        if (at(s, i) || s.orders.some((o) => o.kind === i)) return ''
        return btn(
          preview(i) +
            '<span>' +
            c.title +
            '<small>' +
            audience(A.services[i].mix, shortSegments) +
            '</small></span><strong>' +
            money(c.price) +
            (level(g) < c.level ? '<small>ระดับ ' + c.level + '</small>' : '') +
            '</strong><i>›</i>',
          'build:' + i + ':' + raw + ':' + a,
          'menuLine grounds-choice',
        )
      })
      .join('')
    return [
      'สร้างบริการ<small>บริการฝั่ง' +
        (raw === 'left' ? 'ซ้าย' : 'ขวา') +
        ' · แปลง ' +
        (a + 1) +
        ' · มีเงิน ' +
        money(g.money) +
        '</small>',
      list || '<p>มีบริการครบทุกประเภทแล้ว</p>',
    ]
  }
  const c = services[k]
  if (op === 'build' && c && validPlot(p, b)) {
    return [
      'สร้าง' + c.title,
      '<div class="grounds-preview">' +
        preview(k) +
        '</div>' +
        stat(where(p, b), M.durationText(c.minutes)) +
        (s.orders.length ? stat('รอช่าง', M.durationText(totalTime(s))) : '') +
        stat('จุ ' + c.capacity + ' ' + c.unit, c.duration + ' นาที/ครั้ง') +
        stat('ค่าดูแล', money(c.upkeep) + '/วัน') +
        previewBenefits(A.services[k]) +
        stat('เก็บรายครั้ง 5 คน', money(5 * c.fee)) +
        '<p>' +
        crew(k) +
        ' · ค่าแรงรวม ' +
        money(c.roles.reduce((a, r) => a + roles[r].wage, 0)) +
        '/กะ</p>' +
        confirm(
          g,
          c.price,
          'confirm:' + k + ':' + p + ':' + b,
          level(g) < c.level
            ? 'ต้องการระดับ ' + c.level + ' · เพิ่มห้องพักและบริการรวม ' + c.level * 2 + ' แห่ง'
            : '',
        ) +
        back('plot:' + p + ':' + b, 'เลือกบริการอื่น'),
    ]
  }
  const order = s.orders.find((o) => o.kind === (op === 'lift' ? -1 : k))
  if (order) return [op === 'lift' ? 'ลิฟต์ตึกหลัก' : c.title, orderSummary(g, s, order)]
  if (op === 'lift') return ['ลิฟต์ตึกหลัก', liftPanel(g, s)]
  const v = at(s, k)
  if (v) {
    if (op === 'team') return ['ทีม' + c.title, teamPanel(g, s, v)]
    if (
      ['post', 'resume', 'interview'].includes(op) &&
      c.roles.includes(a) &&
      int(b, cfg.shifts.length - 1) &&
      (op === 'post' || int(candidate, 1))
    )
      return [roles[a].title, hiring(g, s, op, k, a, b, candidate)]
    if (op === 'worker' || op === 'release') {
      const worker = s.roster.find((w) => w.id === a && c.roles.includes(w.role))
      if (worker)
        return [workerName(g, worker.id, worker.candidate), workerPanel(worker, k, op === 'release')]
    }
    if (op === 'hours')
      return [
        'เวลาเปิด' + c.title,
        '<h3>เปิด</h3>' +
          adjustment('open:' + k, hourText(v.open)) +
          '<h3>ปิด</h3>' +
          adjustment('close:' + k, hourText(v.close)) +
          '<p>ตั้งเวลาเปิดและปิดตรงกันเพื่อเปิด 24 ชั่วโมง · รับผิดชอบคิวเดิมจนจบ</p>' +
          back(target(k), c.title),
      ]
    if (op === 'upgrade' || op === 'demolish')
      return [op === 'upgrade' ? 'อัปเกรดเป็นระดับ ' + (rank(v) + 1) : 'ทุบบริการ', changePanel(g, s, v, op)]
    if (op === 'details') return [c.title + ' · ข้อมูลเชิงลึก', venuePanel(g, v)]
    return [c.title + ' · ระดับ ' + rank(v), overview(g, v)]
  }
  return ['พื้นที่และอาคาร', home(g, s)]
}

// Side wings share the lobby's scale and ground line. All art is inline, including
// the construction previews, so the same scene is available in an offline save.
const repeat = (count: number, draw: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join('')
const xy = (x: number, y: number, content: string, extra = '') =>
  `<g transform="translate(${x} ${y}) ${extra}">${content}</g>`
const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" rx="${rx}"/>`
const dot = (x: number, y: number, r: number, fill: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const line = (d: string, color: string, w = 2, fill = 'none') =>
  `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="${fill}" stroke-linejoin="round" stroke-linecap="round"/>`
const label = (y: number, text: string, color: string, size = 13) =>
  `<text x="0" y="${y}" font-size="${size}" font-weight="800" fill="${color}" text-anchor="middle">${text}</text>`
const paper = '#fff4cc',
  trim = '#144f4e',
  timber = '#884e31',
  leaf = '#357953'
function shrub(x: number, y: number, scale = 1) {
  return xy(
    x,
    y,
    dot(-8, -6, 9, leaf) +
      dot(7, -8, 10, leaf) +
      dot(-1, -13, 11, '#5da95b') +
      dot(-3, -17, 6, '#91c761') +
      dot(7, -10, 3, '#ff9167') +
      dot(-8, -8, 2, '#fff1a6'),
    'scale(' + scale + ')',
  )
}
function palm(x: number, y: number, flip: number) {
  return xy(
    x,
    y,
    line('M0 2 Q-6 -36 17 -83', timber, 9) +
      line('M1 1 Q-2 -43 19 -80', '#c88846', 5) +
      xy(
        17,
        -81,
        repeat(6, (i) =>
          xy(
            0,
            0,
            line('M0 0 Q25 -27 47 7 L30 1 L29 6 Q17 -4 0 4Z', trim, 1, i % 2 ? '#459b59' : '#65b44b'),
            'rotate(' + (i * 37 - 188) + ')',
          ),
        ) +
          dot(-4, 4, 5, '#bd752c') +
          dot(4, 3, 5, '#f2b942'),
      ),
    'scale(' + flip + ' 1)',
  )
}
function facade(k: number, night: boolean) {
  const color = services[k].color
  return (
    rect(-66, -64, 132, 66, timber, 4) +
    rect(-61, -58, 122, 56, '#ffe2a4') +
    rect(-56, -50, 112, 38, night ? '#fdbe59' : '#9dd9d6', 3) +
    line('M-32 -50V-12 M0 -50V-12 M32 -50V-12', paper, 4) +
    line('M-56 -14L-20 -48 M14 -14L50 -48', '#fffff150', 7) +
    line('M-72 -58L-59 -78H59L72 -58Z', timber, 2, color) +
    repeat(6, (i) => line('M' + (-59 + i * 20) + ' -77l-2 18h11l1 -18Z', paper, 1, paper)) +
    repeat(12, (i) => rect(-72 + i * 12, -60, 12, 11, i % 2 ? color : paper, 4)) +
    rect(-63, -81, 126, 4, color, 2)
  )
}
function shop(k: number, night: boolean, shuttle = 0) {
  const base =
    rect(-75, -8, 150, 14, '#53452945', 7) +
    rect(-70, -13, 140, 14, '#d59354', 5) +
    rect(-70, -13, 140, 10, '#ffdc91', 5)
  if (k === 0)
    return (
      base +
      xy(
        -42,
        -11,
        line('M0 0V-54', timber, 4) +
          line('M-30 -45Q0 -80 30 -45Z', '#b55234', 2, '#fb7551') +
          line('M-11 -46Q0 -76 11 -46Z', paper, 1, paper) +
          dot(0, -64, 3, '#ffca41'),
      ) +
      rect(-70, -35, 140, 37, paper, 12) +
      rect(-66, -31, 132, 29, '#28a5c2', 9) +
      rect(-64, -27, 128, 22, '#60d7e2', 9) +
      line('M16 -17V-44q0 -9 8 -9t8 9M35 -17V-44q0 -9 8 -9t8 9M16 -37H35M16 -28H35', trim, 5) +
      line('M16 -17V-44q0 -9 8 -9t8 9M35 -17V-44q0 -9 8 -9t8 9M16 -37H35M16 -28H35', paper, 3) +
      line('M-54 -18q7 6 14 0t14 0 M-15 -24q7 6 14 0t14 0 M34 -10q7 6 14 0t14 0', '#e4fdf5', 3) +
      dot(-20, -12, 10, '#ec6750') +
      dot(-20, -12, 6, '#68d5dc')
    )
  if (k === 6)
    return (
      base +
      rect(-63, -51, 126, 51, '#e9c88d', 4) +
      rect(-67, -57, 134, 12, '#337e75', 4) +
      rect(-52, -40, 28, 24, paper, 2) +
      line('M-48 -35h17M-48 -28h12M-48 -22h14', trim, 2) +
      rect(-48, -14, 77, 5, timber, 2) +
      line('M-42 -9v7M23 -9v7', timber, 4) +
      (!shuttle
        ? xy(
            11,
            -5,
            line('M-52 -3V-37Q-52 -43 -44 -43H29Q42 -43 44 -35L52 -15V-3Z', timber, 2, '#f6b130') +
              rect(-49, -40, 80, 22, paper, 4) +
              repeat(4, (i) => rect(-46 + i * 19, -37, 16, 16, '#337884', 2)) +
              line('M35 -37H40L47 -20H35Z', paper, 1, '#367788') +
              rect(-49, -14, 99, 5, paper) +
              dot(47, -10, 3, '#fff9b4') +
              [-32, 32].map((i) => dot(i, -2, 9, '#343938') + dot(i, -2, 4, paper)).join(''),
          )
        : xy(22, -27, rect(-30, -8, 60, 16, trim, 5) + label(4, 'ออกรถ', paper, 11)))
    )
  let decor = ''
  if (k === 1)
    decor = repeat(2, (i) =>
      xy(
        -31 + 62 * i,
        0,
        rect(-22, -29, 44, 22, '#d86a45', 4) +
          rect(-3, -20, 6, 17, timber) +
          rect(-23, -22, 46, 7, paper, 3) +
          rect(-12, -25, 24, 4, '#fffdf3', 2) +
          line('M-9 -26Q0 -43 9 -26Z', '#ab6741', 1, '#f8b527') +
          dot(0, -36, 2, '#fff2ab'),
      ),
    )
  if (k === 2)
    decor =
      rect(-52, -19, 104, 17, timber, 3) +
      rect(-56, -23, 112, 7, '#f7b763', 3) +
      rect(-40, -41, 30, 18, trim, 2) +
      line('M-34 -34H-17 M-34 -29H-24', paper, 2) +
      dot(32, -32, 7, paper) +
      dot(32, -32, 4, '#86c6b6') +
      rect(10, -39, 21, 15, paper, 5) +
      line('M11 -24H34', paper, 3) +
      line('M15 -44q4 -3 0 -7M23 -44q4 -3 0 -7', paper, 2)
  if (k === 3)
    decor = repeat(3, (i) =>
      xy(
        -39 + i * 39,
        -4,
        line('M-12 0L9 0M-2 0L9 -32H2M-10 -16H-3', trim, 4) +
          dot(-4, -7, 7, '#437986') +
          dot(-4, -7, 4, '#ef9944') +
          rect(-13, -20, 12, 4, timber, 2),
      ),
    )
  if (k === 4)
    decor =
      rect(-50, -23, 84, 19, '#9f707e', 5) +
      rect(-52, -27, 88, 9, paper, 4) +
      rect(-52, -34, 25, 8, '#fffef5', 3) +
      rect(-11, -27, 32, 18, '#ba94bf', 4) +
      shrub(47, -8, 0.8) +
      rect(37, -10, 20, 8, timber, 3) +
      [0, 45, -45]
        .map((a) =>
          xy(0, -32, line('M0 0Q-12 -6 0 -17Q12 -6 0 0', '#b46d87', 1, '#ffd6cc'), 'rotate(' + a + ')'),
        )
        .join('')
  if (k === 5)
    decor =
      repeat(3, (row) =>
        xy(
          0,
          -9 - row * 13,
          rect(-52, 0, 104, 4, timber) +
            repeat(9, (i) =>
              rect(-48 + i * 11, -9, 9, 9, ['#d65a37', '#f7b435', '#358964', paper][(i + row) % 4], 2),
            ),
        ),
      ) +
      rect(21, -25, 35, 22, '#a16b3d', 3) +
      rect(19, -29, 39, 6, paper) +
      rect(33, -39, 18, 10, trim, 2)
  return base + facade(k, night) + decor + shrub(-63, -3, 0.65)
}
const drawings = new Map<string, string>()
function lotArt(g: Game, s: Grounds, wing: Side, i: number, t: ReturnType<typeof taken>) {
  const working = t && 'remaining' in t && s.orders[0] === t && M.contractorsOnDuty(g.time)
  const state = !t
    ? 'empty'
    : 'remaining' in t
      ? 'build' + working
      : 'open' + rank(t) + M.isNight(g) + (t.kind === 6 ? active(t).length : 0)
  const key = [wing, i, t?.kind, state].join('/')
  const cached = drawings.get(key)
  if (cached) return cached
  const w = cfg.plotWidth,
    h = cfg.plotHeight
  const base =
    rect(-w / 2, -h + 25, w, h, '#38775133', 15) + rect(-w / 2, -h + 21, w, h, t ? '#b4d881' : '#a7d37c', 15)
  const title = t ? services[t.kind].title : 'สร้างบริการ · ' + (i + 1)
  const cmd = t ? target(t.kind) : 'plot:' + wing + ':' + i
  let art: string
  if (!t) {
    art =
      `<rect x="${-w / 2 + 6}" y="${-h + 27}" width="${w - 12}" height="${h - 12}" rx="11" stroke="#fff7ce" stroke-width="2.5" stroke-dasharray="7 6" fill="#f3ffbb2b"/>` +
      shrub(-62, 6, 0.74) +
      shrub(59, -74, 0.66) +
      dot(0, -52, 23, '#518b4b') +
      dot(0, -55, 23, paper) +
      line('M-10 -55H10 M0 -65V-45', trim, 5) +
      label(-9, title, trim, 14)
  } else {
    const building = 'remaining' in t
    const serviceArt = building
      ? line('M-61 -9V-72H61V-9M-61 -70L61 -9M61 -70L-61 -9', timber, 4) +
        rect(-70, -36, 140, 6, timber) +
        (working ? xy(0, -9, person(2, 3, 'repair'), 'scale(.67)') : '') +
        rect(-65, -15, 130, 12, '#f9ca3e', 3) +
        repeat(8, (j) => line('M' + (-59 + 16 * j) + ' -5l6 -8', timber, 6))
      : shop(t.kind, M.isNight(g), t.kind === 6 ? active(t).length : 0)
    art =
      serviceArt +
      rect(-66, -105, 132, 23, trim, 9) +
      label(-89, title + (building ? '' : ' · ' + rank(t)), paper, 14) +
      rect(-70, 4, 140, 18, paper, 8)
  }
  const result = `<g data-act="grounds:${cmd}" tabindex="0" role="button" aria-label="${where(wing, i)} ${title}"><title>${title}</title>${base + art}${rect(-w / 2, -h + 21, w, h, 'transparent', 15)}</g>`
  drawings.set(key, result)
  return result
}
function walker(v: Venue, distance: number, outside: boolean, lobby: boolean, offset = 0, dir = 1) {
  const path = route(v, outside)
  if (lobby !== (!outside && distance < lobbyDistance(v))) return ''
  const step = (v.side === 'left' ? -1 : 1) * (outside ? -1 : 1)
  let x = 195,
    y = 461,
    facing = step
  if (lobby) {
    // Follow the foyer door out to the same sidewalk that serves both wings.
    const d = distance
    if (d < 128) {
      x -= d
      facing = -1
    } else if (d < 151) {
      x = 67
      y += d - 128
    } else {
      x = 67 + (d - 151) * step
      y = 484
    }
  } else {
    distance -= outside ? 0 : lobbyDistance(v)
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, y1] = path[i],
        [x2, y2] = path[i + 1]
      const d = Math.abs(x1 - x2) + Math.abs(y1 - y2)
      const part = Math.min(1, distance / d)
      x = x1 + part * (x2 - x1)
      y = y1 + part * (y2 - y1)
      facing = Math.sign(x2 - x1) || step
      distance -= d
      if (distance <= 0) break
    }
  }
  const scale = 0.53
  return `translate(${Math.round(x + offset)} ${Math.round(y)}) scale(${scale * facing * dir} ${scale})`
}
function people(g: Game, v: Venue, lobby: boolean, parts: Layer[]) {
  v.hosts.forEach((h, i) => {
    const elapsed = Math.max(0, g.time - h.since)
    const walking = elapsed < travel(v)
    const transform = walker(
      v,
      elapsed * cfg.walkSpeed,
      false,
      lobby,
      walking ? i * 8 : (i % 2 ? 1 : -1) * (53 - Math.floor(i / 2) * 15),
    )
    if (transform)
      parts.push({
        key: 'host-' + v.kind + '-' + h.key,
        transform,
        art: person(Math.abs(h.key), h.key === 0 ? 0 : 2, walking ? 'walking' : ''),
      })
  })
  v.visits.forEach((t, i) => {
    const key = ['visit', v.kind, t.guest, t.member, t.start].join('-')
    const duration = travel(v, !t.room)
    const going = t.returning === undefined
    const stairs = indoors(t, !going)
    const elapsed = going
      ? g.time - t.start - stairs.distance / cfg.walkSpeed
      : duration - (g.time - t.returning!)
    if (elapsed < 0) {
      if (!lobby) return
      let pixels = Math.max(0, stairs.distance + elapsed * cfg.walkSpeed)
      for (let j = 0; j < stairs.lengths.length; j++) {
        const d = stairs.lengths[j]
        if (pixels <= d && d > 0) {
          const [x, y] = stairs.points[j],
            [a, b] = stairs.points[j + 1]
          if (y !== b && pixels > 0 && pixels < d) return
          const [px, py] = Lift.project([x + ((a - x) * pixels) / d, y + ((b - y) * pixels) / d])
          const scale = (Math.sign(a - x) || 1) * (going ? 0.53 : -0.53)
          parts.push({
            key,
            transform: `translate(${px} ${py}) scale(${scale} .53)`,
            art: person(t.face, -1, 'walking', false, t.member >= 2),
          })
          return
        }
        pixels -= d
      }
    }
    const walking = !going || elapsed < duration
    const using = t.remaining < services[v.kind].duration
    if (v.kind === 6 && using && !walking) return
    const transform = walker(
      v,
      Math.max(0, elapsed * cfg.walkSpeed),
      !t.room,
      lobby,
      walking
        ? (i % 4) * 6
        : (i - (v.visits.length - 1) / 2) * Math.min(24, 89 / Math.max(v.visits.length - 1, 1)),
      going ? 1 : -1,
    )
    if (!transform) return
    const motion = walking || (using && v.kind === 3) ? 'walking' : using && v.kind === 1 ? 'eat' : 'relax'
    const pool = using && v.kind === 0 && !walking
    parts.push({
      key,
      transform,
      art:
        person(t.face, -1, motion, false, t.member >= 2) +
        (pool ? rect(-17, -20, 34, 22, '#60d7e2', 5) + line('M-18 -18q7 6 14 0t14 0', paper, 3) : ''),
    })
  })
}
export function lobbyParts(g: Game) {
  const parts: Layer[] = []
  for (const v of g.grounds?.venues ?? []) people(g, v, true, parts)
  return parts
}
export const lobby = (g: Game) => markup(lobbyParts(g))
function gardenArt(which: Side) {
  const rows = Math.ceil(plots / 2)
  const top = 414 - rows * (cfg.plotHeight + 14) + 16
  const lawn =
    rect(1, top, 388, 494 - top, '#47835a', 29) +
    rect(1, top - 4, 388, 489 - top, '#76b760', 29) +
    rect(180, top + 10, 30, 454 - top, '#f1ce8b', 13) +
    rect(0, 440, 390, 31, '#e2c496') +
    repeat(10, (i) => rect(i * 39 + 1, 442, 37, 27, i % 2 ? '#f1ddb7' : '#f7e4c3', 3)) +
    repeat(Math.max(1, Math.floor((423 - top) / 24)), (i) =>
      rect(183, top + 17 + i * 24, 24, 22, '#f8daa2', 4),
    )
  const garden =
    palm(32, top + 5, 1) +
    palm(358, top + 5, -1) +
    repeat(13, (i) => shrub(i * 31 + 7, top + 6, 0.9 + (i % 3) * 0.18)) +
    shrub(10, 441, 0.55) +
    shrub(380, 441, 0.55)
  const sign = xy(
    195,
    top - 26,
    rect(-73, -20, 146, 35, timber, 12) +
      rect(-71, -22, 142, 33, trim, 11) +
      dot(-61, -6, 3, '#ffd673') +
      dot(61, -6, 3, '#ffd673') +
      label(0, which === 'left' ? 'บริการฝั่งซ้าย' : 'บริการฝั่งขวา', paper, 16),
  )
  return lawn + garden + sign
}
const gardens = { left: gardenArt('left'), right: gardenArt('right') }
export function sideParts(g: Game, which: Side) {
  const s = g.grounds ?? initial(g)
  const parts: Layer[] = [{ key: 'garden', art: gardens[which] }]
  for (let i = 0; i < plots; i++) {
    const [x, y] = plotPoint(i)
    const transform = `translate(${x} ${y})`
    const t = taken(s, which, i)
    parts.push({ key: 'plot-' + i, transform, art: lotArt(g, s, which, i, t) })
    if (t) {
      const count = 'remaining' in t ? orderLabel(g, s, t) : waiting(t).length + ' คน · ' + status(g, t)
      parts.push({ key: 'status-' + i, transform, art: label(17, count, trim, 12) })
    }
  }
  for (const v of s.venues) if (v.side === which) people(g, v, false, parts)
  return parts
}
export const side = (g: Game, which: Side) => markup(sideParts(g, which))
export function wages(g: Game) {
  return (
    g.grounds?.roster.reduce(
      (sum, w) => sum + (w.until || weekday(g, M.day(g) + 1) === w.off ? 0 : wage(w)),
      0,
    ) ?? 0
  )
}
