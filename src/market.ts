import * as M from './game'
import type { Game } from './game'
import * as X from './world'
import * as C from './calendar'
import * as B from './business'
import * as T from './team'
import { install, upkeep, wages as serviceWages } from './grounds'
import { rules, guests, positions } from './data'
import config from '../data/market.json'
import grounds from '../data/grounds.json'
export { config }

const loanRules = config.loans
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
export type Listing = {
  id: number
  expires: number
  name: string
  location: number
  price: number
  stars: number
  priorProfit: number
  rooms: { no: number; layout: X.Layout }[]
  computer: boolean
  staff: number[]
  services: number[]
  lift: number
}
export type Loan = {
  id: number
  principal: number
  rate: number // basis points for the full term
  interest: number
  term: number
  signed: number
  paid: number // includes interest, excludes penalties
  penalty: number
  paidPenalty: number
  through: number // last business day collected
  revised?: { signed: number; paid: number }
}
export type Market = {
  difficulty: number
  seed: number
  serial: number
  offers: Listing[]
  purchases: { branch: number; day: number; offer: Listing }[]
  loans: Loan[]
  credit: number
}

// Only listing rotation consumes these draws. Visiting a menu never rerolls a listing or a guest.
function draw(m: Market, n: number) {
  m.seed = (Math.imul(1664525, m.seed) + 1013904223) >>> 0
  return Math.floor((m.seed * n) / 4294967296)
}
function starterLayout(type: number, i: number) {
  const { slot, span } = config.rooms[i]
  const layout = { ...X.preset(type, span >= 3), slot, span }
  // Replace the single bed with a second double for four-person families.
  if (type === 2) layout.items[1].kind = 1
  return layout
}
function listing(m: Market, tier: number, location: number, expires: number): Listing {
  const options =
    tier === 2 && m.serial >= config.tiers.length && draw(m, 2)
      ? config.premium.filter((o) => config.rooms[o.rooms.length - 1].no < (rules.limits.maxFloors + 1) * 100)
      : []
  const pool = options.length ? options : config.tiers[tier]
  const plan = pool[draw(m, pool.length)]
  const names = config.locations[location]
  const baseName = names[draw(m, names.length)]
  const taken = [...m.offers, ...m.purchases.map((p) => p.offer)].some((o) => o.name === baseName)
  const id = ++m.serial
  const rooms = plan.rooms.map((type, i) => {
    const layout = starterLayout(type, i)
    const hp = Math.max(X.minCondition[type], 68 + draw(m, 33))
    for (const p of layout.items) p.hp = hp
    return { no: config.rooms[i].no, layout }
  })
  return {
    id,
    expires,
    location,
    rooms,
    name: taken ? baseName + ' ' + id : baseName,
    price: plan.price,
    stars: 30 + draw(m, 20),
    priorProfit: 100 * (draw(m, 75) - 8),
    computer: plan.computer,
    staff: plan.staff.slice(0, rules.limits.maxStaffPerBranch),
    services: [...plan.services],
    lift: plan.lift,
  }
}
export function createMarket(difficulty = 1, seed = randomSeed()): Market {
  if (!config.levels[difficulty]) throw Error('เลือกระดับความยาก')
  const m: Market = { difficulty, seed, serial: 0, offers: [], purchases: [], loans: [], credit: 100 }
  const locations = config.locations.map((_, i) => i)
  for (let i = 0; i < config.tiers.length; i++) {
    const location = locations.splice(draw(m, locations.length), 1)[0]
    m.offers.push(listing(m, i, location, 1 + (i + 1) * config.rotationDays))
  }
  return m
}
const sold = (m: Market, id: number) => m.purchases.some((p) => p.offer.id === id)
const maxName = 24
const validName = (s: string) => typeof s === 'string' && !!s.trim() && s.length <= maxName

function hotel(o: Listing, root?: Game): Game {
  const b = M.createGame(o.name)
  b.growth = true
  b.branch = root ? B.nextId(root) : 1
  if (root) {
    b.uid = root.uid
    b.time = root.time
    b.speed = root.speed
    b.absent = !root.office
    b.daily.opening = b.all.opening = root.money
    b.guests = []
    b.nextWalk = b.time + guests.arrivals.branchFirst
    b.seed = (b.seed + b.branch * 107) >>> 0
    // A newly bought hotel owes nothing for yesterday. Keep all branches at
    // the same closing boundary if a payroll decision is folded at 06:00.
    if (root.report || root.issue?.type === 'wage')
      b.report = { ...b.daily, day: M.day(root) - 1, last: root.money, week: false }
  }
  b.calendar = C.create(root?.calendar?.opening, o.location, M.day(b))
  b.actors = [M.createActor(0), ...o.staff.map((role) => M.createActor(role))]
  b.actors[0].xy = [...M.desks[0]]
  b.computer = o.computer
  b.autoClean = o.staff.includes(1)
  b.autoDesk = o.staff.includes(2)
  b.autoBook = b.computer && b.autoDesk
  b.nextNet = b.time + rules.showcase.nextBooking
  install(b, o.services, o.lift)
  b.rooms = structuredClone(o.rooms).map((r) => {
    const room: M.Room = {
      ...r,
      dirt: M.chores.map(() => 0),
      upgraded: false,
      light: 'auto',
      stay: null,
      rate: 1,
    }
    room.rate = X.clampRate(X.estimate(room, b))
    return room
  })
  X.state(b).floor = Math.max(...b.rooms.map((r) => X.floorNo(r.no)))
  T.teamAction(b, 'team:activate')
  return b
}

function start(name: string, m: Market, id: number): Game {
  if (!validName(name) || m.purchases.length) throw Error('ตรวจสอบชื่อบริษัทและประกาศ')
  const o = m.offers.find((o) => o.id === id)
  const funds = config.levels[m.difficulty].funds
  if (!o || o.price > funds) throw Error('เงินทุนไม่พอซื้อโรงแรมนี้')
  const g = hotel(o)
  g.money = g.daily.opening = g.all.opening = funds
  const c = B.company(g)
  c.companyName = name.trim()
  c.market = m
  m.purchases.push({ branch: 1, day: 1, offer: o })
  B.capital(g, 'ลงทุนซื้อ ' + o.name, -o.price)
  return g
}

export function newGame(name: string, difficulty = 1, seed = randomSeed(), listingId = 1) {
  return start(name, createMarket(difficulty, seed), listingId)
}

function purchaseError(g: Game, o: Listing) {
  if (sold(g.company!.market!, o.id) || o.expires <= M.day(g)) return 'ประกาศนี้ปิดแล้ว'
  if (g.company?.workEnd) return 'รอให้จบกะรับจ้างก่อน'
  if (X.branches(g).length >= rules.limits.maxBranches) return 'จำนวนสาขาเต็มแล้ว'
  if (X.branches(g).some((b) => b.name === o.name)) return 'เปลี่ยนชื่อสาขาที่ซ้ำก่อนซื้อ'
  if (g.money < o.price) return 'ขาดอีก ' + cash(o.price - g.money)
  return ''
}

export function purchase(g: Game, id: number) {
  const m = g.company?.market
  const o = m?.offers.find((o) => o.id === id)
  if (!m || !o) return 'ประกาศนี้ปิดแล้ว'
  const error = purchaseError(g, o)
  if (error) return error
  B.preserveWeek(g)
  const b = hotel(o, g)
  m.purchases.push({ branch: X.branchId(b), day: M.day(g), offer: o })
  if (g.office) B.reopen(g, b, o.price)
  else {
    g.company!.others.push(b)
    B.capital(g, 'ลงทุนซื้อ ' + o.name, -o.price)
    T.manageXP(g)
    M.note(g, 'ซื้อ ' + o.name + ' แล้ว' + (b.autoDesk ? '' : ' · อย่าลืมจัดคนรับแขก'))
  }
  return ''
}

// The simulation clock starts at 06:00 on day one. A fractional minute after
// the boundary must wait for the following day's 06:00 collection.
export const firstDue = (signed: number) => Math.ceil(signed / 1440) + 2
const total = (l: Loan) => l.principal + l.interest
const fees = (l: Loan) => l.penalty - l.paidPenalty
const balance = (l: Loan) => total(l) - l.paid + fees(l)
const begins = (l: Loan) => firstDue(l.revised?.signed ?? l.signed)
const duration = (l: Loan) => (l.revised ? loanRules.restructureDays : l.term)
const end = (l: Loan) => begins(l) + duration(l) - 1
const instalment = (l: Loan) => Math.floor((total(l) - (l.revised?.paid ?? 0)) / duration(l))
function scheduled(l: Loan, day: number) {
  if (day >= end(l)) return total(l)
  return (l.revised?.paid ?? 0) + Math.max(0, day - begins(l) + 1) * instalment(l)
}
const overdue = (l: Loan) => scheduled(l, l.through) - l.paid
const nextDay = (l: Loan) => Math.max(begins(l), l.through + 1)
const due = (l: Loan, day: number) =>
  day < nextDay(l)
    ? 0
    : scheduled(l, day) -
      (day === nextDay(l) ? l.paid : scheduled(l, day - 1)) +
      (day === nextDay(l) ? fees(l) : 0)
const sum = <T>(list: T[], fn: (item: T) => number) => list.reduce((n, item) => n + fn(item), 0)
const active = (g: Game) => g.company?.market?.loans.filter((l) => balance(l) > 0) ?? []
const interestFor = (amount: number, rate: number) => Math.ceil((amount * rate) / 10000)

export function summary(g: Game) {
  const loans = active(g)
  const sites = X.branches(g)
  const soldSites = g.company?.history ?? []
  const visits = sum(sites, (b) => b.all.guests) + sum(soldSites, (h) => h.visits)
  const stars = sum(sites, (b) => b.site?.stars ?? 0) + sum(soldSites, (h) => h.stars)
  const rating = visits ? Math.min(5, stars / visits) : 0
  const credit = g.company?.market?.credit ?? 100
  const rate = Math.max(0, loanRules.baseRateBps - Math.round(rating * loanRules.ratingCutBps))
  const assets = sum(sites, (b) => {
    const v = B.value(b)
    return v.assets + v.building
  })
  const days = Math.min(M.day(g), loanRules.incomeDays)
  const recent = (d: C.Daily) => (d.day > M.day(g) - days ? d.earn : 0)
  const receipts =
    sum(g.office ? [g] : sites, (b) => b.daily.earn + sum(b.calendar!.days.slice(-days), recent)) +
    sum(soldSites, (b) => sum(b.days.slice(-days), recent)) +
    sum(g.company?.officeDays ?? [], recent)
  const income = Math.floor(receipts / days)
  const gross =
    loanRules.baseLimit +
    assets * loanRules.assetsFactor +
    income * loanRules.incomeFactor +
    rating * loanRules.ratingBonus
  const limit = Math.floor((Math.min(loanRules.maxLimit, gross) * credit) / 100)
  const principal = sum(loans, (l) => l.principal - Math.floor((l.paid * l.principal) / total(l)))
  const arrears = sum(loans, overdue)
  const penalties = sum(loans, fees)
  const next = loans.length ? Math.min(...loans.map(nextDay)) : 0
  return {
    limit,
    rate,
    rating,
    visits,
    credit,
    assets,
    income,
    principal,
    arrears,
    penalties,
    balance: sum(loans, balance),
    available: arrears || penalties ? 0 : Math.max(0, limit - principal),
    nextDay: next,
    nextPayment: sum(loans, (l) => due(l, next)),
  }
}

export function quote(g: Game, principal: number, term: number): Loan {
  const m = g.company?.market
  const { rate, available } = summary(g)
  if (
    !m ||
    !loanRules.terms.includes(term) ||
    !Number.isSafeInteger(principal) ||
    principal < loanRules.minAmount ||
    principal > available
  )
    throw Error('ตรวจสอบเงินต้น วงเงิน และระยะผ่อน')
  return {
    id: m.loans.length + 1,
    signed: g.time,
    term,
    principal,
    rate,
    interest: interestFor(principal, rate),
    through: M.day(g),
    paid: 0,
    penalty: 0,
    paidPenalty: 0,
  }
}

export function sign(g: Game, preview: Loan) {
  let l: Loan
  try {
    l = quote(g, preview.principal, preview.term)
  } catch {
    return 'วงเงินไม่พอ กรุณาตรวจสอบใหม่'
  }
  if (l.id !== preview.id || l.rate !== preview.rate || l.signed !== preview.signed)
    return 'เงื่อนไขเปลี่ยน กรุณาตรวจสอบอีกครั้ง'
  g.company!.market!.loans.push(l)
  B.capital(g, 'รับเงินกู้ สัญญา ' + l.id, l.principal)
  return ''
}

export function restructure(g: Game, id: number) {
  const l = active(g).find((l) => l.id === id)
  if (!l || l.revised || !(overdue(l) + fees(l))) return 'สัญญานี้ปรับโครงสร้างไม่ได้'
  l.revised = { signed: g.time, paid: l.paid }
  return ''
}

// Called once at company level, immediately before each branch closes its books.
export function beforeClose(g: Game) {
  const m = g.company?.market
  if (!m) return
  const d = M.day(g) + 1
  m.offers.forEach((o, i) => {
    if (o.expires <= d)
      m.offers[i] = listing(
        m,
        i,
        draw(m, config.locations.length),
        d + config.rotationDays * config.tiers.length,
      )
  })
  let paid = 0,
    late = 0,
    charges = 0
  for (const l of active(g)) {
    if (d < nextDay(l)) continue
    const owed = due(l, d)
    const amount = Math.min(Math.max(0, Math.floor(g.money)), owed)
    const payment = Math.min(scheduled(l, d) - l.paid, amount)
    l.paid += payment
    l.paidPenalty += amount - payment
    l.through = d
    if (amount)
      B.capital(
        g,
        'ชำระสินเชื่อ ' + l.id + (amount > payment ? ' รวมค่าปรับ ' + cash(amount - payment) : ''),
        -amount,
        d,
      )
    paid += amount
    if (amount < owed) {
      // Penalties do not themselves incur interest.
      const fee = interestFor(overdue(l), loanRules.lateRateBps)
      l.penalty += fee
      charges += fee
      late += owed - amount
    }
  }
  if (late) {
    m.credit = Math.max(0, m.credit - loanRules.creditLoss)
    M.note(g, 'จ่ายแล้ว ' + cash(paid) + ' · ค้าง ' + cash(late) + ' · ค่าปรับใหม่ ' + cash(charges))
  } else if (paid) {
    m.credit = Math.min(100, m.credit + loanRules.creditRecovery)
    M.note(g, 'ชำระสินเชื่อแล้ว ' + cash(paid))
  }
}

const integer = (n: number, min = 0, max = 1e9) => Number.isSafeInteger(n) && n >= min && n <= max
function validOffer(o: Listing, serial: number) {
  if (
    !o ||
    !integer(o.id, 1, serial) ||
    !integer(o.expires, 2) ||
    !validName(o.name) ||
    !integer(o.location, 0, C.config.locations.length - 1) ||
    !integer(o.price, 1) ||
    !integer(o.stars, 0, 50) ||
    !integer(o.priorProfit, -1e9) ||
    !Array.isArray(o.rooms) ||
    !Array.isArray(o.staff) ||
    !Array.isArray(o.services)
  )
    return false
  if (
    !o.rooms.every((room, i) => {
      const slot = config.rooms[i]
      if (!slot || !room || room.no !== slot.no || !room.layout) return false
      const l = room.layout
      if (
        l.slot !== slot.slot ||
        l.span !== slot.span ||
        l.wide !== slot.span >= 3 ||
        !X.validLayout(l) ||
        l.type > 2 ||
        !X.layoutCapacity(l)
      )
        return false
      const template = starterLayout(l.type, i).items
      return (
        l.items.length === template.length &&
        l.items.every(
          (item, j) =>
            item.kind === template[j].kind &&
            item.pos === template[j].pos &&
            item.hp === l.items[0].hp &&
            item.hp >= X.minCondition[l.type],
        )
      )
    })
  )
    return false
  const equal = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i])
  return [...config.tiers.flat(), ...config.premium].some(
    (p) =>
      p.price === o.price &&
      p.computer === o.computer &&
      p.lift === o.lift &&
      equal(p.staff.slice(0, rules.limits.maxStaffPerBranch), o.staff) &&
      equal(p.services, o.services) &&
      equal(
        p.rooms,
        o.rooms.map((r) => r.layout.type),
      ),
  )
}
function validLoan(g: Game, l: Loan, index: number) {
  const timestamp = (t: number) => Number.isFinite(t) && t >= 0 && t <= g.time
  if (
    !l ||
    l.id !== index + 1 ||
    !timestamp(l.signed) ||
    !integer(l.principal, loanRules.minAmount, loanRules.maxLimit) ||
    !integer(l.rate, 0, 10000) ||
    l.interest !== interestFor(l.principal, l.rate) ||
    !loanRules.terms.includes(l.term) ||
    !integer(l.paid, 0, total(l)) ||
    !integer(l.penalty) ||
    !integer(l.paidPenalty, 0, l.penalty) ||
    !integer(l.through, Math.floor(l.signed / 1440) + 1, M.day(g))
  )
    return false
  if (
    l.revised !== undefined &&
    !(
      l.revised &&
      timestamp(l.revised.signed) &&
      l.revised.signed >= (firstDue(l.signed) - 1) * 1440 &&
      integer(l.revised.paid, 0, l.paid)
    )
  )
    return false
  return overdue(l) >= 0 && (balance(l) === 0 || nextDay(l) > M.day(g))
}
export function valid(g: Game): boolean {
  const c = g.company,
    m = c?.market
  if (!g.growth) return m === undefined && c?.companyName === undefined
  if (
    !m ||
    !c ||
    c.loan !== undefined ||
    !validName(c.companyName!) ||
    !integer(m.seed, 0, 4294967295) ||
    !integer(m.credit, 0, 100) ||
    !integer(m.serial, config.tiers.length) ||
    !integer(m.difficulty, 0, config.levels.length - 1) ||
    !Array.isArray(m.offers) ||
    !Array.isArray(m.purchases) ||
    !Array.isArray(m.loans) ||
    !Array.isArray(c.others) ||
    !c.others.every((b) => b?.growth === true) ||
    !Array.isArray(c.history ?? []) ||
    c.history?.some((h) => !h) ||
    !m.loans.every((l, i) => validLoan(g, l, i))
  )
    return false
  const ids = new Set([...X.branches(g).map(X.branchId), ...(c.history ?? []).map((h) => h.id)])
  return (
    m.offers.length === config.tiers.length &&
    m.offers.every((o) => validOffer(o, m.serial) && o.expires > M.day(g)) &&
    new Set(m.offers.map((o) => o.id)).size === m.offers.length &&
    m.purchases.length === ids.size &&
    m.purchases[0]?.day === 1 &&
    m.purchases.every(
      (p) =>
        p &&
        ids.delete(p.branch) &&
        integer(p.day, 1, M.day(g)) &&
        validOffer(p.offer, m.serial) &&
        p.day < p.offer.expires,
    ) &&
    new Set(m.purchases.map((p) => p.offer.id)).size === m.purchases.length
  )
}

// Drafts are intentionally outside the saved game. Buying is the first mutation.
type Draft = { name: string; market: Market }
type Result = { game?: Game; error?: string; page?: string }
const drafts = new WeakMap<Game, Draft>()
const previews = new WeakMap<Game, Loan>()
const read = (id: string) => (document.getElementById(id) as HTMLInputElement)?.value.trim() ?? ''
const bare = (cmd: string) => cmd.replace(/^market:/, '')
const page = (cmd: string) => ({ page: 'market:' + cmd })
function suggestName(previous = '') {
  const pool = config.companyNames.filter((n) => n !== previous)
  return pool[randomSeed() % pool.length]
}
function draft(g: Game) {
  let d = drafts.get(g)
  if (!d) {
    d = { name: suggestName(), market: createMarket() }
    drafts.set(g, d)
  }
  return d
}
export function act(g: Game, cmd: string, input?: string): Result {
  const [action, key] = bare(cmd).split(':')
  const id = +key
  if (action === 'start' || action === 'slots') {
    drafts.delete(g)
    return action === 'slots' ? { page: 'slots' } : page('start')
  }
  if (action === 'random') {
    const d = draft(g)
    d.name = suggestName(input ?? read('companyName'))
    return page('start')
  }
  if (action === 'name') {
    const name = (input ?? read('companyName')).trim()
    if (!validName(name)) return { error: 'กรอกชื่อบริษัท 1–24 ตัวอักษร' }
    draft(g).name = name
    return page('difficulty')
  }
  if (action === 'level') {
    if (!config.levels[id] || !draft(g).name) return { error: 'ตรวจชื่อบริษัทและระดับความยาก' }
    draft(g).market.difficulty = id
    return page('first')
  }
  if (action === 'confirm') {
    const d = drafts.get(g)
    if (!d) return { error: 'เลือกช่องเซฟใหม่' }
    try {
      const game = start(d.name, d.market, id)
      drafts.delete(g)
      return { game }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }
  if (action === 'purchase') {
    const error = purchase(g, id)
    return error ? { error } : {}
  }
  if (action === 'quote') {
    try {
      const l = quote(g, Number(input ?? read('loanAmount')), id)
      previews.set(g, l)
      return page('review')
    } catch (e) {
      return { error: (e as Error).message }
    }
  }
  if (action === 'sign') {
    const l = previews.get(g)
    if (!l || l.id !== id) return { error: 'เลือกวงเงินใหม่' }
    const error = sign(g, l)
    if (error) return { error }
    previews.delete(g)
    return page('loans')
  }
  if (action === 'revise') {
    const error = restructure(g, id)
    return error ? { error } : page('loans')
  }
  return page(bare(cmd))
}

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const cash = (v: number) => (v < 0 ? '−' : '') + '฿' + M.price(Math.abs(v))
const btn = (label: string, cmd: string, css = 'full', off = false) =>
  `<button class="${css}" data-act="market:${cmd}" ${off ? 'disabled' : ''}>${label}</button>`
const stat = (label: string, value: string) => `<div class="stat"><span>${label}</span><b>${value}</b></div>`
const warn = (text: string) => '<div class="mk-warn">' + text + '</div>'
const box = (label: string, amount: number, line = '') =>
  `<div class="mk-box"><div>${label}<strong>${cash(amount)}</strong></div>${line ? '<small>' + line + '</small>' : ''}</div>`
const wages = (o: Listing) => sum(o.staff, (i) => positions[i].daily)
const floors = (o: Listing) => X.floorNo(o.rooms.at(-1)!.no)
const repair = (o: Listing) => sum(o.rooms, (r) => sum(r.layout.items, X.repairPrice))
const features = (o: Listing) =>
  [
    o.computer ? 'คอมพิวเตอร์' : '',
    o.lift ? 'ลิฟต์ระดับ ' + o.lift : '',
    ...o.services.map((i) => grounds.services[i].title),
  ]
    .filter(Boolean)
    .join(' · ')
function season(g: Game, o: Listing, first: boolean) {
  const c = C.create(first ? C.today() : g.calendar?.opening, o.location)
  const local = { ...g, calendar: c, time: first ? 0 : g.time }
  return C.location(local).name + ' · ' + C.season(local).name
}
function expiry(g: Game, o: Listing, first: boolean) {
  const minutes = Math.ceil((o.expires - 1) * 1440 - (first ? 0 : g.time))
  return (
    'เหลือ ' +
    (minutes >= 1440 ? Math.floor(minutes / 1440) + ' วัน ' : '') +
    (minutes % 1440 ? M.durationText(minutes % 1440) : '')
  )
}
// Small inline scenes keep the market usable from the standalone offline file.
const palm = `<path d="M12 40q-5-8 1-24" stroke="#96592f" fill="none" stroke-width="3"/>
  <path d="M13 17Q4 8 0 19q6-3 12-1Q4 20 6 27l7-8 8 9q1-6-6-10l13 1q-6-8-12-4 6-5 5-10-8 4-8 10Q11 6 4 7Z" fill="#276852"/>`
const landscapes = [
  `<path d="M0 23h48v25H0Z" fill="#35adc2"/><path d="M27 26h9m-16 6h24" stroke="#d5fff5" stroke-width="2"/>
    <path d="M0 34Q19 33 48 48H0Z" fill="#f9d58f"/>${palm}
    <path d="M33 21h10l-2 3h-6Z" fill="#af4f36"/><path d="M36 20V10l6 10Z" fill="#fffefa"/> `,
  `<path d="M0 30 18 6l19 26 11-2v18H0Z" fill="#488888"/><path d="m11 15 7-9 8 11-7-3-2 2Z" fill="#fffbec"/>
    <path d="M0 44 37 15 48 31v17H0Z" fill="#428468"/><path d="M0 31q30-3 48 17H0Z" fill="#8bbc59"/>
    <path d="m7 37 6-17 6 17Zm15 6 6-19 7 19Z" fill="#1b5c50"/>`,
  `<path d="M0 20h17v28H0Z" fill="#c57957"/><path d="M13 48V11h6V6h5v5h6v37" fill="#305c70"/>
    <path d="M28 48V22h16v26" fill="#f0b066"/><path d="M17 15h9m-9 6h9m-9 6h9m-9 6h9m6-6h8m-8 6h8M5 25h5m-5 6h5" stroke="#ffe6a0" stroke-width="3"/>
    <path d="M0 48v-8q7-9 14 0h17q9-11 17-1v9Z" fill="#4f8c64"/>`,
]
function thumbnail(location: number) {
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" fill="${['#a6e4ec', '#b8e3da', '#ffd6a3'][location]}"/>
    <circle cx="36" cy="11" r="7" fill="#fff298"/>${landscapes[location]}</svg>`
}
function board(g: Game, m: Market, first: boolean) {
  const level = config.levels[m.difficulty]
  const name = first ? draft(g).name : g.company!.companyName!
  const funds = first ? level.funds : g.money
  const offers = m.offers
    .map((o) => {
      const diff = funds - o.price
      const purchased = sold(m, o.id)
      const caption = purchased ? 'ซื้อแล้ว' : diff >= 0 ? 'เหลือ ' + cash(diff) : 'ขาด ' + cash(-diff)
      const details =
        o.rooms.length +
        ' ห้องพร้อมใช้ · ' +
        (wages(o) ? 'ค่าแรง ' + cash(wages(o)) + '/วัน' : 'ไม่มีพนักงาน')
      return btn(
        `${thumbnail(o.location)}<span class="mk-place"><b>${esc(o.name)}</b><small>${season(g, o, first)}</small></span>
      <span class="mk-price">${cash(o.price)}<small class="${diff < 0 ? 'mk-low' : ''}">${caption}</small></span>
      <span class="mk-desc">${details}${features(o) ? ' · ' + features(o) : ''}</span>
      <span class="mk-bottom">${expiry(g, o, first)}<b>${purchased ? 'ปิดประกาศ' : 'ดูผังและยอดเงิน ›'}</b></span>`,
        (first ? 'first:' : 'buy:') + o.id,
        'mk-listing',
        purchased,
      )
    })
    .join('')
  const info = first ? 'ทุนระดับ' + level.name : 'กองกลาง'
  if (first) return box(info, funds, esc(name)) + offers + btn('เปลี่ยนชื่อหรือระดับความยาก', 'edit', 'plain')
  const purchases = m.purchases
    .slice()
    .reverse()
    .map(({ day, offer, branch }) =>
      stat(C.date(g, day, true) + ' · ' + esc(offer.name) + ' · สาขา ' + branch, cash(offer.price)),
    )
    .join('')
  return (
    box(info, funds, esc(name)) +
    offers +
    btn('ดูวงเงินสินเชื่อ', 'loans') +
    '<details><summary>ประวัติการลงทุน · ' +
    m.purchases.length +
    ' แห่ง</summary>' +
    purchases +
    '</details>'
  )
}

function floorPlan(o: Listing) {
  let body = ''
  for (let f = floors(o); f >= 2; f--) {
    const rooms = o.rooms.filter((r) => X.floorNo(r.no) === f)
    const cells = Array.from({ length: 5 }, (_, i) => {
      const room = rooms.find((r) => r.layout.slot === i + 1)
      if (room)
        return `<b style="grid-column:span ${room.layout.span}">${room.no} · ${X.layoutCapacity(room.layout)} คน</b>`
      return rooms.some((r) => i + 1 > r.layout.slot! && i + 1 < r.layout.slot! + r.layout.span!)
        ? ''
        : '<i></i>'
    }).join('')
    body += `<div class="mk-floor"><small>ชั้น ${f}</small>${cells}</div>`
  }
  return (
    body +
    '<div class="mk-floor"><small>ชั้น 1</small><b style="grid-column:span 5">ล็อบบี้ · ' +
    (o.lift ? 'ลิฟต์ระดับ ' + o.lift : 'บันได') +
    '</b></div>'
  )
}
const payroll = (g: Game) =>
  sum(X.branches(g), (b) =>
    b.business?.mode === 'paused' ? B.leaveWages(b) : T.wagesDue(b) + serviceWages(b),
  )
const maintenance = (g: Game) =>
  sum(X.branches(g), (b) => upkeep(b) + (b.business?.mode === 'paused' ? B.maintenance(b) : 0))

export function loanWarning(g: Game): string {
  const loans = active(g)
  if (!loans.length) return ''
  const late = sum(loans, (l) => overdue(l) + fees(l))
  if (late) return 'ค้างชำระสินเชื่อ ' + cash(late)
  const day = Math.min(...loans.map(nextDay))
  const short = sum(loans, (l) => due(l, day)) + payroll(g) + maintenance(g) - g.money
  return short > 0 ? 'เงินขาด ' + cash(short) + ' ก่อนงวด ' + C.date(g, day, true) : ''
}
function details(g: Game, m: Market, first: boolean, o: Listing) {
  const funds = first ? config.levels[m.difficulty].funds : g.money
  const diff = funds - o.price
  const error = first ? (diff < 0 ? 'ทุนขาดอีก ' + cash(-diff) : '') : purchaseError(g, o)
  const debt = first ? null : summary(g)
  const wagesDue = (first ? 0 : payroll(g)) + wages(o)
  const costs =
    (first ? 0 : maintenance(g)) +
    sum(o.services, (i) => grounds.services[i].upkeep) +
    (grounds.lifts[o.lift - 1]?.upkeep ?? 0)
  const reserve = wagesDue + costs + (debt?.nextPayment ?? 0)
  const inventory = o.rooms
    .map((r) => {
      const items = r.layout.items
      return `<p><b>${r.no} · ${X.categories[r.layout.type]} · ${r.layout.span} ช่อง · ${items[0].hp}%</b><br>
      ${items.map((p) => X.furniture[p.kind]).join(' · ')}</p>`
    })
    .join('')
  const smallest = Math.min(...o.rooms.flatMap((r) => r.layout.items.map((p) => p.hp)))
  return (
    `<p>${season(g, o, first)} · ${expiry(g, o, first)}</p>` +
    box('เหลือหลังซื้อ', diff, cash(funds) + ' หักราคาซื้อ ' + cash(o.price)) +
    `<h3>${floors(o)} ชั้น · ${o.rooms.length} ห้องพร้อมใช้</h3>` +
    floorPlan(o) +
    `<p>${features(o) || 'ไม่มีอุปกรณ์เสริม'}${o.services.length ? '' : ' · ไม่มีโซนบริการ'}<br>` +
    (o.staff.length
      ? o.staff.map((role) => M.roles[role] + ' ' + cash(positions[role].daily) + '/วัน').join(' · ')
      : first || g.office
        ? 'เจ้าของดูแลเอง · ไม่มีค่าแรง'
        : 'ไม่มีพนักงาน · ต้องส่งเจ้าของหรือจ้างทีม') +
    '</p>' +
    `<details><summary>สภาพ ${smallest}% ขึ้นไป · ซ่อมครบ ${cash(repair(o))}</summary>${inventory}
      <p>ค่าซ่อมตามราคาช่าง ยังไม่หักจากกองกลาง<br>ผ้า ${rules.start.linen} ชุด · ผ้ารอซัก ${rules.start.dirtyLinen} ชุด · ของใช้ ${rules.start.kits} ชุด</p></details>` +
    stat('ก่อนขาย · ★ ' + (o.stars / 10).toFixed(1), 'กำไร 7 วัน ' + cash(o.priorProfit)) +
    stat('ค่าแรงรวมทุกสาขา', cash(wagesDue) + '/วัน') +
    (costs ? stat('ค่าดูแลรวม', cash(costs) + '/วัน') : '') +
    (debt?.nextDay ? stat('งวด ' + C.date(g, debt.nextDay) + ' 06:00', cash(debt.nextPayment)) : '') +
    (error
      ? warn(error)
      : reserve > diff
        ? warn('หลังซื้อจะขาดอีก ' + cash(reserve - diff) + ' สำหรับค่าใช้จ่ายประจำและงวดถัดไป')
        : '') +
    btn('ยืนยันซื้อ ' + cash(o.price), (first ? 'confirm:' : 'purchase:') + o.id, 'primary', !!error) +
    (!first && diff < reserve ? btn('ดูสินเชื่อ', 'loans') : '') +
    btn('กลับไปเปรียบเทียบ', first ? 'first' : 'buy', 'plain')
  )
}

// The same cumulative amounts drive the preview and the actual 06:00 debit.
export function schedule(g: Game, preview?: Loan) {
  const loans = active(g)
  if (preview) {
    const i = loans.findIndex((l) => l.id === preview.id)
    if (i >= 0) loans[i] = preview
    else loans.push(preview)
  }
  const days = new Map<number, number>()
  for (const l of loans) {
    const first = nextDay(l)
    for (let d = first; d <= Math.max(end(l), first); d++) days.set(d, (days.get(d) ?? 0) + due(l, d))
  }
  let cash = g.money + (preview && !preview.revised ? preview.principal : 0)
  return [...days]
    .sort((a, b) => a[0] - b[0])
    .map(([day, amount]) => {
      cash -= amount
      return { day, amount, cash }
    })
}
function scheduleTable(g: Game, preview?: Loan) {
  const rows = schedule(g, preview)
  if (!rows.length) return ''
  return (
    `<details><summary>ตารางรวมทุกสัญญา · ${rows.length} วัน</summary>
    <p>คาดการณ์เฉพาะการชำระหนี้ เวลา 06:00 น. หากไม่มีรายการอื่น</p>
    <table><thead><tr><th>วันที่</th><th>ยอดรวม</th><th>เหลือ</th></tr></thead><tbody>` +
    rows
      .map(
        (row) =>
          `<tr><td>${C.date(g, row.day, true)}</td><td>${cash(row.amount)}</td><td class="${row.cash < 0 ? 'mk-low' : ''}">${cash(row.cash)}</td></tr>`,
      )
      .join('') +
    '</tbody></table></details>'
  )
}
function loanInfo(g: Game, l: Loan) {
  const first = nextDay(l)
  const amount = due(l, first)
  const paidPrincipal = Math.floor((l.paid * l.principal) / total(l))
  let rows = ''
  for (let day = first; day <= Math.max(end(l), first) && balance(l); day++) {
    const from = day === first ? l.paid : scheduled(l, day - 1)
    const principal =
      Math.floor((scheduled(l, day) * l.principal) / total(l)) - Math.floor((from * l.principal) / total(l))
    const all = due(l, day)
    rows +=
      '<tr><td>' +
      C.date(g, day, true) +
      '</td><td>' +
      cash(principal) +
      '</td><td>' +
      cash(scheduled(l, day) - from - principal) +
      '</td><td>' +
      cash(all) +
      '</td></tr>'
  }
  return (
    `<p>เงินต้น ${cash(l.principal)} · ${l.term} วัน · ล็อกดอกเบี้ย ${l.rate / 100}% ตลอดสัญญา</p>` +
    stat('ดอกเบี้ยรวม', cash(l.interest)) +
    stat('รวมเงินต้นและดอกเบี้ย', cash(total(l))) +
    (l.paid || l.penalty
      ? stat('จ่ายแล้วจริง', cash(l.paid + l.paidPenalty)) +
        stat('เงินต้นคงเหลือ', cash(l.principal - paidPrincipal)) +
        stat('ยอดค้างชำระ', cash(overdue(l))) +
        stat('ค่าปรับที่ยังไม่จ่าย', cash(fees(l)))
      : '') +
    (l.revised ? '<p>ปรับโครงสร้างแล้ว · ยืดเป็น ' + loanRules.restructureDays + ' งวด</p>' : '') +
    (balance(l)
      ? stat('หัก ' + C.date(g, first) + ' 06:00', cash(amount)) +
        `<details><summary>ตารางสัญญา ${l.id} · รายวัน</summary><table><thead><tr><th>วันที่</th><th>เงินต้น</th><th>ดอกเบี้ย</th><th>รวม</th></tr></thead>
        <tbody>${rows}</tbody></table>${fees(l) ? '<p>ยอดรวมงวดถัดไปบวกค่าปรับค้างจ่ายแล้ว</p>' : ''}</details>`
      : '<p>ชำระครบแล้ว</p>')
  )
}
function loansPanel(g: Game) {
  const m = g.company!.market!
  const s = summary(g)
  const late = s.arrears + s.penalties
  const short = s.nextPayment + payroll(g) + maintenance(g) - g.money
  const loanRows = (loans: Loan[]) =>
    loans
      .map((l) =>
        btn(
          `สัญญา ${l.id} · ${l.rate / 100}% · เหลือ ${cash(balance(l))}` +
            (overdue(l) + fees(l) ? '<small class="mk-low">มียอดค้าง · ดูทางเลือกชำระ</small>' : ''),
          'contract:' + l.id,
        ),
      )
      .join('')
  const history = m.loans.filter((l) => !balance(l))
  const amount = Math.min(s.available, previews.get(g)?.principal ?? 5000)
  return (
    box('กู้ได้อีก', s.available, esc(g.company!.companyName!) + ' · เครดิต ' + s.credit + '/100') +
    stat('วงเงินรวม', cash(s.limit)) +
    stat('หนี้คงเหลือรวมดอกเบี้ย', cash(s.balance)) +
    (s.nextDay ? stat('งวดรวม ' + C.date(g, s.nextDay) + ' 06:00', cash(s.nextPayment)) : '') +
    (late
      ? warn('ค้าง ' + cash(s.arrears) + ' · ค่าปรับ ' + cash(s.penalties) + ' ระบบจะหักยอดค้างในงวดถัดไป')
      : short > 0 && s.nextDay
        ? warn('ขาด ' + cash(short) + ' สำหรับค่าใช้จ่ายประจำและงวดถัดไป')
        : '') +
    scheduleTable(g) +
    `<details><summary>ที่มาของวงเงิน · ดอกเบี้ย ${s.rate / 100}%</summary>
      <p>${s.visits ? 'รีวิวเฉลี่ย ' + s.rating.toFixed(2) + ' จาก ' + s.visits + ' กลุ่ม' : 'ยังไม่มีรีวิว ใช้อัตราเริ่มต้น'}<br>
      รายรับเฉลี่ย ${cash(s.income)}/วัน · ทรัพย์สิน ${cash(s.assets)}<br>
      หักเงินต้นคงเหลือ ${cash(s.principal)} จากวงเงินที่ปรับตามเครดิต</p></details>` +
    loanRows(active(g)) +
    (s.available >= loanRules.minAmount
      ? `<h3>ขอสินเชื่อใหม่</h3><label>เงินต้น (ขั้นต่ำ ${cash(loanRules.minAmount)})<input id="loanAmount" type="number" inputmode="numeric"
        min="${loanRules.minAmount}" max="${s.available}" step="1" value="${amount}"></label>
       <div class="mk-terms">${loanRules.terms.map((t) => btn(t + ' วัน', 'quote:' + t, 'primary')).join('')}</div>
       <p>เลือกระยะผ่อนเพื่อดูยอดก่อนเซ็นสัญญา</p>`
      : '') +
    (history.length
      ? '<details><summary>ชำระแล้ว ' + history.length + ' สัญญา</summary>' + loanRows(history) + '</details>'
      : '') +
    btn('ตลาดโรงแรม', 'buy')
  )
}
function review(g: Game, l: Loan) {
  const rows = schedule(g, l)
  const first = rows[0]
  const short = payroll(g) + maintenance(g) - first.cash
  return (
    box('กองกลางหลังรับเงิน', g.money + l.principal, 'เงินเดิม ' + cash(g.money)) +
    loanInfo(g, l) +
    stat('งวดรวมทุกสัญญา ' + C.date(g, first.day, true), cash(first.amount)) +
    stat('คงเหลือหลังหักงวดรวม', cash(first.cash)) +
    scheduleTable(g, l) +
    (short > 0 ? warn('ขาด ' + cash(short) + ' สำหรับค่างวดและค่าใช้จ่ายประจำ') : '') +
    `<p>หักทุกวันเวลา 06:00 น. เริ่มเมื่อครบอย่างน้อย 24 ชม. เศษที่เหลือรวมในงวดสุดท้าย ค้างชำระเสียค่าปรับ ${loanRules.lateRateBps / 100}% ต่อวันและเสียเครดิต</p>` +
    btn('ยืนยันกู้ ' + cash(l.principal), 'sign:' + l.id, 'primary') +
    btn('เปลี่ยนยอดหรือระยะผ่อน', 'loans', 'plain')
  )
}

export function panel(g: Game, cmd: string): [string, string] {
  const [action, key] = bare(cmd).split(':')
  const wrap = (title: string, content: string): [string, string] => [
    title,
    '<div class="mk">' + content + '</div>',
  ]
  if (action === 'start' || action === 'edit') {
    const name = draft(g).name
    return wrap(
      'ตั้งบริษัท',
      '<div class="mk-step">1 / 4 · ชื่อกิจการ</div>' +
        '<label for="companyName">ชื่อบริษัท</label><div class="companyField"><input id="companyName" maxlength="' +
        maxName +
        '" placeholder="เช่น บ้านตะวัน" value="' +
        esc(name) +
        '" autocomplete="off">' +
        btn(
          '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h2c6 0 8 12 14 12h2m-4-4 4 4-4 4M3 18h2q3 0 5-4M14 9q2-3 5-3h2m-4-4 4 4-4 4"/></svg>สุ่มใหม่',
          'random',
          'randomName',
        ) +
        '</div>' +
        '<p>ทุกสาขาใช้เงินกองกลางร่วมกัน เปลี่ยนชื่อโรงแรมภายหลังได้</p>' +
        btn('เลือกระดับความยาก ›', 'name', 'primary') +
        btn('กลับไปเลือกช่องเซฟ', 'slots', 'plain'),
    )
  }
  if (action === 'difficulty') {
    return wrap(
      'เลือกทุนตั้งต้น',
      '<div class="mk-step">2 / 4 · ' +
        esc(draft(g).name) +
        '</div>' +
        config.levels
          .map((level, i) =>
            btn('<span>' + level.name + '</span><b>' + cash(level.funds) + ' ›</b>', 'level:' + i, 'row'),
          )
          .join('') +
        '<p>รับทุนครั้งเดียวเมื่อยืนยันซื้อโรงแรมแห่งแรก</p>' +
        btn('แก้ชื่อบริษัท', 'edit', 'plain'),
    )
  }
  if (action === 'first' || action === 'buy') {
    const first = action === 'first'
    const m = first ? draft(g).market : g.company?.market
    if (m) {
      const o = m.offers.find((o) => o.id === +key)
      if (o && !sold(m, o.id))
        return wrap(
          esc(o.name),
          (first ? '<div class="mk-step">4 / 4 · ตรวจก่อนซื้อ</div>' : '') + details(g, m, first, o),
        )
      return wrap(
        'ตลาดโรงแรม',
        (first ? '<div class="mk-step">3 / 4 · เลือกโรงแรมแห่งแรก</div>' : '') + board(g, m, first),
      )
    }
  }
  if (!g.company?.market) return wrap('เริ่มกิจการ', btn('เลือกช่องเซฟ', 'slots'))
  if (action === 'review') {
    const l = previews.get(g)
    if (l) return wrap('ตรวจสัญญา ' + l.id, review(g, l))
  }
  if (action === 'contract' || action === 'reviseCheck') {
    const l = g.company.market.loans.find((l) => l.id === +key)
    if (l) {
      const canRevise = !l.revised && overdue(l) + fees(l) > 0
      if (action === 'reviseCheck' && canRevise) {
        const p = { ...l, revised: { signed: g.time, paid: l.paid } }
        return wrap(
          'ปรับโครงสร้าง ' + l.id,
          '<p>ขยายระยะชำระได้ครั้งเดียว ไม่คิดดอกเบี้ยเพิ่ม ค่าปรับเดิมรวมในงวดแรก</p>' +
            loanInfo(g, p) +
            scheduleTable(g, p) +
            btn('ยืนยันปรับโครงสร้าง', 'revise:' + l.id, 'primary') +
            btn('ยกเลิก', 'contract:' + l.id, 'plain'),
        )
      }
      return wrap(
        'สัญญา ' + l.id,
        loanInfo(g, l) +
          (canRevise ? btn('เจรจาปรับโครงสร้างหนี้', 'reviseCheck:' + l.id, 'primary') : '') +
          btn('กลับไปสินเชื่อ', 'loans', 'plain'),
      )
    }
  }
  return wrap('สินเชื่อบริษัท', loansPanel(g))
}
