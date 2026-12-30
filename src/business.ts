import * as M from './game'
import type { Game, Actor, Guest, Room } from './game'
import * as X from './world'
import * as T from './team'
import * as C from './calendar'
import * as Market from './market'
import { value as groundsValue } from './grounds'
import { rules, economy as E } from './data'
import config from '../data/business.json'
export { config }
export type Business = {
  mode: 'open' | 'closing' | 'selling' | 'paused'
  facilities: { type: number; premium: boolean; items: X.Piece[] }[]
  vacated: number[]
  leave: Record<number, number>
}
export type Archive = {
  id: number
  name: string
  day: number
  price: number
  stars: number
  returning: number
  visits: number
  profit: number
  days: C.Daily[]
}
export type Finance = {
  companyName?: string
  market?: Market.Market
  history?: Archive[]
  capital?: Game['log']
  firstWeek?: NonNullable<Game['week']>
  workEnd?: number
  loan?: { remaining: number; instalment: number; next: number }
  officeDays?: C.Daily[]
}
export const state = (g: Game): Business =>
  (g.business ??= { mode: 'open', facilities: [], vacated: [], leave: {} })
export const closed = (g: Game) => !!g.office || (!!g.business && g.business.mode !== 'open')
export const feature = (g: Game, type: number) => g.business?.facilities.find((f) => f.type === type)
export const bedRecovery = (g: Game) =>
  feature(g, 3)?.premium ? rules.owner.upgradedBed : rules.owner.privateBed
export function buy(g: Game, type: number, upgrade: boolean) {
  const cfg = config.facilities.find((f) => f.type === type),
    existing = feature(g, type)
  if (!cfg || !!existing !== upgrade || existing?.premium || g.office) return 'ไม่สามารถซื้อรายการนี้ได้'
  const amount = upgrade ? cfg.upgrade : cfg.cost
  if (amount > g.money) return 'เงินกองกลางไม่พอ'
  M.money(g, (upgrade ? 'อัปเกรด' : 'สร้าง') + cfg.name, -amount)
  if (existing) existing.premium = true
  else state(g).facilities.push({ type, premium: false, items: [] })
  return ''
}
export function privateRest(g: Game) {
  if (!feature(g, 3)) return 'สร้างห้องพักเจ้าของก่อน'
  const error = M.rest(g, 0)
  if (error) return error
  const a = g.actors[0],
    job = M.jobs(a).find((j) => j.kind === 'rest')!
  job.privateRest = true
  if (a.current === job) M.start(a, job)
  return ''
}
export function migrateRoom(g: Game, r: Room) {
  const l = r.layout
  if (
    !l ||
    r.build ||
    ![3, 4, 5].includes(l.type) ||
    g.renovations.includes(r.no) ||
    g.site?.repair?.room === r.no
  )
    return
  const s = state(g),
    existing = feature(g, l.type)
  if (existing) X.state(g).inventory.push(...l.items)
  else
    s.facilities.push({
      type: l.type,
      premium: l.type === 3 && l.items.some((p) => p.kind === 1),
      items: l.items,
    })
  for (const a of g.actors)
    for (const j of M.jobs(a))
      if (j.room === r.no && j.kind === 'rest') {
        j.room = 0
        j.privateRest = true
        if (a.current === j) M.start(a, j)
      }
  r.layout = { ...X.emptyLayout(), wide: l.wide }
  if (!s.vacated.includes(r.no)) s.vacated.push(r.no)
}
export function reuse(g: Game, no: number, room: boolean) {
  const s = state(g),
    r = M.getRoom(g, no)
  if (!s.vacated.includes(no) || !r || r.build || r.layout?.type !== 6) return 'พื้นที่ถูกใช้งานแล้ว'
  s.vacated = s.vacated.filter((n) => n !== no)
  if (room) {
    r.layout = X.preset(0, r.layout.wide)
    r.dirt.fill(0)
    r.rate = X.clampRate(X.estimate(r, g))
  }
  return ''
}
export function migrate(g: Game, opening: string) {
  if (!C.validISO(opening)) return 'กรุณาตรวจสอบวันที่'
  for (const b of X.branches(g)) {
    b.calendar ??= C.create(opening, 0, M.day(b))
    const people = [...b.guests, ...b.reservations, ...b.rooms.flatMap((r) => (r.stay ? [r.stay] : []))]
    for (const v of people) CName(v, b.seed + v.id)
    for (const h of b.history) CName(h, b.seed + h.guest)
    for (const u of b.bookingUpdates) CName(u, b.seed + Math.floor(u.at))
    T.migrateTeamNames(b)
    for (const r of b.rooms) migrateRoom(b, r)
  }
  return ''
}
import { ensureNames, type Person } from './identity'
function CName(v: { face: number; people?: number; names?: Person[] }, seed: number) {
  if (!v.names) ensureNames(v, seed, 0, true)
}
export function startClosing(g: Game, mode: Business['mode']) {
  if (g.office) return 'ไม่มีโรงแรม'
  // Preparing a closure turns away unbooked guests. Do not discard someone
  // whose price or dates are still awaiting a decision in the folded panel.
  if (
    g.growth &&
    mode !== 'open' &&
    ((g.issue && g.issue.type !== 'wage') || g.pending?.some((p) => /^(wake|request|discount):/.test(p.key)))
  )
    return 'ตอบเรื่องแขกที่ค้างอยู่ก่อนหยุดรับจอง'
  const s = state(g)
  if (mode === 'paused') {
    const err = canFinish(g, false)
    if (err) return err
    if (s.mode !== 'closing') return 'เลือกพักกิจการก่อน'
    for (const a of g.actors.slice(1)) s.leave[M.workerId(a)] ??= 100
  }
  if (mode === 'open') {
    s.leave = {}
    g.nextWalk = g.time + rules.start.nextWalk
    g.nextNet = g.time + rules.showcase.nextBooking
  } else {
    for (const v of [...g.guests]) if (!v.booked && !v.lounge && !M.guestJob(g, v)) M.decline(g, v)
  }
  s.mode = mode
  return ''
}
export const leaveWages = (g: Game) =>
  g.actors
    .slice(1)
    .reduce(
      (sum, a) => sum + Math.ceil((T.employeeWage(g, a) * (g.business?.leave[M.workerId(a)] ?? 100)) / 100),
      0,
    )
export function negotiate(g: Game, a: Actor, percent: number) {
  if (!a?.role || !closed(g) || !config.leaveOffers.includes(percent)) return 'เงื่อนไขไม่ถูกต้อง'
  if (percent < config.minimumLeave) return 'พนักงานปฏิเสธค่าแรงระหว่างพักงาน ลองเสนอเพิ่ม'
  state(g).leave[M.workerId(a)] = percent
  return ''
}
export const termination = (g: Game, a: Actor) => T.employeeWage(g, a) * config.severanceDays
export function staffChange(g: Game, id: number, to?: Game) {
  const a = g.actors.find((a) => M.workerId(a) === id)
  if (!a?.role || !closed(g)) return 'ไม่พบพนักงาน'
  if (M.jobs(a).length || X.repairing(g, a)) return 'ให้พนักงานส่งต่องานก่อน'
  if (to) {
    if (to === g || closed(to)) return 'เลือกสาขาที่เปิดอยู่'
    const error = T.transferMember(g, to, a)
    if (error) return error
  } else {
    M.money(g, 'ชดเชยเลิกจ้าง', -termination(g, a))
    T.releaseMember(g, a)
  }
  delete state(g).leave[id]
  if (!T.staffAssigned(g, 2)) g.autoBook = g.autoDesk = false
  if (!T.staffAssigned(g, 1)) g.autoClean = false
  return ''
}
export const compensation = (v: Guest) => Math.ceil(C.total(v) * config.compensationPerNight)
export function cancel(g: Game, v: Guest) {
  if (!closed(g) || !g.reservations.includes(v)) return 'ไม่พบยอดจอง'
  g.reservations = g.reservations.filter((o) => o !== v)
  M.money(g, 'ชดเชยการยกเลิกจอง ' + v.room, -compensation(v))
  const s = X.state(g)
  s.stars = Math.max(0, Math.round((s.stars - config.reputationLoss) * 100) / 100)
  return ''
}
export function moveBooking(g: Game, v: Guest, to: Game) {
  if (!g.reservations.includes(v) || !closed(g) || !to || closed(to) || g === to) return 'ย้ายการจองไม่ได้'
  const next = { ...v, room: 0, booked: false, tried: [], id: to.seq + 1 }
  const room = M.allowed(to, next).find((r) => r.no && !to.renovations.includes(r.no))
  if (!room) return 'สาขาปลายทางไม่มีห้องที่พร้อมตามวันที่จอง'
  const id = X.branchId(to)
  if (v.declinedMove?.includes(id)) return 'แขกเคยปฏิเสธสาขานี้แล้ว'
  if ((((Math.imul(v.id, 7919) + id * 31) >>> 0) % 100) / 100 >= config.moveAcceptance) {
    ;(v.declinedMove ??= []).push(id)
    M.note(g, 'แขกปฏิเสธการย้าย เลือกรอหรือยกเลิกพร้อมชดเชย')
    return ''
  }
  g.reservations = g.reservations.filter((o) => o !== v)
  to.reservations.push({ ...v, id: ++to.seq, room: room.no, tried: [], declinedMove: undefined })
  M.note(g, 'ย้ายยอดจองไป ' + to.name + ' แล้ว')
  return ''
}
export function moveAssets(g: Game, to: Game) {
  if (!to || to === g || !closed(g) || closed(to)) return 'เลือกปลายทางที่เปิดอยู่'
  X.state(to).inventory.push(...X.state(g).inventory.splice(0))
  for (const k of ['linen', 'kits', 'dirty'] as const) {
    to[k] += g[k]
    g[k] = 0
  }
  return ''
}
export const maintenance = (g: Game) => (g.site?.floor ?? 3) * config.maintenancePerFloor
export function dailyCosts(g: Game) {
  if (g.business?.mode === 'paused') M.money(g, 'บำรุงรักษาสาขาที่พักกิจการ', -maintenance(g), M.day(g) - 1)
}
export function canFinish(g: Game, sale: boolean) {
  if (g.growth && (g.issue || g.pending?.length)) return 'ตอบเรื่องที่ค้างอยู่ของสาขานี้ก่อน'
  if (g.company?.journey) return 'รอเจ้าของเดินทางถึงก่อน'
  if (g.reservations.length) return 'รอแขกตามยอดจอง หรือจัดการยอดจองก่อน'
  if (g.guests.length || g.rooms.some((r) => r.stay)) return 'รอแขกเช็กเอาต์ให้ครบ'
  if (M.allJobs(g).length || g.site?.repair) return 'รอให้งานค้างเสร็จก่อน'
  if (
    sale &&
    (g.renovations.length || g.crew || g.extras?.length || g.site?.laundry.length || g.grounds?.orders.length)
  )
    return 'รอช่างและงานซักที่จ่ายเงินไว้ให้เสร็จก่อน'
  return ''
}
export function value(g: Game) {
  const p = config.valuation,
    s = X.state(g),
    days = g.calendar?.days.slice(-p.profitDays) ?? []
  const building = p.building + s.floor * p.floor
  const items = (pieces: X.Piece[]) => pieces.reduce((a, b) => a + X.receipt(b), 0)
  const rooms = g.rooms.reduce(
    (n, r) =>
      n +
      (X.rentable(r)
        ? p.furnished + (r.layout?.wide ? p.wide : 0) + (r.upgraded ? E.renovation * p.depreciation : 0)
        : 0) +
      items(r.layout?.items ?? []),
    0,
  )
  const assets = Math.round(
    rooms +
      groundsValue(g) +
      items(s.inventory) +
      (g.kits + g.linen + g.dirty) * p.supplyValue +
      ((g.computer ? E.computer : 0) + (s.tools ? E.tools : 0) + (s.system ? E.purchasingSystem : 0)) *
        p.depreciation +
      (g.business?.facilities ?? []).reduce((n, f) => {
        const c = config.facilities.find((t) => t.type === f.type)!
        return n + items(f.items) + (c.cost + (f.premium ? c.upgrade : 0)) * p.depreciation
      }, 0),
  )
  const occupation =
    days.reduce((a, b) => a + b.occupied, 0) /
    Math.max(
      1,
      days.reduce((a, b) => a + b.rooms, 0),
    )
  const profit = days.reduce((a, b) => a + b.earn - b.spend, 0) / Math.max(1, days.length)
  const stars = s.stars / Math.max(1, g.all.guests)
  const goodwill = Math.round(
    Math.max(
      0,
      profit * p.profitFactor +
        occupation * p.occupiedBonus +
        stars * p.starValue +
        s.returning * p.repeatValue,
    ),
  )
  const staff = g.actors.slice(1).reduce((n, a) => n + termination(g, a), 0)
  const wage = g.business?.mode === 'paused' ? leaveWages(g) : T.wagesDue(g)
  return {
    building,
    assets,
    profit,
    occupation,
    stars,
    goodwill,
    staff,
    wage,
    net: building + assets + goodwill - staff - wage,
  }
}
function carry(from: Game, to: Game) {
  T.ownerMove(from, to)
  to.actors[0].energy = from.actors[0].energy
  to.absent = false
  if (!to.actors[0].current) M.next(to.actors[0])
}
export const company = (g: Game): X.Company => (g.company ??= { others: [], goals: [], awards: [] })
export function firstWeek(g: Game) {
  const c = g.company
  if (!c) return g.week ?? undefined
  if (c.firstWeek) return c.firstWeek
  const sites = g.office ? [g] : X.branches(g)
  const first = sites.find((b) => b.week)?.week
  if (!first || sites.some((b) => b.issue?.type === 'wage' && M.day(b) === first.day + 1)) return
  // Each branch records its own work and sales, but all share one opening/closing balance.
  const total = { ...first, earn: 0, spend: 0, guests: 0, work: 0 }
  function add(row: Pick<C.Daily, 'earn' | 'spend' | 'guests' | 'work'>) {
    total.earn += row.earn
    total.spend += row.spend
    total.guests += row.guests
    total.work += row.work
  }
  for (const b of sites) if (b.week) add(b.week)
  for (const h of c.history ?? []) for (const d of h.days) if (d.day <= first.day) add(d)
  for (const d of c.officeDays ?? []) if (d.day <= first.day) add(d)
  if (g.office || X.branchId(sites[0]) !== 1) {
    const flows = (c.capital ?? []).reduce((sum, e) => sum + (e.day <= first.day ? e.amount : 0), 0)
    total.opening = total.last - total.earn + total.spend - flows
  }
  return total
}
export function preserveWeek(g: Game) {
  const c = company(g)
  c.firstWeek ??= firstWeek(g)
}
// Investments and financing affect pooled cash, never the viewed branch's operating results.
export function capital(g: Game, title: string, amount: number, day = M.day(g)) {
  const entries = (company(g).capital ??= [])
  entries.unshift({ day, title, amount })
  g.money += amount
  X.sync(g)
}
export function nextId(g: Game) {
  const used = new Set([...X.branches(g).map(X.branchId), ...(g.company?.history ?? []).map((h) => h.id)])
  let id = 1
  while (used.has(id)) id++
  return id
}
export function sell(g: Game) {
  if (g.office || g.business?.mode !== 'selling') return 'เลือกเตรียมขายสาขาก่อน'
  const error = canFinish(g, true)
  if (error) return error
  const c = company(g),
    sale = value(g),
    old = X.branchId(g),
    owned = !g.absent
  const list = X.branches(g).filter((b) => b !== g)
  preserveWeek(g)
  const days = [...g.calendar!.days]
  if (days.at(-1)?.day !== M.day(g)) days.push(C.snapshot(g))
  ;(c.history ??= []).push({
    id: old,
    name: g.name,
    day: M.day(g),
    price: sale.net,
    stars: g.site?.stars ?? 0,
    returning: g.site?.returning ?? 0,
    visits: g.all.guests,
    profit: g.all.earn - g.all.spend,
    days,
  })
  const title = 'ขายสุทธิ ' + g.name
  if (list.length) {
    const next = list.find(X.availableOwner) ?? list.find((b) => !closed(b)) ?? list[0]
    if (owned) carry(g, next)
    X.switchView(g, X.branchId(next))
    c.others = c.others.filter((b) => X.branchId(b) !== old)
  } else {
    const base = M.createGame('สำนักงานเจ้าของกิจการ')
    base.guests = []
    base.actors[0].current = null
    base.actors[0].xy = [...M.desks[0]]
    base.rooms.forEach((r) => {
      r.layout = X.emptyLayout()
      r.dirt.fill(0)
    })
    base.office = true
    if (g.growth) base.growth = true
    base.time = g.time
    base.uid = g.uid
    base.money = g.money
    base.speed = g.speed
    base.daily.opening = base.all.opening = g.money
    base.company = c
    base.calendar = C.create(g.calendar!.opening, 0, M.day(g))
    carry(g, base)
    replaceRoot(g, base)
  }
  capital(g, title, sale.net)
  M.note(g, title + ' · ฿' + M.price(sale.net))
  return ''
}
function replaceRoot(g: Game, b: Game) {
  if (g.growth) {
    b.decisionHold = g.decisionHold
    b.folded = g.folded
    b.paused = g.paused
  }
  for (const k of Object.keys(g)) Reflect.deleteProperty(g, k)
  Object.assign(g, b)
}
export function reopen(g: Game, b: Game, purchasePrice?: number) {
  if (g.growth && (!purchasePrice || !b.growth)) throw new Error('เลือกซื้อโรงแรมจากตลาด')
  const c = company(g)
  b.absent = false
  b.company = c
  b.uid = g.uid
  b.money = g.money
  b.daily.opening = b.all.opening = b.money
  c.officeDays = [...(c.officeDays ?? []), ...g.calendar!.days, C.snapshot(g)]
  carry(g, b)
  replaceRoot(g, b)
  capital(g, 'ลงทุนเปิดโรงแรมใหม่ ' + g.name, -(purchasePrice ?? E.branch))
  T.manageXP(g)
  M.note(g, 'เปิด ' + g.name + ' แล้ว')
}
export function offerLoan(g: Game) {
  if (g.growth) return { amount: 0, total: 0, instalment: 0 }
  const amount = Math.max(0, E.branch + config.reopenReserve - g.money)
  const total = Math.ceil((amount * (100 + Math.round(100 * config.loanInterest))) / 100)
  return { amount, total, instalment: Math.ceil(total / config.repayDays) }
}
export function borrow(g: Game) {
  if (g.growth) return 'เลือกวงเงินที่เมนูสินเชื่อ'
  if (!g.office || g.company?.loan || g.company?.workEnd) return 'ยังไม่สามารถกู้ได้'
  const { amount, total, instalment } = offerLoan(g)
  if (!amount) return 'มีเงินทุนเพียงพอแล้ว'
  company(g).loan = { remaining: total, instalment, next: M.day(g) + 1 }
  capital(g, 'รับเงินกู้', amount)
  return ''
}
export function startShift(g: Game) {
  if (!g.office || g.company?.workEnd) return 'ติดงานอยู่'
  company(g).workEnd = g.time + config.officeShiftMinutes
  return ''
}
export function workShift(g: Game) {
  if (g.company?.workEnd && g.time >= g.company.workEnd) {
    delete g.company.workEnd
    M.money(g, 'ค่าแรงรับจ้างโรงแรม', config.officeShiftPay)
    M.note(g, 'ทำงานเสร็จ ได้รับ ฿' + M.price(config.officeShiftPay))
  }
}
export function beforeClose(g: Game) {
  if (g.growth) return Market.beforeClose(g)
  const loan = g.company?.loan
  if (!loan || loan.next > M.day(g) + 1) return
  const payment = Math.min(loan.instalment, loan.remaining)
  capital(g, 'ชำระเงินกู้ส่วนกลาง', -payment, loan.next)
  loan.next++
  loan.remaining -= payment
  if (loan.remaining === 0) delete g.company!.loan
}
export function afterStep(g: Game) {
  if (g.office) workShift(g)
}
export function valid(g: Game) {
  const s = g.business,
    c = g.company
  if (c && !Market.valid(g)) return false
  const int = (n: number) => Number.isSafeInteger(n) && n >= 0
  const amount = (n: number) => Number.isFinite(n) && Math.abs(n) <= 1e9
  if (g.office !== undefined && typeof g.office !== 'boolean') return false
  if (
    g.office &&
    (!c ||
      !g.calendar ||
      c.others.length ||
      g.actors.length !== 1 ||
      g.guests.length ||
      g.reservations.length ||
      g.rooms.some((r) => r.stay || r.build || X.rentable(r)) ||
      g.absent ||
      c.journey)
  )
    return false
  if (s) {
    if (
      !['open', 'closing', 'selling', 'paused'].includes(s.mode) ||
      !Array.isArray(s.facilities) ||
      !s.facilities.every(
        (f) => [3, 4, 5].includes(f.type) && typeof f.premium === 'boolean' && f.items.every(X.validPiece),
      ) ||
      new Set(s.facilities.map((f) => f.type)).size !== s.facilities.length
    )
      return false
    if (
      !Array.isArray(s.vacated) ||
      !s.vacated.every((n) => M.getRoom(g, n)?.layout?.type === 6) ||
      !Object.values(s.leave).every((n) => config.leaveOffers.includes(n))
    )
      return false
    if (s.mode === 'paused' && (g.rooms.some((r) => r.stay) || g.guests.length || g.reservations.length))
      return false
  }
  if (c?.workEnd !== undefined && (!g.office || !amount(c.workEnd) || c.workEnd < g.time)) return false
  if (
    c?.loan &&
    (!int(c.loan.remaining) || !int(c.loan.instalment) || !c.loan.instalment || !int(c.loan.next))
  )
    return false
  if (
    c?.officeDays !== undefined &&
    (!Array.isArray(c.officeDays) || !c.officeDays.every((d) => C.validDays([d], M.day(g))))
  )
    return false
  if (c?.history !== undefined) {
    if (
      !Array.isArray(c.history) ||
      !c.history.every(
        (h) =>
          int(h.id) &&
          h.id > 0 &&
          typeof h.name === 'string' &&
          h.name.length <= 32 &&
          int(h.day) &&
          h.day <= M.day(g) &&
          [h.price, h.stars, h.visits, h.profit, h.returning].every(amount) &&
          C.validDays(h.days, M.day(g)),
      )
    )
      return false
    const ids = [...c.history.map((h) => h.id), ...X.branches(g).map(X.branchId)]
    if (new Set(ids).size !== ids.length) return false
  }
  return true
}
