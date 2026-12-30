import { benefits } from './amenities'
import * as B from './business'
import * as C from './calendar'
import { guestName } from './identity'
import * as M from './game'
import * as T from './team'
import type { Game, Actor, Room, Guest } from './game'

import {
  catalog,
  items as stockItems,
  categories as roomTypes,
  goals as rewards,
  economy as E,
  rules,
  guests as guestData,
  formatLimits,
} from './data'
const { service, policies, owner: rest, showcase: sample } = rules
export const categories = roomTypes.map((r) => r.name)
import * as Plot from './plot'
import * as Lift from './lift'
import grid from '../data/building.json'
export const furniture = stockItems.map((r) => r.name)
export const prices = stockItems.map((r) => r.price)
export type Piece = { kind: number; pos: number; hp: number }
export type Layout = { slot?: number; span?: number; type: number; wide: boolean; items: Piece[] }
export type Order = {
  floor: boolean
  cost: number
  minutes: number
  layout: Layout
  used: Piece[]
  existing: boolean
}
export type Alert = {
  key: string
  title: string
  detail: string
  yes: string
  no: string
  at: number
  amount?: number
}
type Laundry = { count: number; due: number; inside: boolean; who?: number }
type Travel = { from: number; to: number; end: number }
export type Company = B.Finance & { others: Game[]; journey?: Travel; awards: number[]; goals: number[] }
export type Site = {
  view?: number
  inventory: Piece[]
  plans: Layout[]
  floor: number
  day: number
  budget: number
  spent: number
  tools: boolean
  system: boolean
  autoBuy: boolean
  autoWash: boolean
  autoRepair: boolean
  reorder: number
  fill: number
  reserve: number
  threshold: number
  limits: number[]
  used: number[]
  laundry: Laundry[]
  blocked: string[]
  night: number
  wake: number
  fullPolicy: number
  shiftStart: number
  shiftEnd: number
  alerts: number[]
  events: string[]
  repair?: { room: number; pos: number; who: number; done: number; cost: number }
  stars: number
  returning: number
  visits: number[]
  lastScan: number
}
export function state(g: Game): Site {
  return (g.site ??= {
    inventory: [],
    plans: [],
    floor: 3,
    day: M.day(g),
    budget: policies.branchBudget,
    spent: 0,
    tools: false,
    system: false,
    autoBuy: policies.autoBuy,
    autoWash: policies.autoWash,
    autoRepair: policies.autoRepair,
    reorder: policies.reorder,
    fill: policies.fill,
    reserve: policies.reserve,
    threshold: policies.repairBelow,
    limits: [policies.repairBudget, policies.purchasingBudget, policies.laundryBudget],
    used: [0, 0, 0],
    laundry: [],
    blocked: [],
    night: policies.night,
    wake: policies.wake,
    fullPolicy: policies.fullPolicy,
    shiftStart: policies.nightStartHour,
    shiftEnd: policies.nightEndHour,
    alerts: [...policies.alerts],
    events: [],
    stars: 0,
    returning: 0,
    visits: [],
    lastScan: -1,
  })
}
export const availableOwner = (g: Game) => !g.absent
export function hasFacility(g: Game, type: 'tools' | 'laundry' | 'break') {
  if (type === 'tools') return !!g.site?.tools
  return (
    !!B.feature(g, type === 'laundry' ? 4 : 5) ||
    g.rooms.some((r) => !r.build && r.layout?.type === (type === 'laundry' ? 4 : 5))
  )
}
export function ready(g: Game, a: Actor, role: number) {
  if (!a.role) return availableOwner(g) && !repairing(g, a)
  if (!T.onDuty(g, a) || repairing(g, a)) return false
  return T.enabled(g) ? T.canHelp(g, a, role) : a.role === role
}
const approvalDetail = (amount: number) => 'ต้องจ่าย ฿' + amount + ' เพื่อเตรียมห้องให้แขก'
export function raise(g: Game, key: string, title: string, detail: string | number, yes: string, no: string) {
  const pending = (g.pending ??= [])
  if (pending.some((p) => p.key === key)) return
  const text = typeof detail === 'number' ? { amount: detail, detail: approvalDetail(detail) } : { detail }
  pending.push({ key, title, ...text, yes, no, at: g.time })
}
export function recordCost(g: Game, amount: number, d: number) {
  if (!g.site || d !== M.day(g)) return
  const s = state(g)
  if (s.day !== d) resetBudget(g)
  if (amount < 0) s.spent -= amount
}
export const budgetLeft = (g: Game) =>
  g.site?.budget ? Math.min(g.money, Math.max(0, g.site.budget - g.site.spent)) : g.money
export const branchId = (g: Game) => g.branch ?? 1
export const branches = (g: Game) =>
  g.office ? [] : [g, ...(g.company?.others ?? [])].sort((a, b) => branchId(a) - branchId(b))
export function blocker(g: Game): Game | undefined {
  if (!g.company || g.office) return g.issue || g.pending?.length ? g : undefined
  const list = branches(g)
  return (
    list.find((b) => b.issue) ||
    list.filter((b) => b.pending?.length).sort((a, b) => a.pending![0].at - b.pending![0].at)[0]
  )
}
export function sync(g: Game) {
  for (const b of g.company?.others ?? []) {
    b.money = g.money
    b.speed = g.speed
  }
}
export function eachBranch(g: Game, fn: (b: Game) => void) {
  if (!g.company || g.office) {
    fn(g)
    return
  }
  let cash = g.money
  for (const b of branches(g)) {
    b.money = cash
    const last = b.noteId
    fn(b)
    cash = b.money
    if (b !== g && last !== b.noteId) M.note(g, b.name + ' · ' + b.note)
  }
  g.money = cash
  sync(g)
}
// A remote decision needs the whole company without storing a circular reference in the save.
const remoteRoot = new WeakMap<Game, Game>()
export function remote(g: Game, b: Game, fn: () => void) {
  b.money = g.money
  remoteRoot.set(b, g)
  try {
    fn()
  } finally {
    remoteRoot.delete(b)
  }
  g.money = b.money
  sync(g)
}
export function ownerSite(g: Game) {
  const root = remoteRoot.get(g) ?? g
  const from = root.company?.journey?.from
  return branches(root).find((b) => (from ? branchId(b) === from : availableOwner(b))) ?? root
}
export function finalizeReports(g: Game) {
  const root = remoteRoot.get(g) ?? g
  if (!root.company) return
  const list = branches(root)
  if (list.some((b) => !b.report)) return // A branch still needs a payroll decision.
  for (const b of list) {
    b.report!.last = b.daily.opening = g.money
    if (b.report!.week && b.week) b.week.last = g.money
  }
}
export function openBranch(g: Game, name: string, location = 0) {
  if (g.growth) return 'เลือกซื้อโรงแรมจากตลาด'
  if (g.company?.workEnd) return 'รอจบกะรับจ้างก่อน'
  if (!C.config.locations[location]) return 'เลือกทำเล'
  if (branches(g).length >= rules.limits.maxBranches) return 'จำนวนสาขาเต็มแล้ว'
  if (!name.trim() || name.trim().length > 24 || branches(g).some((b) => b.name === name.trim()))
    return 'ตั้งชื่อสาขาใหม่ที่ไม่ซ้ำ'
  if (g.money < E.branch) return 'เงินกองกลางไม่พอเปิดสาขา'
  const c: Company = (g.company ??= { others: [], awards: [], goals: [] })
  B.preserveWeek(g)
  const b = M.createGame(name.trim())
  b.uid = g.uid
  b.branch = B.nextId(g)
  b.calendar = C.create(g.calendar?.opening, location, M.day(g))
  b.time = g.time
  b.speed = g.speed
  b.seed = (b.seed + b.branch * 107) >>> 0
  b.absent = true
  b.nextWalk = g.time + guestData.arrivals.branchFirst
  b.guests = []
  b.actors[0].current = null
  b.actors[0].path = []
  b.rooms[0].dirt.fill(0)
  b.daily.opening = b.all.opening = g.money
  b.actors.push(M.createActor(2))
  b.autoDesk = true
  b.actors[0].xy = [...M.desks[0]]
  if (g.office) {
    B.reopen(g, b)
    return ''
  }
  if (g.report) b.report = { ...g.report, earn: 0, spend: 0, guests: 0, work: 0, week: false }
  c.others.push(b)
  B.capital(g, 'เปิดสาขา ' + b.name, -E.branch)
  T.manageXP(g)
  M.note(g, 'เปิด ' + b.name + ' พร้อมพนักงานต้อนรับแล้ว')
  return ''
}
export function switchView(g: Game, id: number) {
  const c = g.company
  if (!c || branchId(g) === id) return ''
  const index = c.others.findIndex((b) => branchId(b) === id)
  if (index < 0) return 'ไม่พบสาขา'
  sync(g)
  const b = c.others[index],
    prior = { ...g }
  delete prior.company
  delete prior.decisionHold
  delete prior.folded
  const hold = g.decisionHold,
    folded = g.folded
  const clear = (o: Game) => {
    for (const k of Object.keys(o)) Reflect.deleteProperty(o, k)
  }
  clear(g)
  Object.assign(g, b, { company: c, decisionHold: hold, folded })
  c.others[index] = prior
  M.note(g, 'กำลังดู ' + g.name)
  return ''
}
export function travel(g: Game, id: number) {
  const c = g.company,
    from = branches(g).find(availableOwner),
    to = branches(g).find((b) => branchId(b) === id)
  if (!c || !from || !to || from === to || c.journey) return 'เลือกสาขาอื่นที่ต้องการเดินทางไป'
  const a = from.actors[0]
  if (repairing(from, a)) return 'รอให้เจ้าของซ่อมเสร็จก่อน'
  if (a.current) {
    const task = a.current
    const others = from.actors.slice(1)
    const person = others.find((o) => !o.current && ready(from, o, task.kind === 'serve' ? 2 : 1))
    if (task.kind !== 'rest' && !others.some((o) => M.jobs(o).includes(task))) {
      if (person) M.start(person, task)
      else if (task.kind === 'serve') return 'รับแขกให้เสร็จก่อนเดินทาง'
      else a.held.push(task)
    }
    M.start(a, undefined)
  }
  from.absent = true
  c.journey = { from: branchId(from), to: id, end: g.time + E.travelMinutes }
  M.note(g, 'ออกเดินทางไป ' + to.name)
  return ''
}
export function advanceTrip(g: Game) {
  const t = g.company?.journey
  if (!t || t.end > g.time) return
  const from = branches(g).find((b) => branchId(b) === t.from)!,
    to = branches(g).find((b) => branchId(b) === t.to)!
  T.ownerMove(from, to)
  const owner = to.actors[0]
  owner.energy = from.actors[0].energy
  owner.xy = [67, 461]
  to.absent = false
  if (!owner.current) M.next(owner)
  delete g.company!.journey
  M.note(g, 'เจ้าของถึง ' + to.name + ' แล้ว')
}
export function recordGuest(g: Game, v: Guest) {
  const s = state(g)
  if (v.returning || (!v.names && s.visits.includes(v.face))) s.returning++
  else if (!s.visits.includes(v.face)) s.visits.push(v.face)
  const r = M.getRoom(g, v.room)
  const perks = benefits(g)
  const base = baseEstimate(r)
  const fair = adjusted(base, perks.priceAt(floorNo(r.no)))
  // The premium justifies a higher asking price. Don't also count it as a discount.
  const difference = v.rate < base ? base - v.rate : Math.min(0, fair - v.rate)
  const review = E.baseStars + Math.round(difference / E.bahtPerStar) + perks.review
  s.stars = Math.round((s.stars + Math.max(1, Math.min(5, review))) * 100) / 100
}
export function goals(g: Game) {
  const all = branches(g)
  const sum = (f: (b: Game) => number) => all.reduce((a, b) => a + f(b), 0)
  const history = g.company?.history ?? []
  const reviews =
      Math.round((sum((b) => b.site?.stars || 0) + history.reduce((a, b) => a + b.stars, 0)) * 100) / 100,
    visits = sum((b) => b.all.guests) + history.reduce((a, b) => a + b.visits, 0)
  return [
    { ...rewards[0], value: visits },
    { ...rewards[1], value: sum((b) => b.rooms.filter((r) => rentable(r)).length) },
    {
      ...rewards[2],
      value: sum((b) => b.all.earn - b.all.spend) + history.reduce((a, b) => a + b.profit, 0),
    },
    {
      ...rewards[3],
      value: sum((b) => b.site?.returning || 0) + history.reduce((a, b) => a + b.returning, 0),
    },
    { ...rewards[4], value: all.length },
    { ...rewards[5], value: reviews },
    {
      ...rewards[6],
      value: Math.floor(all.reduce((a, b) => a + T.satisfaction(b), 0) / Math.max(1, all.length)),
    },
    {
      ...rewards[7],
      value:
        g.money +
        sum(
          (b) =>
            b.rooms.reduce((v, r) => v + estimate(r, b) * E.valuePerRoomRate, 0) +
            (b.site?.inventory ?? []).reduce((v, p) => v + receipt(p), 0),
        ),
    },
  ]
}
export function award(g: Game, i: number) {
  const a = goals(g)[i],
    c: Company = (g.company ??= { others: [], awards: [], goals: [] })
  if (!a || a.value < a.target || c.awards.includes(i)) return 'ยังไม่ถึงเป้าหมายหรือรับรางวัลแล้ว'
  c.awards.push(i)
  M.money(g, 'รางวัล ' + a.name, a.reward)
  sync(g)
  return ''
}
export const activeCrew = (g: Game, n: number) =>
  g.crew?.to === n ? g.crew : g.extras?.find((c) => c.to === n)
export const duration = (g: Game, n: number) => M.getRoom(g, n).build?.minutes ?? E.renovationMinutes
export function hireCrew(g: Game, n: number) {
  if (!g.renovations.includes(n) || activeCrew(g, n) || M.renovationWait(g, n))
    return 'งานนี้ยังไม่พร้อมให้ช่างเริ่ม'
  if (g.money < E.additionalCrew) return 'เงินไม่พอจ้างทีมเพิ่ม'
  M.money(g, 'ช่างเสริม ' + n, -E.additionalCrew)
  ;(g.extras ??= []).push(M.newCrew(g, 0, n))
  return ''
}
export function advanceExtras(g: Game) {
  for (const c of g.extras ?? []) {
    if (M.crewElapsed(g.time, c) < (c.to ? duration(g, c.to) : 0) && (c.to || M.contractorsOnDuty(g.time)))
      continue
    if (!c.to) {
      g.extras = g.extras!.filter((e) => e !== c)
      continue
    }
    finishBuild(g, M.getRoom(g, c.to))
    g.renovations = g.renovations.filter((n) => n !== c.to)
    B.migrateRoom(g, M.getRoom(g, c.to))
    M.note(g, 'ทีมเสริมทำห้อง ' + c.to + ' เสร็จแล้ว')
    Object.assign(c, M.newCrew(g, c.to, 0))
  }
}
export const furnished = (r: Room) => !r.build && r.layout?.type !== 6
export const rentable = (r: Room) => furnished(r) && (!r.layout || r.layout.type <= 2)
export const ownerRoom = (r: Room) => !r.build && r.layout?.type === 3
export const layoutCapacity = (layout: Layout) =>
  Math.min(
    layout.span ? grid.beds[layout.span] : rules.limits.maxGuestsPerRoom,
    layout.items.reduce((n, item) => n + stockItems[item.kind].seats, 0),
  )
export const capacity = (r: Room) => (r.layout ? layoutCapacity(r.layout) : rules.limits.maxGuestsPerRoom)
export const bedRate = (g: Game, n: number) =>
  ownerRoom(M.getRoom(g, n))
    ? M.getRoom(g, n).layout!.items.some((p) => p.kind === 1)
      ? rest.upgradedBed
      : rest.privateBed
    : rest.guestBed
export const floorNo = (n: number) => Math.floor(n / 100)
export const minCondition = roomTypes.map((r) => r.minCondition)
export const emptyLayout = (): Layout => ({ wide: false, type: 6, items: [] })
export const cells = (l: Layout) => (l.wide ? 6 : 4) * 3
export function preset(type: number, wide: boolean): Layout {
  const kinds = roomTypes[type].furniture
  return {
    type,
    wide,
    items: kinds.map((kind, i) => ({
      kind,
      pos: catalog.layoutPositions[wide ? 'whole' : 'half'][i],
      hp: 100,
    })),
  }
}
function baseEstimate(r: Room) {
  const l = r.layout
  if (!l)
    return (
      (catalog.starterRooms.find((x) => x.no === r.no)?.rate ?? E.defaultRate) +
      (r.upgraded ? E.renovationIncrease : 0)
    )
  if (l.type > 2) return 0
  const add = l.items.reduce((sum, it) => sum + (prices[it.kind] * E.furnitureWeight * it.hp) / 100, 0)
  return (
    Math.round(
      (E.roomBase +
        Math.min(E.floorBonusCap, floorNo(r.no)) * E.floorBonus +
        (l.span ? grid.rates[l.span] : l.wide ? E.wideBonus : 0) +
        add +
        (r.upgraded ? E.renovationIncrease : 0)) /
        E.rateRounding,
    ) * E.rateRounding
  )
}
function adjusted(base: number, percent: number) {
  if (!percent) return base
  return Math.round((base * (100 + percent)) / (100 * E.rateRounding)) * E.rateRounding
}
export function estimate(r: Room, g?: Game) {
  const base = baseEstimate(r)
  return g?.growth && base ? adjusted(base, benefits(g).priceAt(floorNo(r.no))) : base
}
function existingItems(r?: Room) {
  if (!r) return []
  return r.layout?.items ?? catalog.starterFurniture.map((item) => ({ ...item, hp: 100 }))
}
export function quote(g: Game, n: number, l: Layout) {
  const old = M.getRoom(g, n)
  const pool = [...(g.site?.inventory ?? []), ...(old ? existingItems(old) : [])]
  const used: Piece[] = []
  let shopping = 0
  const items = l.items.map((it) => {
    const keep = g.growth ? old?.layout?.items.find((p) => p.kind === it.kind && pool.includes(p)) : undefined
    const pick =
      keep ??
      pool.filter((p) => p.kind === it.kind && p.hp >= minCondition[l.type]).sort((a, b) => a.hp - b.hp)[0]
    if (pick) {
      pool.splice(pool.indexOf(pick), 1)
      used.push(pick)
    } else shopping += prices[it.kind]
    return { ...it, hp: pick?.hp ?? 100 }
  })
  const floor = floorNo(n) > (g.site?.floor ?? 3)
  const construction =
    (floor ? E.floor : 0) +
    (l.type === 6 || Plot.lightEdit(old, l)
      ? 0
      : old && old.layout?.type !== 6
        ? E.refit
        : l.span
          ? grid.prices[l.span]
          : l.wide
            ? E.wholeRoom
            : E.halfRoom)
  const layout = { ...l, items }
  const cost = shopping + construction
  return {
    floor,
    layout,
    used,
    shopping,
    construction,
    cost,
    pool,
    estimated: estimate({ no: n, layout, upgraded: old?.upgraded ?? false } as Room, g),
    minutes:
      (floor ? E.newFloorMinutes : 0) +
      (l.type === 6 ? 0 : old && old.layout?.type !== 6 ? E.refitMinutes : E.newRoomMinutes),
  }
}
export function vacant(g: Game, n: number, wide: boolean, loading = false) {
  const f = floorNo(n),
    slot = n % 100
  const others = g.rooms.filter((o) => o.no !== n && floorNo(o.no) === f)
  return (
    f >= 4 &&
    f <= (loading ? formatLimits.floors : rules.limits.maxFloors) &&
    (slot === 1 || slot === 2) &&
    (!wide || (slot === 1 && !others.length)) &&
    !others.some((r) => r.layout?.wide || r.build?.layout.wide)
  )
}
export function order(g: Game, n: number, l: Layout) {
  const old = M.getRoom(g, n),
    s = state(g),
    q = quote(g, n, l)
  if (!old && floorNo(n) > rules.limits.maxFloors) return 'สร้างได้สูงสุด ' + rules.limits.maxFloors + ' ชั้น'
  if (g.growth) {
    const f = floorNo(n)
    if (
      !Number.isSafeInteger(n) ||
      !validLayout(l) ||
      f < 2 ||
      f > s.floor + 1 ||
      n % 100 < 1 ||
      n % 100 > grid.cells ||
      old?.build ||
      g.renovations.includes(n) ||
      (!old && Plot.roomNo(g, f) !== n)
    )
      return 'พื้นที่นี้ไม่ว่าง'
    if (
      l.type !== 6 &&
      (l.type > 2 ||
        !Plot.fits(g, f, l.slot!, l.span!, n) ||
        (old?.layout && old.layout.type !== 6 && (old.layout.slot !== l.slot || old.layout.span !== l.span)))
    )
      return 'พื้นที่ติดกันไม่พอ'
  } else {
    if (
      !Number.isInteger(n) ||
      !validLayout(l) ||
      !M.desks[n] ||
      (!old && n % 100 === 2 && !M.getRoom(g, n - 1))
    )
      return 'แบบห้องไม่ถูกต้อง'
    if (
      floorNo(n) > s.floor + 1 ||
      ((!old || old.layout?.type === 6) && !vacant(g, n, l.wide)) ||
      (old && old.layout?.type !== 6 && l.wide !== (old.layout?.wide ?? n === 201)) ||
      old?.build ||
      g.renovations.includes(n)
    )
      return 'พื้นที่นี้ไม่ว่าง'
  }
  if ((q.floor && n % 100 !== 1) || g.rooms.some((o) => o.build?.floor && floorNo(o.no) <= floorNo(n)))
    return 'รอช่างต่อชั้นให้เสร็จก่อน'
  if (
    old &&
    old.layout?.type !== 6 &&
    (M.roomTask(g, n) || [...g.guests, ...g.reservations].some((v) => v.room === n) || s.repair?.room === n)
  )
    return 'รอให้งานและการจองเดิมเสร็จก่อนจัดผังใหม่'
  if (l.type === 6 && !q.floor) return 'เลือกประเภทห้อง'
  if (l.type <= 3 && !capacity({ layout: l } as Room)) return 'เพิ่มเตียงก่อนเปิดห้อง'
  if (l.type === 4 && !l.items.some((p) => p.kind === 7)) return 'เพิ่มเครื่องซักผ้า'
  if (old?.layout?.type === 4 && l.type !== 4 && s.laundry.some((l) => l.inside))
    return 'รอให้รอบซักเสร็จก่อน'
  if (q.cost > g.money) return 'เงินไม่พอ'
  const r =
    old ??
    ({
      no: n,
      rate: clampRate(q.estimated || E.defaultRate),
      dirt: [0, 0, 0, 0, 0],
      stay: null,
      light: 'auto',
      upgraded: false,
    } as Room)
  if (!old) g.rooms.push(r)
  if (g.growth && Plot.lightEdit(old, l)) {
    s.inventory = q.pool
    r.layout = q.layout
    if (!r.custom) r.rate = clampRate(q.estimated)
    if (q.cost) M.money(g, 'ตกแต่งห้อง ' + n, -q.cost)
    T.manageXP(g)
    return ''
  }
  const used = q.used.filter((p) => s.inventory.includes(p))
  s.inventory = s.inventory.filter((p) => !used.includes(p))
  r.build = { floor: q.floor, cost: q.cost, minutes: q.minutes, layout: q.layout, used, existing: !!old }
  g.renovations.push(n)
  M.money(g, 'สั่งก่อสร้าง ' + n, -q.cost)
  T.manageXP(g)
  return ''
}
export function cancelOrder(g: Game, n: number) {
  const r = M.getRoom(g, n),
    o = r.build!
  state(g).inventory.push(...o.used)
  if (!o.existing) g.rooms = g.rooms.filter((other) => other !== r)
  delete r.build
  g.renovations = g.renovations.filter((x) => x !== n)
  M.money(g, 'ยกเลิกการก่อสร้าง ' + n, o.cost)
  return ''
}
export function finishBuild(g: Game, r: Room) {
  const o = r.build
  if (!o) {
    r.upgraded = true
    return
  }
  const s = state(g)
  if (o.floor) s.floor = Math.max(s.floor, floorNo(r.no))
  const old = o.existing ? [...existingItems(r)] : []
  const held = [...o.used]
  for (const i of o.layout.items) {
    const j = held.findIndex((p) => p.kind === i.kind && p.hp === i.hp)
    if (j >= 0) {
      held.splice(j, 1)
      continue
    }
    const k = old.findIndex((p) => p.kind === i.kind && p.hp === i.hp)
    if (k >= 0) old.splice(k, 1)
  }
  s.inventory.push(...old)
  r.layout = o.layout
  if (!r.custom) r.rate = clampRate(estimate(r, g) || E.defaultRate)
  delete r.build
  if (g.business) g.business.vacated = g.business.vacated.filter((n) => n !== r.no)
}
export const validRate = (n: number) => Number.isInteger(n) && n >= E.minRate && n <= E.maxRate
export const rateHint = () => 'กรอกราคา ' + M.price(E.minRate) + ' ถึง ' + M.price(E.maxRate) + ' บาท'
export const clampRate = (n: number) => Math.max(E.minRate, Math.min(E.maxRate, n))
export function setRates(g: Game, n: number, rate: number, scope: number, overwrite = false) {
  if (!validRate(rate)) return rateHint()
  const base = M.getRoom(g, n)
  for (const r of g.rooms) {
    const match =
      scope === 1
        ? floorNo(r.no) === floorNo(n)
        : scope === 2
          ? (r.layout?.type ?? 0) === (base.layout?.type ?? 0)
          : r === base
    if (rentable(r) && match && (!scope || overwrite || !r.custom)) {
      r.rate = rate
      r.custom = !scope
    }
  }
  T.manageXP(g)
  return ''
}

export function wear(r: Room, v: Guest) {
  if (!r.layout || r.build) return
  for (const p of r.layout.items) {
    const loss = Math.ceil(
      (v.kind === 2 ? E.rushedWear : 1) *
        M.partySize(v) *
        v.nights *
        (prices[p.kind] >= E.qualityPrice ? 1 : E.cheapWear),
    )
    p.hp = Math.max(0, p.hp - loss)
  }
}
export function receipt(p: Piece) {
  return Math.floor((prices[p.kind] * E.resaleRatio * p.hp) / 100)
}
export const repairPrice = (p: Piece) => Math.ceil((prices[p.kind] * (100 - p.hp) * E.repairRatio) / 100)
const repairCost = (p: Piece, a: Actor) =>
  a.role ? repairPrice(p) : Math.ceil(repairPrice(p) * E.ownerRepairRatio)
export function warehouse(g: Game, index: number, sell: boolean) {
  const s = state(g),
    p = s.inventory[index]
  if (!p) return 'ไม่พบของในคลัง'
  if (sell) {
    M.money(g, 'ขาย ' + furniture[p.kind], receipt(p))
    s.inventory.splice(index, 1)
  } else {
    const cost = repairPrice(p)
    if (cost > g.money) return 'เงินไม่พอซ่อม'
    M.money(g, 'ซ่อม ' + furniture[p.kind], -cost)
    p.hp = 100
  }
  return ''
}
const canRepair = (g: Game, a: Actor) => T.onDuty(g, a) && (!g.growth || !a.role || T.canHelp(g, a, 3))
export const repairing = (g: Game, a: Actor) =>
  g.site?.repair?.who === M.workerId(a) && (!g.growth || canRepair(g, a))
function routeRepair(g: Game, a: Actor, n: number) {
  if (g.growth) {
    delete a.planned
    Lift.journey(g, a, Plot.target(g, n), 'repair' + n)
  } else a.path = M.route(a.xy, M.desks[n])
}
export function fix(g: Game, n: number, pos: number, tech?: Actor) {
  const s = state(g),
    r = M.getRoom(g, n),
    item = r?.layout?.items.find((p) => p.pos === pos),
    a = tech ?? g.actors[0]
  if (
    !item ||
    item.hp >= 100 ||
    r.stay ||
    g.guests.some((v) => v.room === n) ||
    r.build ||
    s.repair ||
    M.roomTask(g, n) ||
    g.renovations.includes(n)
  )
    return 'ห้องหรือช่างยังไม่ว่าง'
  if (a.current || !canRepair(g, a)) return 'รอให้ผู้ซ่อมว่างก่อน'
  const cost = repairCost(item, a)
  if (cost > g.money) return 'เงินไม่พอซ่อม'
  M.money(g, 'ซ่อม ' + furniture[item.kind] + ' ห้อง ' + n, -cost)
  s.repair = { room: n, pos, who: M.workerId(a), done: 0, cost }
  routeRepair(g, a, n)
  return ''
}
export function need(g: Game) {
  const s = state(g)
  const soon = [
    ...g.guests.filter((v) => v.booked),
    ...g.reservations.filter(
      (v) => (v.due - 1) * 1440 + M.arrivalMinute(v) - g.time <= service.laundryForecastMinutes,
    ),
  ]
  const due = soon.reduce(
    (t, v) => Math.min(t, (v.due - 1) * 1440 + M.arrivalMinute(v)),
    g.time + service.laundryForecastMinutes,
  )
  const by = Math.max(g.time + service.outsourcedWashMinutes, due)
  const back = s.laundry.filter((l) => l.due <= by).reduce((a, l) => a + l.count, 0)
  const clean = M.stock(g).linen
  const want = Math.max(0, soon.length * service.linenPerRoom + s.reserve - clean - back)
  return { booked: soon.length, clean, back, want, by }
}
export function wash(g: Game, count: number, inside: boolean, worker?: Actor) {
  const s = state(g)
  if (count < 1 || !Number.isInteger(count) || g.dirty < count) return 'ไม่มีผ้าพอสำหรับรอบนี้'
  if (inside && count > service.washLoad) return 'ซักได้รอบละ ' + service.washLoad + ' ชุด'
  if (inside && (!hasFacility(g, 'laundry') || s.laundry.some((l) => l.inside)))
    return 'ห้องซักรีดยังไม่พร้อม'
  const cost = count * (inside ? E.inHouseWash : E.outsourcedWash)
  if (cost > g.money && g.linen) return 'เงินไม่พอ'
  M.money(g, inside ? 'ซักในโรงแรม' : 'ส่งร้านซักรีด', -cost)
  g.dirty -= count
  s.laundry.push({
    count,
    inside,
    who: inside && worker ? M.workerId(worker) : undefined,
    due:
      g.time +
      (inside
        ? Math.ceil(service.inHouseWashMinutes * (B.feature(g, 4)?.premium ? B.config.washFactor : 1))
        : service.outsourcedWashMinutes),
  })
  return ''
}
function resetBudget(g: Game) {
  const s = state(g)
  s.used = [0, 0, 0]
  s.spent = 0
  s.day = M.day(g)
  s.blocked = []
}
function notice(g: Game, i: number, title: string) {
  const s = state(g),
    level = s.alerts[i]
  s.events.unshift(M.timeText(g.time % 1440) + ' · ' + title)
  s.events.length = Math.min(s.events.length, rules.history.events)
  if (level === 1) M.note(g, title)
  if (level === 2) raise(g, 'info:' + i, title, 'บันทึกในประวัติของสาขาแล้ว', 'รับทราบ', 'ปิด')
}
function runAuto(
  g: Game,
  code: string,
  amount: number,
  urgent: boolean,
  run: () => string,
  approval?: Alert,
) {
  const s = state(g),
    i = Number(code.split(':')[1])
  if (amount <= 0 || s.blocked.includes(code)) return
  const title = ['ซ่อมเฟอร์นิเจอร์', 'เติมของใช้', 'ส่งผ้าไปร้าน'][i]
  const overBudget = s.used[i] + amount > s.limits[i] || amount > budgetLeft(g)
  // A later reservation can change the price. Older saves have no approved amount.
  if (approval ? amount > (approval.amount ?? 0) : overBudget) {
    if (approval || urgent)
      raise(g, code, title + (approval ? ' · ยืนยันยอดใหม่' : ' · เกินงบ'), amount, 'อนุมัติ', 'พักไว้')
    else {
      s.blocked.push('notice:' + code)
      notice(g, 0, title + ' รอวงเงิน')
    }
    return
  }
  const error = run()
  if (!error) s.used[i] += amount
  else {
    notice(g, 0, error)
    s.blocked.push(code)
  }
}
function repairWorker(g: Game) {
  const a = M.automaticWorker(g, 3)
  // Operations run before check-in. Do not tie up the only receptionist
  // on a repair while a group needs the counter.
  if (
    g.growth &&
    a &&
    (!a.role || a.role === 2) &&
    g.guests.some((v) => (!v.online || v.booked) && !M.guestJob(g, v))
  )
    return
  return a
}
function automatic(g: Game, approval?: Alert) {
  const s = state(g)
  const urgent =
    g.guests.some((v) => v.lounge || v.booked) ||
    g.reservations.some((v) => (v.due - 1) * 1440 + M.arrivalMinute(v) - g.time < service.urgentWithin)
  function auto(code: string, amount: number, action: () => string) {
    if (approval && approval.key !== code) return
    if (!approval && !urgent && s.blocked.includes('notice:' + code)) return
    runAuto(g, code, amount, urgent, action, approval)
  }
  const kits = M.stock(g).kits
  if (s.system && s.autoBuy && kits <= s.reorder) {
    const count = Math.max(0, s.fill - kits)
    auto('auto:1', count * E.serviceKit, () => {
      if (g.money < count * E.serviceKit && g.kits > 0) return 'เงินไม่พอเติมของ'
      g.kits += count
      M.money(g, 'สั่งของอัตโนมัติ ' + count + ' ชุด', -E.serviceKit * count)
      return ''
    })
  }
  if (s.autoWash && hasFacility(g, 'laundry') && g.dirty > 0) {
    const a = M.automaticWorker(g, 4)
    if (
      !approval &&
      a &&
      !s.laundry.some((l) => l.inside) &&
      g.time + service.inHouseWashMinutes <= need(g).by
    ) {
      const count = Math.min(g.dirty, service.washLoad)
      if (budgetLeft(g) >= count * E.inHouseWash) wash(g, count, true, a)
    }
    const n = Math.min(g.dirty, need(g).want)
    if (n) auto('auto:2', E.outsourcedWash * n, () => wash(g, n, false))
  }
  if (s.autoRepair && s.tools && !s.repair) {
    const tech = repairWorker(g)
    if (tech)
      for (const r of g.rooms) {
        if (
          r.build ||
          r.stay ||
          M.roomTask(g, r.no) ||
          g.renovations.includes(r.no) ||
          g.guests.some((v) => v.room === r.no)
        )
          continue
        const p = r.layout?.items.find((it) => it.hp < s.threshold)
        if (p) {
          auto('auto:0:' + r.no + ':' + p.pos, repairCost(p, tech), () => fix(g, r.no, p.pos, tech))
          break
        }
      }
  }
}
export function inNight(g: Game) {
  const hour = (Math.floor(g.time / 60) + rules.clock.dayStartHour) % 24,
    s = g.site
  if (!s) return false
  return s.shiftStart < s.shiftEnd
    ? hour >= s.shiftStart && hour < s.shiftEnd
    : hour >= s.shiftStart || hour < s.shiftEnd
}
export function afterWalk(g: Game, v: Guest) {
  const s = g.site
  if (!s || !s.night || !inNight(g)) return
  if (M.automaticWorker(g, 2)) return
  if (g.growth && (!availableOwner(g) || g.actors[0].current?.kind === 'serve'))
    return notice(g, 1, 'มีแขกกลางคืนรอคนรับที่เคาน์เตอร์')
  if (s.wake === 2 || (s.wake === 1 && v.booked))
    raise(
      g,
      'wake:' + v.id,
      'แขกกลางคืน · ' + guestName(v),
      'ให้เจ้าของรับแขกที่เคาน์เตอร์ตอนนี้หรือไม่',
      'รับแขก',
      'รอก่อน',
    )
  else notice(g, 1, 'มีแขกกลางคืนที่เคาน์เตอร์')
}
export const discountRoom = (g: Game, v: Guest) => M.allowed(g, v).sort((a, b) => a.rate - b.rate)[0]
export function answer(g: Game, yes: boolean) {
  const p = g.pending?.shift()
  if (!p) return
  const [kind, no] = p.key.split(':')
  const v = g.guests.find((v) => v.id === Number(no))
  if (kind === 'team') T.teamAnswer(g, p.key, yes)
  if (kind === 'auto') {
    if (yes) automatic(g, p)
    else state(g).blocked.push(p.key)
  }
  if (kind === 'wake' && yes && v) {
    const room = M.allowed(g, v)[0]
    if (!room) M.note(g, 'ยังไม่มีห้องพร้อม')
    else {
      const err = M.serve(g, v, room.no, true)
      if (err) M.note(g, err)
    }
  }
  if (kind === 'request' && v) {
    if (!yes || M.shiftBooking(g, v)) M.decline(g, v)
  }
  if (kind === 'discount' && v) {
    if (!yes) M.decline(g, v)
    else {
      const r = discountRoom(g, v)
      if (r) {
        M.book(g, v, r.no, v.budget)
      }
    }
  }
}
export function operations(g: Game, dt: number, paused = false) {
  const s = g.site
  if (!s) return
  if (s.day !== M.day(g)) resetBudget(g)
  const queue = s.laundry
  for (const l of queue)
    if (l.due <= g.time) {
      g.linen += l.count
      if (l.inside) {
        const a =
          l.who === undefined ? M.automaticWorker(g, 4) : g.actors.find((a) => M.workerId(a) === l.who)
        if (a) T.completed(g, a, 4)
      }
      notice(g, 2, 'ได้ผ้าสะอาด ' + l.count + ' ชุด')
    }
  if (queue.length) s.laundry = queue.filter((l) => l.due > g.time)
  if (paused) return
  const job = s.repair
  if (job) {
    let a = g.actors.find((a) => M.workerId(a) === job.who)
    if (g.growth && (!a || !canRepair(g, a) || a.current)) {
      const next = repairWorker(g)
      if (next) {
        job.who = M.workerId(next)
        routeRepair(g, next, job.room)
        a = next
      }
    }
    if (!a) {
      delete s.repair
      M.money(g, 'ยกเลิกงานซ่อม', job.cost)
    } else if (!a.path.length && !a.current && canRepair(g, a)) {
      const dest = g.growth ? Plot.target(g, job.room) : M.desks[job.room]
      if (a.xy[0] !== dest[0] || a.xy[1] !== dest[1]) routeRepair(g, a, job.room)
      else if ((job.done += dt * T.efficiency(g, a)) >= service.repairMinutes) {
        const p = M.getRoom(g, job.room).layout!.items.find((p) => p.pos === job.pos)!
        p.hp = 100
        const room = M.getRoom(g, job.room)
        delete s.repair
        B.migrateRoom(g, room)
        T.completed(g, a, 3)
        M.note(g, 'ซ่อมห้อง ' + job.room + ' เสร็จแล้ว')
      }
    }
  }
  if (g.time - s.lastScan >= service.scanMinutes) {
    s.lastScan = g.time
    automatic(g)
  }
}
export function validPiece(p: Piece) {
  return (
    Number.isInteger(p.kind) &&
    p.kind >= 0 &&
    p.kind < prices.length &&
    Number.isInteger(p.hp) &&
    p.hp >= 0 &&
    p.hp <= 100 &&
    Number.isInteger(p.pos) &&
    p.pos >= 0 &&
    p.pos < 18
  )
}
export function validLayout(l: Layout) {
  return (
    Number.isInteger(l.type) &&
    l.type >= 0 &&
    l.type < categories.length &&
    typeof l.wide === 'boolean' &&
    Array.isArray(l.items) &&
    l.items.every((p) => validPiece(p) && p.pos < cells(l)) &&
    new Set(l.items.map((i) => i.pos)).size === l.items.length
  )
}

export function showcase(name: string) {
  const g = M.createGame(name)
  g.money = g.daily.opening = g.all.opening = E.showcaseCash
  g.guests = []
  g.actors[0].current = null
  g.actors[0].xy = [...M.desks[0]]
  g.rooms[0].dirt.fill(0)
  g.nextWalk = sample.nextWalk
  g.nextNet = sample.nextBooking
  if (rules.limits.maxStaffPerBranch >= 2) g.actors.push(M.createActor(1))
  g.actors.push(M.createActor(2))
  g.computer = g.autoClean = g.autoDesk = g.autoBook = true
  const s = state(g)
  if (rules.limits.maxFloors < 4) return g
  s.floor = 4
  s.system = true
  s.tools = true
  s.inventory = sample.bedConditions.map((hp) => ({ kind: 1, hp, pos: 0 }))
  for (const [no, type] of [
    [401, 2],
    [402, 4],
  ]) {
    const r: Room = {
      no,
      rate: sample.rate,
      layout: preset(type, false),
      light: 'auto',
      stay: null,
      dirt: [0, 0, 0, 0, 0],
      upgraded: false,
    }
    g.rooms.push(r)
  }
  for (const r of g.rooms) B.migrateRoom(g, r)
  B.reuse(g, 402, false)
  return g
}
export function validate(g: Game) {
  const int = (v: number, max = 1e9) => Number.isInteger(v) && v >= 0 && v <= max
  const s = g.site
  if (g.absent !== undefined && typeof g.absent !== 'boolean') return false
  if (g.rooms.some((r) => r.custom !== undefined && typeof r.custom !== 'boolean')) return false
  if (s) {
    if (
      ![s.tools, s.system, s.autoBuy, s.autoRepair, s.autoWash].every((v) => typeof v === 'boolean') ||
      !Number.isFinite(s.lastScan)
    )
      return false
    if (
      ![s.night, s.wake, s.fullPolicy, ...s.alerts].every((v) => int(v, 2)) ||
      !int(s.shiftStart, 23) ||
      !int(s.shiftEnd, 23)
    )
      return false
    if (s.view !== undefined && !int(s.view, formatLimits.floors - 3)) return false
    if (
      !int(s.floor, formatLimits.floors) ||
      s.floor < 3 ||
      !s.inventory.every(validPiece) ||
      !s.plans.every(validLayout) ||
      !s.laundry.every(
        (l) =>
          int(l.count) &&
          Number.isFinite(l.due) &&
          typeof l.inside === 'boolean' &&
          (l.who === undefined || (l.inside && int(l.who))),
      )
    )
      return false
    if (
      !Number.isFinite(s.stars) ||
      s.stars < 0 ||
      s.stars > 1e9 ||
      Math.round(s.stars * 100) / 100 !== s.stars ||
      ![
        s.day,
        s.budget,
        s.spent,
        s.reorder,
        s.fill,
        s.reserve,
        s.threshold,
        s.night,
        s.wake,
        s.fullPolicy,
        s.shiftStart,
        s.shiftEnd,
        s.returning,
        ...s.visits,
      ].every((n) => int(n))
    )
      return false
    if (
      ![s.used, s.limits, s.alerts].every((a) => a.length === 3 && a.every((n) => int(n))) ||
      ![...s.events, ...s.blocked].every((v) => typeof v === 'string')
    )
      return false
    if (
      s.repair &&
      !g.rooms.find((r) => r.no === s.repair?.room)?.layout?.items.some((p) => p.pos === s.repair?.pos)
    )
      return false
  }
  if (
    g.pending &&
    !g.pending.every(
      (p) =>
        [p.key, p.title, p.detail, p.yes, p.no].every((t) => typeof t === 'string' && t.length <= 1000) &&
        Number.isFinite(p.at) &&
        (p.amount === undefined ||
          (p.key.startsWith('auto:') &&
            int(p.amount) &&
            p.amount > 0 &&
            p.detail === approvalDetail(p.amount))),
    )
  )
    return false
  if (
    g.extras &&
    !g.extras.every(
      (c) =>
        Number.isFinite(c.started) &&
        c.started <= g.time &&
        (!c.from || M.getRoom(g, c.from)) &&
        (!c.to || g.renovations.includes(c.to)) &&
        c.from !== c.to,
    )
  )
    return false
  const active = [g.crew, ...(g.extras ?? [])].flatMap((c) => (c?.to ? [c.to] : []))
  if (new Set(active).size !== active.length) return false
  for (const [i, r] of g.rooms.entries()) {
    if (
      (r.layout && !validLayout(r.layout)) ||
      (r.build &&
        (!validLayout(r.build.layout) ||
          !int(r.build.cost) ||
          !int(r.build.minutes) ||
          !r.build.used.every(validPiece) ||
          !g.renovations.includes(r.no)))
    )
      return false
    if (g.growth && !g.office) {
      if (!Plot.validRoom(g, r, (s?.floor ?? 3) + (r.build?.floor ? 1 : 0))) return false
      continue
    }
    if (
      i >= 3 &&
      (!s ||
        !M.desks[r.no] ||
        (!r.layout && !r.build) ||
        floorNo(r.no) > s.floor + (r.build?.floor ? 1 : 0) ||
        !vacant(g, r.no, !!(r.build?.layout ?? r.layout)?.wide, true))
    )
      return false
  }
  return true
}
