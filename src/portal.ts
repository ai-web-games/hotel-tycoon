import * as M from './game'
import * as B from './business'
import * as C from './calendar'
import * as X from './world'
import * as T from './team'
import { economy as E } from './data'
import { guestName } from './identity'
import type { Game } from './game'
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const cash = (n: number) => '฿' + M.price(Math.round(n))
const h = (s: string) => '<h3>' + s + '</h3>'
const p = (s: string) => '<p>' + s + '</p>'
const group = (s: string) => '<div class="inline">' + s + '</div>'
const item = (s: string, n: string) => '<div class="stat"><span>' + s + '</span><b>' + n + '</b></div>'
const btn = (s: string, k: string, active = false, off = false) =>
  '<button class="' +
  (active ? 'primary' : 'full') +
  '" data-act="' +
  k +
  '" ' +
  (off ? 'disabled' : '') +
  '>' +
  s +
  '</button>'
const row = (s: string, k: string, desc = '') =>
  '<button class="row" data-act="' +
  k +
  '"><span>' +
  s +
  '<small>' +
  desc +
  '</small></span><i>›</i></button>'
const read = (id: string) => (document.getElementById(id) as HTMLInputElement).value
export const status = (g: Game) =>
  g.office
    ? 'สำนักงาน'
    : { open: 'เปิดบริการ', closing: 'เตรียมพักกิจการ', selling: 'เตรียมขาย', paused: 'พักกิจการ' }[
        g.business?.mode ?? 'open'
      ]
export const locationPicker = (n = 0) =>
  '<label class="control">ทำเลสาขา<select id="location">' +
  C.config.locations
    .map((l, i) => '<option value="' + i + '" ' + (i === n ? 'selected' : '') + '>' + l.name + '</option>')
    .join('') +
  '</select></label>'
export const dateInput = (g: Game) =>
  '<label class="control">วันเปิดกิจการ<input id="opening" type="date" value="' +
  C.proposedOpening(g) +
  '"></label>'
function pricing(g: Game) {
  const c = g.calendar!,
    l = C.location(g),
    s = C.season(g),
    d = C.businessDay(g)
  return (
    item(C.date(g), l.name + ' · ' + s.name) +
    p('ไฮซีซัน เดือน ' + l.high.join(', ') + ' · โลว์ซีซัน เดือน ' + l.low.join(', ')) +
    p(
      l.festivals
        .map(
          (f) =>
            f.name +
            ' ' +
            (f.from % 100) +
            '/' +
            Math.floor(f.from / 100) +
            '–' +
            (f.to % 100) +
            '/' +
            Math.floor(f.to / 100),
        )
        .join(' · '),
    ) +
    locationPicker(c.location) +
    btn('บันทึกทำเล', 'do:location') +
    h('ราคาห้องคืน ' + C.date(g, d)) +
    p('คิดจากราคาฐานห้อง ปรับอัตโนมัติเฉพาะห้องที่ไม่ได้ตั้งราคาเฉพาะไว้') +
    g.rooms
      .filter(X.rentable)
      .map((r) =>
        row(
          'ห้อง ' + r.no + ' · ขาย ' + cash(C.rate(g, r)),
          'room:' + r.no,
          'ฐาน ' +
            cash(r.rate) +
            ' · ตามฤดู ' +
            cash(C.recommended(g, r)) +
            (r.custom ? ' · ตั้งเอง' : '') +
            (g.growth ? ' · ประเมิน ' + cash(X.estimate(r, g)) : ''),
        ),
      )
      .join('') +
    btn('ปรับราคาตามฤดู · ' + (c.auto ? 'เปิด' : 'ปิด'), 'do:auto', c.auto) +
    btn('พักข้ามฤดู · ' + (c.firstNight ? 'ใช้ราคาคืนแรก' : 'คิดแยกคืน'), 'do:first') +
    p('ยอดจองที่ยืนยันแล้วคงราคาเดิม') +
    h('Walk-in หลังเที่ยงคืนถึงก่อน 06:00 น.') +
    p('ตั้งเฉพาะคืนแรก เลือกส่วนลด หรือกรอกราคาพิเศษแทนส่วนลด') +
    group(
      C.config.lateDiscounts
        .map((n) => btn(n + '%', 'do:discount:' + n, c.lateDiscount === n && !c.lateFlat))
        .join(''),
    ) +
    '<label class="control">ราคาพิเศษ · 0 ใช้ส่วนลด<input id="lateFlat" inputmode="numeric" type="number" min="0" max="' +
    E.maxRate +
    '" value="' +
    c.lateFlat +
    '"></label>' +
    btn('บันทึกราคาพิเศษ', 'do:flat') +
    h('เวลาเช็กเอาต์สำหรับแขกช่วงดึก') +
    group(
      C.config.lateCheckoutHours
        .map((n) => btn(n + ':00', 'do:checkout:' + n, n === c.checkoutHour))
        .join(''),
    ) +
    row('กำหนดเวลารับแขกกลางคืน', 'x:rules', 'เปิดรับ Walk-in ช่วงดึกและตั้งเงื่อนไขปลุกเจ้าของ')
  )
}
function reports(g: Game, mode = 0, offset = 0) {
  const { start, end } = C.range(g, mode, offset)
  const week = B.firstWeek(g)
  const flows = (g.company?.capital ?? []).filter((e) => e.day >= start && e.day <= end)
  const net = flows.reduce((sum, e) => sum + e.amount, 0)
  const sites = [
    ...X.branches(g).map((b) => ({ name: b.name, days: [...b.calendar!.days, C.snapshot(b)] })),
    ...(g.company?.history ?? []).map((b) => ({ name: b.name + ' · ขายแล้ว', days: b.days })),
  ]
  const officeDays = [
    ...(g.company?.officeDays ?? []),
    ...(g.office ? [...g.calendar!.days, C.snapshot(g)] : []),
  ]
  if (officeDays.length) sites.push({ name: 'สำนักงาน', days: officeDays })
  let earn = 0,
    spent = 0,
    count = 0
  const lines = sites
    .map((site) => {
      const days = site.days.filter((d) => d.day >= start && d.day <= end)
      if (!days.length) return ''
      const gain = days.reduce((a, v) => a + v.earn, 0),
        cost = days.reduce((a, v) => a + v.spend, 0),
        guests = days.reduce((a, v) => a + v.guests, 0)
      earn += gain
      spent += cost
      count += guests
      return (
        '<div class="reportCard">' +
        item(esc(site.name), cash(gain - cost)) +
        p('รับ ' + cash(gain) + ' · จ่าย ' + cash(cost) + ' · แขก ' + guests + ' กลุ่ม') +
        '</div>'
      )
    })
    .join('')
  return (
    group(C.periods.map((name, i) => btn(name, 'biz:reports:' + i + ':0', mode === i)).join('')) +
    group(
      btn('‹', 'biz:reports:' + mode + ':' + (offset - 1), false, start <= 1) +
        btn('ปัจจุบัน', 'biz:reports:' + mode + ':0') +
        btn('›', 'biz:reports:' + mode + ':' + (offset + 1), false, offset >= 0),
    ) +
    h(C.date(g, Math.max(start, 1)) + (start < end ? ' – ' + C.date(g, end) : '')) +
    item('สุทธิทุกสาขา', cash(earn - spent)) +
    item('รายรับ · รายจ่าย', cash(earn) + ' · ' + cash(spent)) +
    item('แขกเข้าพัก', count + ' กลุ่ม') +
    p('รอบบัญชี 06:00–05:59 น. รวมยอดระหว่างวันถึงตอนนี้') +
    (lines || p('ยังไม่มีข้อมูลในช่วงนี้')) +
    (flows.length
      ? h('การลงทุนและเงินกู้ส่วนกลาง') +
        flows.map((e) => item(C.date(g, e.day) + ' · ' + esc(e.title), cash(e.amount))).join('') +
        item('เงินสดเปลี่ยนแปลงรวมทุกกิจกรรม', cash(earn - spent + net))
      : '') +
    (week ? row('ผล ' + week.day + ' วันแรก', 'week') : '') +
    row('ประวัติการขายและเงินกู้', 'biz:assets')
  )
}
const otherBranches = (g: Game) => X.branches(g).filter((b) => b !== g && !B.closed(b))
function facilities(g: Game) {
  return (
    item('เงินกองกลาง', cash(g.money)) +
    p('สร้างได้ทันที ไม่เสียพื้นที่ห้องพัก ตัวละครเดินไปใช้งานด้านหลังโรงแรม') +
    (g.business?.vacated ?? [])
      .map(
        (n) =>
          h('ใช้พื้นที่เดิมห้อง ' + n) +
          group(btn('ห้องมาตรฐาน', 'do:reuse:' + n + ':1') + btn('พื้นที่ว่าง', 'do:reuse:' + n + ':0')),
      )
      .join('') +
    B.config.facilities
      .map((f) => {
        const owned = B.feature(g, f.type)
        return (
          h(f.name) +
          (owned
            ? item('สถานะ', owned.premium ? 'อัปเกรดแล้ว' : 'พร้อมใช้') +
              p(f.benefit) +
              (owned.premium ? '' : btn('อัปเกรด ' + cash(f.upgrade), 'do:upgrade:' + f.type)) +
              (f.type === 3
                ? btn('พักในห้องส่วนตัว', 'do:rest', true, g.absent || g.business?.mode === 'paused')
                : f.type === 4
                  ? row('จัดการรอบซัก', 'x:ops')
                  : row('นโยบายพักทีม', 'team:policy'))
            : btn('สร้าง ' + cash(f.cost), 'do:build:' + f.type, true, g.money < f.cost))
        )
      })
      .join('')
  )
}
function closure(g: Game) {
  const mode = g.business?.mode ?? 'open',
    selling = mode === 'selling',
    paused = mode === 'paused'
  const others = otherBranches(g)
  let html = item(esc(g.name), status(g)) + item('เงินกองกลาง', cash(g.money))
  if (mode === 'open')
    return (
      html +
      p('เมื่อเตรียมปิดจะหยุดรับแขกและการจองใหม่ทันที รอแขกเดิมออกและจัดการยอดจองล่วงหน้าได้ก่อนยืนยัน') +
      btn('เตรียมพักกิจการ', 'do:prepare:0') +
      btn('เตรียมขายสาขา', 'do:prepare:1')
    )
  html +=
    btn(paused ? 'กลับมาเปิดกิจการ' : 'ยกเลิกการเตรียมปิด', 'do:resume') +
    item('ยังมีแขกในห้อง', g.rooms.filter((r) => r.stay).length + ' ห้อง') +
    item('ค่าบำรุงระหว่างพัก', cash(B.maintenance(g)) + '/วัน') +
    item('ค่าแรงระหว่างพัก', cash(B.leaveWages(g)) + '/วัน')
  if (!selling) html += btn('เปลี่ยนเป็นเตรียมขาย', 'do:prepare:1')
  if (g.reservations.length)
    html +=
      h('ยอดจอง · ปล่อยไว้เพื่อรอจนพักครบ') +
      g.reservations
        .map(
          (v) =>
            item(guestName(v), C.date(g, v.due) + ' · ' + v.nights + ' คืน') +
            (v.declinedMove?.length
              ? p(
                  'แขกไม่สะดวกย้ายไป ' +
                    others
                      .filter((b) => v.declinedMove?.includes(X.branchId(b)))
                      .map((b) => esc(b.name))
                      .join(', '),
                )
              : '') +
            others
              .map((b) =>
                btn(
                  'เสนอย้ายไป ' + esc(b.name),
                  'do:move:' + v.id + ':' + X.branchId(b),
                  false,
                  v.declinedMove?.includes(X.branchId(b)),
                ),
              )
              .join('') +
            row('ยกเลิกและชดเชย ' + cash(B.compensation(v)), 'biz:cancel:' + v.id, 'กระทบชื่อเสียง'),
        )
        .join('')
  html +=
    h('พนักงาน · ' + (g.actors.length - 1) + ' คน') +
    g.actors
      .slice(1)
      .map((a) =>
        row(
          T.employeeName(g, a),
          'biz:member:' + M.workerId(a),
          M.roles[a.role] + ' · ' + (selling ? 'โอนย้ายหรือจ่ายชดเชย' : 'โอนย้าย · เจรจา · เลิกจ้าง'),
        ),
      )
      .join('')
  if (others.length)
    html +=
      h('โอนทรัพย์สิน') +
      p('โอนเฟอร์นิเจอร์ในคลัง ผ้า และของใช้ทั้งหมดเมื่อไม่มีงานค้าง อุปกรณ์ติดตั้งยังอยู่ที่สาขา') +
      others.map((b) => btn('ย้ายคลังไป ' + esc(b.name), 'do:stock:' + X.branchId(b))).join('')
  const reason = B.canFinish(g, selling)
  if (!paused)
    html +=
      h('ขั้นตอนสุดท้าย') +
      (reason ? p(reason) : '') +
      (selling
        ? btn('ดูราคาประเมินและยอดสุทธิ', 'biz:sale', true)
        : btn('ยืนยันพักกิจการ', 'do:pause', true, !!reason))
  return html
}
function assets(g: Game) {
  const c = g.company,
    loan = c?.loan,
    hist = c?.history ?? [],
    offer = B.offerLoan(g)
  return (
    item('เงินกองกลาง', cash(g.money)) +
    item('ชื่อเสียงสะสม', M.price(X.goals(g)[5].value) + ' ดาว') +
    (loan
      ? item('คงเหลือชำระ', cash(loan.remaining)) +
        p(
          'งวดถัดไป ' +
            C.date(g, loan.next) +
            ' เวลา 06:00 น. · ' +
            cash(Math.min(loan.remaining, loan.instalment)) +
            ' ต่อวันจนหมด',
        )
      : '') +
    (g.office
      ? (g.growth
          ? btn('ตลาดโรงแรม', 'market:buy') + btn('สินเชื่อบริษัท', 'market:loans')
          : item('ทุนเปิดโรงแรม', cash(E.branch))) +
        (c?.workEnd
          ? p('กำลังรับจ้าง · อีก ' + Math.ceil(c.workEnd - g.time) + ' นาที ปิดเมนูเพื่อเดินเวลา')
          : (g.growth ? '' : btn('เปิดโรงแรมใหม่', 'x:new', true, g.money < E.branch)) +
            btn(
              'รับงาน ' + M.durationText(B.config.officeShiftMinutes) + ' · ' + cash(B.config.officeShiftPay),
              'do:shift',
            ) +
            (!g.growth && !loan && offer.amount
              ? h('เงินกู้เปิดกิจการ') +
                item('เงินต้นรวมทุนสำรอง', cash(offer.amount)) +
                item(
                  'ดอกเบี้ย ' + Math.round(B.config.loanInterest * 100) + '%',
                  cash(offer.total - offer.amount),
                ) +
                item('รวมชำระ', cash(offer.total)) +
                p(
                  'หักจากกองกลางเริ่ม ' +
                    C.date(g, M.day(g) + 1) +
                    ' เวลา 06:00 น. ทุกวัน ' +
                    B.config.repayDays +
                    ' งวด งวดละ ' +
                    cash(offer.instalment) +
                    ' งวดสุดท้ายหักเท่ายอดคงเหลือ',
                ) +
                btn('ยืนยันกู้ ' + cash(offer.amount), 'do:borrow')
              : ''))
      : '') +
    h('ประวัติการขาย') +
    (hist
      .slice()
      .reverse()
      .map(
        (a) =>
          item(esc(a.name) + ' · ' + C.date(g, a.day), cash(a.price)) +
          p('แขก ' + a.visits + ' กลุ่ม · ชื่อเสียง ' + a.stars + ' ดาว'),
      )
      .join('') || p('ยังไม่มีการขายสาขา')) +
    row('รายงานย้อนหลัง', 'biz:reports:0:0') +
    row('จัดการเซฟ', 'slots')
  )
}
export function panel(g: Game, cmd: string): [string, string] {
  const [, key, x, y] = cmd.split(':'),
    n = Number(x) || 0,
    m = Number(y) || 0
  switch (key) {
    case 'migration':
      return [
        'เปิดเซฟเวอร์ชันก่อน',
        p(
          'เล่นมาแล้ว ' +
            (C.civilDay(g) - 1) +
            ' วัน แก้ไขวันที่เปิดกิจการได้ครั้งนี้ครั้งเดียว ทุกสาขาจะใช้ปฏิทินเดียวกัน',
        ) +
          dateInput(g) +
          p(
            'เก็บชื่อเดิมเป็นชื่อเล่น ย้ายห้องหลังบ้านและอุปกรณ์โดยอัตโนมัติ เลือกใช้พื้นที่เดิมในเมนูหลังบ้านได้ ค่าแรงเดิมจะคงไว้จนกว่าจะยืนยันเปลี่ยน',
          ) +
          btn('ยืนยันและเล่นต่อ', 'do:migrate', true) +
          btn('ส่งออกเซฟก่อนย้าย', 'download'),
      ]
    case 'facilities':
      return ['ระบบหลังบ้าน', facilities(g)]
    case 'pricing':
      return ['ฤดูกาลและราคาห้อง', pricing(g)]
    case 'reports':
      return ['รายงานย้อนหลัง', reports(g, n, m)]
    case 'close':
      return ['จัดการสถานะสาขา', closure(g)]
    case 'assets':
      return [g.office ? 'สำนักงานเจ้าของกิจการ' : 'ประวัติและเงินกู้', assets(g)]
    case 'cancel': {
      const v = g.reservations.find((v) => v.id === n)!
      return [
        'ยืนยันยกเลิกการจอง',
        p(guestName(v) + ' · ' + C.date(g, v.due)) +
          p('ชื่อเสียงลดลงได้ถึง ' + B.config.reputationLoss + ' ดาว') +
          btn('จ่ายชดเชย ' + cash(B.compensation(v)), 'do:cancel:' + n, true),
      ]
    }
    case 'member': {
      const a = g.actors.find((a) => M.workerId(a) === n)!
      return [
        T.employeeName(g, a),
        item('ค่าแรงต่อวัน', cash(T.employeeWage(g, a))) +
          (g.business?.mode === 'selling'
            ? ''
            : h('เสนอค่าแรงช่วงพักกิจการ') +
              item('ปัจจุบัน', (g.business?.leave[n] ?? 100) + '%') +
              group(B.config.leaveOffers.map((i) => btn(i + '%', 'do:leave:' + n + ':' + i)).join(''))) +
          (!T.enabled(g) && otherBranches(g).some(T.enabled)
            ? row('ตรวจสัญญาเดิมก่อนโอน', 'team:contracts', 'เลือกกะและยืนยันค่าแรงก่อนย้ายเข้าระบบกะ')
            : '') +
          otherBranches(g)
            .map((b) => btn('โอนไป ' + esc(b.name), 'do:transfer:' + n + ':' + X.branchId(b)))
            .join('') +
          btn('ยืนยันเลิกจ้างและชดเชย ' + cash(B.termination(g, a)), 'do:release:' + n),
      ]
    }
    case 'sale': {
      const v = B.value(g),
        err = B.canFinish(g, true),
        balance = g.money + v.net
      return [
        'ประเมินขาย · ' + esc(g.name),
        item('อาคาร', cash(v.building)) +
          item('ทรัพย์สินคงเหลือ', cash(v.assets)) +
          item('ผลประกอบการและชื่อเสียง', cash(v.goodwill)) +
          p(
            'กำไรเฉลี่ย ' +
              cash(v.profit) +
              '/วัน · อัตราเข้าพัก ' +
              Math.round(v.occupation * 100) +
              '% · ' +
              v.stars.toFixed(1) +
              ' ดาว · แขกประจำ ' +
              X.state(g).returning +
              ' กลุ่ม',
          ) +
          item('หักค่าจ้างค้างจ่าย', cash(v.wage)) +
          item('หักค่าชดเชย', cash(v.staff)) +
          item('ยอดสุทธิ', cash(v.net)) +
          item('กองกลางหลังขาย', cash(balance)) +
          (X.branches(g).length === 1
            ? p(
                'สาขาสุดท้าย · หลังขายจะเข้าสำนักงานเจ้าของกิจการ' +
                  (!g.growth && balance < E.branch
                    ? ' ต้องหาเงินเพิ่มอีก  ' + cash(E.branch - balance) + ' เลือกรับงานหรือกู้เงินได้'
                    : ''),
              )
            : '') +
          p(err || 'การขายมีผลทันทีและยกเลิกไม่ได้') +
          btn('ยืนยันขายสาขา', 'do:sell', true, !!err),
      ]
    }
  }
  return ['บริหารสาขา', closure(g)]
}
export function act(g: Game, cmd: string): [string, string] {
  const [, key, x, y] = cmd.split(':'),
    n = +x,
    m = +y,
    c = g.calendar!,
    b = (id: number) => X.branches(g).find((t) => X.branchId(t) === id)!
  const close = 'biz:close',
    assets = 'biz:assets',
    facilities = 'biz:facilities',
    pricing = 'biz:pricing'
  switch (key) {
    case 'migrate':
      return [B.migrate(g, read('opening')), '']
    case 'rest':
      return [B.privateRest(g), '']
    case 'build':
    case 'upgrade':
      return [B.buy(g, n, key === 'upgrade'), facilities]
    case 'reuse':
      return [B.reuse(g, n, !!m), facilities]
    case 'auto':
      c.auto = !c.auto
      break
    case 'first':
      c.firstNight = !c.firstNight
      break
    case 'location':
      c.location = Number(read('location'))
      break
    case 'checkout':
      c.checkoutHour = n
      break
    case 'discount':
      c.lateDiscount = n
      c.lateFlat = 0
      break
    case 'flat': {
      const val = Number(read('lateFlat'))
      if (val !== 0 && !X.validRate(val)) return [X.rateHint(), pricing]
      c.lateFlat = val
      break
    }
    case 'prepare':
      return [B.startClosing(g, n ? 'selling' : 'closing'), close]
    case 'resume':
      return [B.startClosing(g, 'open'), close]
    case 'pause':
      return [B.startClosing(g, 'paused'), close]
    case 'move':
      return [B.moveBooking(g, g.reservations.find((v) => v.id === n)!, b(m)), close]
    case 'cancel':
      return [B.cancel(g, g.reservations.find((v) => v.id === n)!), close]
    case 'leave':
      return [B.negotiate(g, g.actors.find((a) => M.workerId(a) === n)!, m), 'biz:member:' + n]
    case 'transfer':
    case 'release':
      return [B.staffChange(g, n, key === 'transfer' ? b(m) : undefined), close]
    case 'stock':
      return [B.canFinish(g, false) || B.moveAssets(g, b(n)), close]
    case 'sell':
      return [B.sell(g), g.office ? assets : 'x:network']
    case 'borrow':
      return [B.borrow(g), assets]
    case 'shift':
      return [B.startShift(g), '']
    default:
      return ['ไม่พบคำสั่ง', '']
  }
  return ['', pricing]
}
