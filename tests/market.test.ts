import test from 'node:test'
import assert from 'node:assert/strict'
import * as K from '../src/market'
import * as M from '../src/game'
import * as B from '../src/business'
import * as X from '../src/world'
import * as C from '../src/calendar'
import * as T from '../src/team'
import { pack, parseFile, safe } from '../src/storage'
import { positions } from '../src/data'

const reload = (g: M.Game) => parseFile(JSON.stringify(pack(g)))
const market = (g: M.Game) => g.company!.market!
function close(g: M.Game) {
  for (const b of g.office ? [g] : X.branches(g)) b.time = M.day(b) * 1440 - 1
  M.tick(g, 1)
}
function office(seed = 42) {
  const g = K.newGame('บริษัทหนึ่ง', 1, seed)
  g.guests = []
  assert.equal(B.startClosing(g, 'selling'), '')
  assert.equal(B.sell(g), '')
  assert.equal(g.office, true)
  return reload(g)
}
function checkPurchase(g: M.Game, o: K.Listing) {
  assert.equal(g.name, o.name)
  assert.equal(g.calendar!.location, o.location)
  assert.equal(g.site!.floor, X.floorNo(o.rooms.at(-1)!.no))
  assert.deepEqual(
    g.rooms.map(({ no, layout }) => ({ no, layout })),
    o.rooms,
  )
  assert.deepEqual(
    g.actors.slice(1).map((a) => a.role),
    o.staff,
  )
  assert.deepEqual(
    g.grounds!.venues.map((v) => v.kind),
    o.services,
  )
  assert.equal(g.grounds!.lift, o.lift)
  assert.equal(g.computer, o.computer)
  assert.equal(
    T.wagesDue(g),
    o.staff.reduce((n, role) => n + positions[role].daily, 0),
  )
  assert.ok(g.rooms.every((r) => X.rentable(r) && X.capacity(r) >= 2 && M.status(g, r) === 'ว่าง'))
  assert.equal(g.all.earn + g.all.guests + g.all.spend, 0)
  const sale = B.value(g)
  assert.ok(sale.net < o.price)
  assert.ok(sale.building + sale.assets < o.price, 'even after moving staff and warehouse assets')
}

test('market startup is a draft until confirmation, backtracking keeps listings and never invests twice', () => {
  const g = M.createGame()
  const original = structuredClone(g)
  assert.equal(K.act(g, 'market:start').page, 'market:start')
  assert.match(K.panel(g, 'market:start')[1], /companyName/)
  assert.ok(K.act(g, 'market:name', '  ').error)
  assert.equal(K.act(g, 'market:name', '<A&B>').page, 'market:difficulty')
  assert.match(K.panel(g, 'market:difficulty')[1], /&lt;A&amp;B&gt;/)
  K.act(g, 'market:level:2')
  const board = K.panel(g, 'market:first')[1]
  assert.match(board, /12,000/)
  assert.ok(K.act(g, 'market:confirm:3').error)
  assert.match(K.panel(g, 'market:first:1')[1], /ยืนยันซื้อ/)
  K.act(g, 'market:edit')
  K.act(g, 'market:name', '<A&B>')
  K.act(g, 'market:level:2')
  assert.equal(K.panel(g, 'market:first')[1], board)
  assert.deepEqual(g, original)
  const h = K.act(g, 'market:confirm:1').game!
  assert.equal(h.company!.companyName, '<A&B>')
  assert.equal(h.time, 0)
  assert.equal(h.calendar!.opening, C.today())
  assert.equal(h.company!.capital!.length, 1)
  assert.ok(K.act(g, 'market:confirm:1').error)
  assert.ok(K.purchase(h, 1))
  assert.ok(X.openBranch(h, 'legacy'))
  assert.equal(h.company!.capital!.length, 1)
})

test('each difficulty has a viable property and listings always match purchased beds, wages and services', () => {
  const names = new Set<string>(),
    prices = new Set<number>()
  for (const [difficulty, funds] of [17000, 15000, 12000].entries()) {
    for (let seed = 0; seed < 32; seed++) {
      const m = K.createMarket(difficulty, seed)
      assert.ok(m.offers[0].price < funds)
      for (const o of m.offers) {
        if (o.price > funds) continue
        const g = reload(K.newGame('บริษัทดาว', difficulty, seed, o.id))
        names.add(g.name)
        prices.add(o.price)
        assert.equal(g.money, funds - o.price)
        assert.equal(g.company!.capital![0].amount, -o.price)
        assert.equal(market(g).purchases[0].offer.id, o.id)
        assert.equal(K.summary(g).visits, 0)
        checkPurchase(g, o)
      }
    }
  }
  assert.ok(names.size >= 9)
  assert.ok(prices.size >= 5)
})

test('only expired offers rotate at 06:00, freeze/load preserves remaining offers and premium expansions', () => {
  const g = office()
  const before = structuredClone(market(g))
  g.time = 1439
  g.decisionHold = true
  M.tick(g, 1000)
  assert.deepEqual(market(reload(g)), before)
  g.decisionHold = false
  M.tick(g, 1)
  assert.deepEqual(market(g).offers.slice(1), before.offers.slice(1))
  assert.notEqual(market(g).offers[0].id, before.offers[0].id)
  assert.ok(K.purchase(g, before.offers[0].id))
  assert.deepEqual(market(reload(g)), market(g))
  let premium = 0
  for (let i = 0; i < 48; i++) {
    close(g)
    const h = reload(g)
    h.money = 30000
    const offer = market(h).offers[2]
    if (offer.rooms.length === 4) premium++
    assert.equal(K.purchase(h, offer.id), '')
    checkPurchase(reload(h), offer)
    assert.equal(h.money, 30000 - offer.price)
  }
  assert.ok(premium > 0)
})

test('pooled loan proceeds buy another branch, survive a sale and reopen without new equity', () => {
  let g = K.newGame('บริษัทดาว', 1, 3)
  g.guests = []
  const o = market(g).offers[1]
  const needed = o.price - g.money
  assert.ok(K.purchase(g, o.id))
  assert.equal(K.sign(g, K.quote(g, needed, 14)), '')
  assert.match(K.panel(g, 'market:buy:' + o.id)[1], /หลังซื้อจะขาดอีก/)
  assert.equal(K.purchase(g, o.id), '')
  assert.ok(K.purchase(g, o.id))
  g = reload(g)
  assert.equal(g.money, 0)
  assert.equal(X.switchView(g, 2), '')
  checkPurchase(g, o)
  g.name = 'โรงแรมเปลี่ยนชื่อ'
  assert.equal(g.company!.companyName, 'บริษัทดาว')
  const debt = K.summary(g).balance
  for (let i = 0; i < 2; i++) {
    B.startClosing(g, 'selling')
    assert.equal(B.sell(g), '')
    g = reload(g)
    assert.equal(K.summary(g).balance, debt)
  }
  assert.ok(g.office)
  assert.ok(B.borrow(g))
  assert.match(K.panel(g, 'market:loans')[1], /สัญญา 1/)
  const opening = g.calendar!.opening
  const cash = g.money
  const next = market(g).offers[2]
  assert.equal(K.purchase(g, next.id), '')
  g = reload(g)
  assert.equal(g.money, cash - next.price)
  assert.equal(K.summary(g).balance, debt)
  assert.equal(g.company!.companyName, 'บริษัทดาว')
  assert.equal(g.calendar!.opening, opening)
  assert.equal(g.company!.capital!.filter((e) => e.amount > 0).length, 3)
})

test('all three terms reconcile through partial-day signing, 06:00 debits and reloads, last payment absorbs rounding', () => {
  for (const term of [7, 14, 30]) {
    for (const minute of [0, 0.01, 420, 1439.9, 1440]) {
      let g = office()
      if (minute === 1440) close(g)
      g.time = minute
      const start = g.money
      const l = K.quote(g, 5001, term)
      const preview = K.schedule(g, l)
      assert.equal(K.sign(g, l), '')
      assert.ok(K.sign(g, l))
      assert.equal(preview.length, term)
      assert.equal(preview[0].day, minute === 0 ? 2 : 3)
      assert.equal(preview.at(-1)!.cash, start - l.interest)
      assert.equal(K.summary(g).nextPayment, Math.floor((l.principal + l.interest) / term))
      if (minute && minute < 1440) {
        close(g)
        assert.equal(g.money, start + l.principal)
      }
      for (const row of preview) {
        g.report = null
        g.time = M.day(g) * 1440 - 0.01
        g = reload(g)
        M.tick(g, 0.01)
        assert.equal(g.money, row.cash)
        assert.equal(g.company!.capital![0].amount, -row.amount)
        assert.equal(g.company!.capital![0].day, row.day)
      }
      close(g)
      assert.equal(g.money, start - l.interest)
      assert.equal(K.summary(reload(g)).balance, 0)
    }
  }
})

test('weighted branch reviews change future rates, multiple loans share their limit and same-day totals', () => {
  let g = K.newGame('ดาว', 0, 35)
  g.money = 100000
  assert.equal(K.purchase(g, 2), '')
  g = reload(g)
  const base = K.summary(g)
  assert.equal(base.rate, 500)
  const first = K.quote(g, 4000, 7)
  assert.equal(K.sign(g, first), '')
  const b = g.company!.others[0]
  g.site!.stars = 1
  g.all.guests = 1
  b.site!.stars = 45
  b.all.guests = 9
  const s = K.summary(g)
  assert.equal(s.rating, 4.6)
  assert.ok(s.rate < base.rate)
  assert.equal(s.available, s.limit - 4000)
  assert.throws(() => K.quote(g, s.available + 1, 7))
  const second = K.quote(g, 2000, 30)
  const preview = K.schedule(g, second)
  K.sign(g, second)
  assert.equal(market(g).loans[0].rate, base.rate)
  assert.equal(K.summary(g).nextPayment, preview[0].amount)
  const wages = T.wagesDue(b)
  close(g)
  assert.equal(g.money, preview[0].cash - wages)
  assert.equal(g.company!.capital!.filter((e) => e.day === 2 && e.amount < 0).length, 2)
  assert.equal(K.summary(reload(g)).balance, 6000 + first.interest + second.interest - preview[0].amount)
})

test('partial collection, penalties, credit, one negotiated extension and recovery after last sale', () => {
  let g = office()
  const l = K.quote(g, 5000, 7)
  K.sign(g, l)
  g.money = 200
  close(g)
  g = reload(g)
  const s = K.summary(g)
  assert.equal(g.money, 0)
  assert.equal(s.arrears, 550)
  assert.equal(s.penalties, 6)
  assert.equal(s.available, 0)
  assert.ok(s.credit < 100)
  assert.equal(g.company!.capital![0].amount, -200)
  assert.match(K.panel(g, 'market:contract:1')[1], /เจรจา/)
  assert.match(K.panel(g, 'market:reviseCheck:1')[1], /ค่าปรับเดิม/)
  assert.equal(K.restructure(g, 1), '')
  assert.ok(K.restructure(g, 1))
  g = reload(g)
  assert.equal(K.summary(g).arrears, 0)
  assert.equal(K.summary(g).balance, s.balance)
  assert.equal(B.startShift(g), '')
  M.tick(g, B.config.officeShiftMinutes)
  close(g)
  assert.equal(g.money, B.config.officeShiftPay - Math.floor(5050 / 30) - 6)
  assert.ok(K.summary(g).credit > s.credit)
  assert.equal(K.summary(g).penalties, 0)
  assert.ok(K.summary(reload(g)).available > 0)
})

test('loan preview is reversible, signing is idempotent and invalid sale or loan data fails import', () => {
  const g = K.newGame('บริษัท', 2, 1)
  const before = g.money
  assert.ok(K.act(g, 'market:quote:14', '-1').error)
  assert.equal(K.act(g, 'market:quote:14', '4000').page, 'market:review')
  assert.match(K.panel(g, 'market:review')[1], /ยืนยันกู้/)
  assert.equal(g.money, before)
  assert.equal(K.act(g, 'market:sign:1').page, 'market:loans')
  assert.ok(K.act(g, 'market:sign:1').error)
  assert.equal(g.money, before + 4000)
  for (const corrupt of [
    (m: K.Market) => m.loans[0].interest++,
    (m: K.Market) => m.loans[0].paid++,
    (m: K.Market) => m.loans[0].through++,
    (m: K.Market) => (m.offers[0].price = 1),
    (m: K.Market) => (m.offers[0].rooms[0].layout.span = 9),
    (m: K.Market) => (m.offers[0].id = m.offers[1].id),
    (m: K.Market) => (m.purchases.length = 0),
  ]) {
    const h = reload(g)
    corrupt(market(h))
    assert.equal(safe(pack(h)), null)
  }
})

test('folded payroll at day close survives an immediate financed purchase and save without advancing time', () => {
  let g = K.newGame('บริษัทเมือง', 1, 0, 2)
  g.guests = []
  g.money = 0
  close(g)
  assert.equal(g.issue?.type, 'wage')
  g.decisionHold = g.folded = true
  const wage = g.issue!.amount
  const account = market(g).offers[0]
  assert.equal(K.sign(g, K.quote(g, account.price + wage, 14)), '')
  assert.equal(K.purchase(g, account.id), '')
  assert.match(K.loanWarning(g), /เงินขาด/)
  g = reload(g)
  assert.equal(g.issue?.amount, wage)
  assert.equal(g.money, wage)
  M.answer(g, true)
  M.tick(g, 420)
  assert.equal(g.time, 1440)
  assert.equal(g.money, 0)
  assert.ok(reload(g).decisionHold)
})

test('large income can support ฿50,000 at the starting rate, plus a second contract within the same cap', () => {
  const g = K.newGame('บริษัทดาว', 1, 4)
  M.money(g, 'รายได้โรงแรม', 30000)
  const loan = K.quote(g, 50000, 14)
  assert.equal(loan.interest, 2500)
  assert.ok(K.schedule(g, loan).every((row) => row.amount === 3750))
  assert.equal(K.sign(g, loan), '')
  const limit = K.summary(g).available
  assert.ok(limit > 0)
  assert.equal(K.sign(g, K.quote(g, limit, 30)), '')
  assert.equal(K.summary(g).available, 0)
  assert.throws(() => K.quote(g, 100, 7))
  assert.equal(K.summary(reload(g)).principal, 50000 + limit)
})

test('preparing a sale cannot silently turn away a guest with a folded proposal', () => {
  const g = K.newGame('บริษัทดาว', 1, 42)
  const v = g.guests[0]
  g.folded = g.decisionHold = true
  v.room = g.rooms[0].no
  g.issue = { type: 'offer', id: v.id, amount: 700 }
  assert.ok(B.startClosing(g, 'selling'))
  assert.equal(reload(g).guests[0].id, g.issue.id)
  g.issue = null
  v.online = true
  v.room = 0
  X.raise(g, 'discount:' + v.id, 'ขอลดราคา', '700', 'ตกลง', 'ปฏิเสธ')
  assert.ok(B.startClosing(g, 'closing'))
  assert.equal(reload(g).guests[0].id, v.id)
})
