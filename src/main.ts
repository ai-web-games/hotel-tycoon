import * as Market from './market'
import * as Terrace from './terrace'
import * as Grounds from './grounds'
import * as Rooms from './rooms'
import { version } from '../package.json'
import { illustration } from './shortcuts'
import * as Campus from './campus'
import * as C from './calendar'
import * as B from './business'
import * as P from './portal'
import * as App from './pwa'
import * as Power from './power'
import { guestName } from './identity'
import './mobile.css'
import '@fontsource/noto-sans-thai/500.css'
import '@fontsource/noto-sans-thai/700.css'
import '@fontsource/noto-sans-thai/800.css'
import './style.css'
import * as X from './world'
import * as D from './desk'
import * as T from './team'
import { scrollFloors } from './art'
import './market.css'
import './grounds.css'
import './growth.css'
import './expansion.css'
import { economy as E, rules } from './data'
const { clock, service: serviceRules } = rules
import * as M from './game'
import type { Game, Guest, Room } from './game'
import { scenery, building, portrait, draw, person, loungeView } from './art'
import { icon } from './icons'
import { Vault, safe, parseFile, download } from './storage'

const $ = (id: string) => document.getElementById(id)!
const esc = (v: string) =>
  v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const baht = (n: number) => '฿' + M.price(n)
const btn = (label: string, act: string, cls = '', disabled = false) =>
  `<button data-act="${act}" class="${cls}" ${disabled ? 'disabled' : ''}>${label}</button>`
const row = (label: string, act: string, detail = '', right = '', disabled = false) =>
  btn(
    `<span>${label}${detail ? `<small>${detail}</small>` : ''}</span><b>${right} <i>›</i></b>`,
    act,
    'row',
    disabled,
  )
const info = (s: string) => `<p>${s}</p>`
const section = (s: string) => `<h3>${s}</h3>`
const inline = (s: string) => `<div class="inline">${s}</div>`
const stat = (s: string, v: string) => `<div class="stat"><span>${s}</span><b>${v}</b></div>`
const ok = (s: string, a: string, off = false) => btn(s, a, 'primary', off)
const badge = (s: string) => `<strong class="badge">${s}</strong>`
const empty = (s: string) => `<div class="empty">${s}</div>`
const portraitOf = (v: Guest) => `<svg class="guest-face" viewBox="-23 -72 46 46">${person(v.face)}</svg>`
const costInfo = (n: number) => M.price(n) + ' บาท'
const vault = new Vault()
let g: Game = M.createGame(),
  key = 0,
  loaded = false,
  waiting = true,
  temporary = false,
  busy = false
document.title = 'Hotel Tycoon · v' + version
let originalSlot = -1
let draftSlot = 0
let dialog = '',
  stack: string[] = [],
  pending: Game | null = null,
  err = '',
  saved = '',
  lastSave = 0,
  dirty = false,
  revision = 0
let lastNote = 0,
  noticeTimer = 0
$('app').innerHTML =
  scenery +
  `<div id="light"></div><div id="game">
 <header>
 <button class="pill time" data-act="clock" aria-label="วันและความเร็วเกม"><span id="dayIcon">${icon('sun')}</span><span id="day">วันที่ 1</span><b id="clock">${M.timeText(0)}</b><em id="fast"></em></button>
 <button class="pill cash" data-act="ledger" aria-label="บัญชี">${icon('coin')}<b id="money"></b></button>
 <button class="pause" aria-label="หยุดเกมและจัดการเซฟ" data-act="pause">${icon('pause')}</button>
 </header>
 <div id="officeView" hidden></div><div id="scene">${building}<div id="upperHits"></div><div id="floorNav"></div><div id="workerHits"></div><button id="branchStrip" hidden data-act="x:network"></button>
 ${M.numbers.map((n) => `<button class="room r${n}" data-act="room:${n}"><span id="chip${n}">${n}</span></button>`).join('')}
 <button id="desk" data-act="service" aria-label="เคาน์เตอร์ต้อนรับ"></button>
 <button id="bookingTap" data-act="booking" hidden aria-label="คอมพิวเตอร์ เปิดปฏิทินจอง"><span id="bookRequests"></span></button>
 <button id="full" data-act="service" hidden><b>ห้องเต็ม</b></button>
 <button id="lounge" data-act="lounge" aria-label="ห้องรับรอง"><span id="seatCount"></span></button>
 <button id="ownerRest" data-act="queue" hidden aria-label="เจ้าของพักหลังเคาน์เตอร์ ดูพลังงานและคิว"></button>
 <button id="bell" data-act="service" aria-label="แขกรอรับบริการ">${icon('bell')}</button>
 <button id="hint" data-act="service" hidden>แตะรับแขก</button>
 </div>
 <button id="legacySwitch" data-act="newEdition" hidden>เซฟเดิม　·　เล่นรุ่นบริษัทใหม่ ›</button>
 <div id="hotelMark" aria-hidden="true"><small>★　★　★</small>HOTEL <strong>TYCOON</strong></div>
 <div id="growthBar" hidden><button data-act="jobs" id="attention"></button><button id="hold" data-act="decision"></button></div>
 <button id="task" data-act="queue"><span class="portrait">${portrait}</span>
 <span class="activity"><span><b id="job"></b><b id="pct"></b></span><span class="track"><span id="fill"></span></span></span>
 <span class="list">${icon('list')}<b id="count"></b></span></button>
 <nav><button data-act="hotel">${icon('hotel')}โรงแรม</button>
 <button data-act="service">${icon('bell')}บริการ<span id="dot"></span></button>
 <button data-act="team">${icon('team')}ทีมงาน</button>
 <button data-act="manage">${icon('book')}บริหาร<span id="supplyDot"></span></button></nav>
 </div>
 <div id="veil" hidden><section id="sheet" role="dialog" aria-modal="true" aria-labelledby="title"><div id="top"></div><div id="content"></div></section></div>
 <aside id="notice" role="status" hidden></aside>
 <input type="file" id="file" hidden accept="application/json,.json">`
Grounds.setPerson(person)
Campus.mount($('scene'), () => g)
function outstanding() {
  return X.branches(g).reduce((n, b) => n + (b.pending?.length ?? 0) + (b.issue ? 1 : 0), 0)
}
function trackDecision() {
  if (g.growth && X.blocker(g)) g.decisionHold = true
}
function alerts() {
  return X.branches(g).flatMap((b) => {
    const stock = M.stock(b)
    const warning = b === g && g.growth ? Market.loanWarning(g) : ''
    const problems = stock.alerts.length ? ['ผ้าหรือของใช้ใกล้หมด'] : []
    if (b.growth) problems.push(...Grounds.problems(b))
    if (warning) problems.unshift(warning)
    if (b.rooms.some((r) => !r.stay && !r.build && r.dirt.some(Boolean) && !M.roomTask(b, r.no))) {
      if (!stock.linen || !stock.kits) problems.push('เก็บห้องไม่ได้ · เช็กผ้าและของใช้')
      else if (!b.actors.some((a) => X.ready(b, a, 1))) problems.push('รอคนเก็บห้อง')
    }
    if (b.guests.some((v) => !M.guestJob(b, v))) problems.push('แขกรอบริการ')
    return problems.map((text) => ({ b, text }))
  })
}
// Keep expanded sections while navigating into a room or a management form.
const expanded = new Map<string, boolean>()
function accordion(key: string, title: string, caption: string, content: string, initial = false) {
  const open = expanded.get(key) ?? initial
  return (
    '<details class="category" data-section="' +
    key +
    '" ' +
    (open ? 'open' : '') +
    '><summary>' +
    '<span>' +
    title +
    '</span>' +
    (caption ? '<small>' + caption + '</small>' : '') +
    '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>' +
    '<div class="categoryItems">' +
    content +
    '</div></details>'
  )
}
$('content').addEventListener(
  'toggle',
  (e) => {
    const el = e.target
    if (el instanceof HTMLDetailsElement && el.dataset.section && el.isConnected)
      expanded.set(el.dataset.section, el.open)
  },
  true,
)
function roomList() {
  const line = (r: Room) =>
    row('ห้อง ' + r.no, 'room:' + r.no, M.status(g, r), X.rentable(r) ? baht(C.rate(g, r)) : '')
  if (!g.growth || g.rooms.length <= 5) return g.rooms.map(line).join('')
  const levels = Array.from(new Set(g.rooms.map((r) => X.floorNo(r.no)))).sort((a, b) => a - b)
  return (
    '<div class="categories">' +
    levels
      .map((f) => {
        const rooms = g.rooms.filter((r) => X.floorNo(r.no) === f)
        const ready = rooms.filter((r) => X.rentable(r) && !r.stay && M.status(g, r) === 'ว่าง').length
        const count = rooms.filter(X.rentable).length
        const dirty = rooms.filter((r) => r.dirt.some(Boolean)).length
        const caption = count
          ? 'ว่าง ' + ready + '/' + count + (dirty ? ' · รอเก็บ ' + dirty : '')
          : 'กำลังก่อสร้าง'
        return accordion(
          'floor-' + X.branchId(g) + '-' + f,
          'ชั้น ' + f,
          caption,
          rooms.map(line).join(''),
          dirty > 0,
        )
      })
      .join('') +
    '</div>'
  )
}
// Main navigation stays separate from the direct actions on the building.
function menuLine(art: string, name: string, detail: string, action: string, value = '') {
  return btn(
    art + '<span>' + name + '<small>' + detail + '</small></span><strong>' + value + '</strong><i>›</i>',
    action,
    'menuLine',
  )
}
function dashboard(page: string): [string, string] {
  const title = (label: string, detail = esc(g.name)) => label + '<small>' + detail + '</small>'
  switch (page) {
    case 'hotel':
      return [
        title('โรงแรม'),
        (B.closed(g) ? menuLine(icon('book'), P.status(g), 'จัดการยอดจองและการเปิดสาขา', 'biz:close') : '') +
          menuLine(icon('hotel'), 'ห้องพัก', 'ราคาและสถานะห้อง', 'rooms') +
          menuLine(illustration('build'), 'สร้างและขยาย', 'เพิ่มห้อง ชั้น และจัดการเฟอร์นิเจอร์', 'x:plan') +
          menuLine(illustration('services'), 'พื้นที่บริการ', 'เลือกแปลงฝั่งซ้ายหรือฝั่งขวา', 'zones') +
          menuLine(illustration('lift'), 'ลิฟต์', 'ติดตั้งและอัปเกรด', 'grounds:lift'),
      ]
    case 'service': {
      const requests = M.bookingRequests(g).length
      const waiting = g.guests.filter((v) => (!v.online || v.booked) && !M.guestJob(g, v)).length
      return [
        title('บริการ'),
        menuLine(illustration('jobs'), 'งานและคิว', 'งานที่กำลังทำและงานค้างทุกสาขา', 'jobs') +
          menuLine(
            icon('bell'),
            'รับแขก',
            'เคาน์เตอร์และห้องรับรอง',
            'service',
            waiting ? 'รอ ' + waiting : '',
          ) +
          (g.computer
            ? menuLine(
                icon('book'),
                'การจอง',
                'ปฏิทินและคำขอออนไลน์',
                'booking',
                requests ? requests + ' คำขอ' : '',
              )
            : '') +
          menuLine(
            illustration('stock'),
            'คลังของใช้',
            'ผ้า ' + g.linen + ' ชุด · ของใช้ ' + g.kits + ' ชุด',
            'stock',
          ) +
          menuLine(illustration('services'), 'สิ่งอำนวยความสะดวก', 'สร้างและจัดการบริการ', 'grounds:home'),
      ]
    }
    case 'team':
      return [
        title('ทีมงาน'),
        menuLine(illustration('jobs'), 'เจ้าของ', 'โหมด' + modes[M.ownerMode(M.ownerSite(g))], 'staff') +
          menuLine(icon('team'), 'พนักงาน', 'จัดกะและรับสมัคร', 'team') +
          menuLine(illustration('services'), 'ทีมบริการ', 'จัดคนประจำสิ่งอำนวยความสะดวก', 'grounds:home') +
          menuLine(icon('bell'), 'คิวงานและการพักผ่อน', 'จัดคิวและดูพลังงาน', 'queue'),
      ]
    case 'manage':
      return [
        title('บริหาร', esc(g.company?.companyName ?? g.name)),
        menuLine(icon('coin'), 'การเงิน', 'รายรับ รายจ่าย และสินเชื่อ', 'ledger', baht(g.money)) +
          menuLine(icon('hotel'), 'สาขาและการลงทุน', 'จัดการสาขาและการเดินทาง', 'x:network') +
          menuLine(illustration('build'), 'ตลาดโรงแรม', 'เลือกซื้อโรงแรมเพิ่ม', 'market:buy') +
          menuLine(
            illustration('stock'),
            'จัดการสาขา',
            'คลัง ระบบหลังบ้าน ราคา และนโยบาย',
            'manage',
            M.stock(g).alerts.length ? 'ของใกล้หมด' : '',
          ) +
          menuLine(icon('book'), 'ตั้งค่า', 'การแสดงผลและเซฟ', 'pause'),
      ]
    default:
      return [
        title('เลือกพื้นที่', 'ปัดซ้ายขวาเพื่อเปลี่ยนพื้นที่ · ใช้สองนิ้วซูม'),
        Campus.zoneNames
          .map((name, n) =>
            menuLine(
              n === 1 ? icon('hotel') : illustration('services'),
              name,
              n === 1 ? 'ห้องพักและเคาน์เตอร์' : 'พื้นที่สร้างบริการ',
              'goZone:' + (n - 1),
            ),
          )
          .join('') +
          '<div class="zoomControls">' +
          btn('−', 'camera:-1', '', Campus.zoomPercent() === 100) +
          btn('ซูม <span id="zoomValue">' + Campus.zoomPercent() + '%</span> · คืนค่า', 'camera:0') +
          btn('+', 'camera:1', '', Campus.zoomPercent() === 260) +
          '</div>',
      ]
  }
}
function management() {
  const build =
    '<div class="quickManage">' +
    btn('ผังและก่อสร้าง', 'x:plan') +
    btn('ระบบหลังบ้าน', 'biz:facilities') +
    btn('สาขาและรางวัล', 'x:network') +
    btn('พักกิจการ / ขาย', 'biz:close') +
    '</div>'
  const stock =
    row('คลังและซักรีด', 'stock', 'ผ้า ' + g.linen + ' ชุด · ของใช้ ' + g.kits + ' ชุด') +
    row('จัดซื้อ ซ่อมบำรุง และซักรีด', 'x:ops', 'งบรายวันและระบบอัตโนมัติ') +
    row('อุปกรณ์และปรับปรุง', 'invest', 'คอมพิวเตอร์ · คิวช่าง')
  const policies =
    row('ฤดูกาลและราคาห้อง', 'biz:pricing', 'ทำเล · ราคาข้ามฤดู · เข้าพักช่วงดึก') +
    row('นโยบายบริการ', 'x:rules', 'กะดึก · การจอง · แจ้งเตือน') +
    row('มอบหมายงาน', 'staff', 'ต้อนรับ · ทำความสะอาด · งานเจ้าของ')
  const accounts =
    row('บัญชีและรายงาน', 'ledger', 'เปรียบเทียบผลทุกสาขา') +
    row('ประวัติกิจการและเงินกู้', 'biz:assets') +
    row('จัดการเซฟ', 'slots')
  if (!g.growth)
    return (
      section('โรงแรมและสาขา') +
      build +
      section('งานประจำสาขา') +
      stock +
      policies +
      section('การเงินและข้อมูล') +
      accounts
    )
  const quick =
    '<div class="quickManage">' +
    btn('ตลาดโรงแรม', 'market:buy') +
    btn('สินเชื่อ', 'market:loans') +
    btn('พื้นที่และลิฟต์', 'grounds:home') +
    btn('งานทุกสาขา', 'jobs') +
    '</div>'
  return (
    section(esc(g.company?.companyName ?? 'บริษัท')) +
    quick +
    '<div class="categories">' +
    accordion('build', 'โรงแรมและสาขา', X.branches(g).length + ' สาขา', build) +
    accordion(
      'stock',
      'งานประจำสาขา',
      'ผ้า ' + g.linen + ' · ของใช้ ' + g.kits,
      stock,
      !!M.stock(g).alerts.length,
    ) +
    accordion('rules', 'ราคาและนโยบาย', '', policies) +
    accordion('accounts', 'บัญชี รายงาน และเซฟ', '', accounts) +
    '</div>'
  )
}
function jobsPanel() {
  let out = X.blocker(g) ? ok('รอตัดสินใจ ' + outstanding() + ' เรื่อง', 'decision') : ''
  for (const b of X.branches(g)) {
    out += section(esc(b.name))
    const id = X.branchId(b)
    for (const a of alerts().filter((a) => a.b === b)) {
      out += row(
        a.text,
        'jump:' +
          id +
          ':' +
          (a.text.startsWith('บริการ · ')
            ? 'grounds:home'
            : a.text === Market.loanWarning(g)
              ? 'market:loans'
              : a.text.includes('แขก')
                ? 'service'
                : a.text.includes('คนเก็บ')
                  ? 'staff'
                  : 'stock'),
      )
    }
    for (const a of b.actors)
      if (a.current || a.queue.length || a.held.length)
        out += row(
          esc(T.employeeName(b, a)),
          'jump:' + id + ':queue',
          a.current ? M.label(a.current) : 'พักงานไว้',
          a.current ? M.percent(a.current) + '%' : '',
        )
    for (const n of b.renovations)
      out += row('ช่าง · ห้อง ' + n, 'jump:' + id + ':room:' + n, M.renovation(b, n)?.label)
    out += row('ดูสาขานี้', 'jump:' + id + ':hotel', P.status(b))
  }
  return out
}
const modes = ['สั่งเอง', 'ช่วยเมื่อขาดคน', 'ทำงานอัตโนมัติ']
function ownerPanel() {
  return (
    section('เจ้าของ · ' + modes[M.ownerMode(M.ownerSite(g))]) +
    '<div class="types">' +
    modes.map((m, n) => btn(m, 'owner:' + n, n === M.ownerMode(M.ownerSite(g)) ? 'picked' : '')).join('') +
    '</div>'
  )
}
function toast(msg: string) {
  $('notice').textContent = msg
  $('notice').hidden = false
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => ($('notice').hidden = true), 2900)
}
function set(id: string, s: string) {
  if ($(id).textContent !== s) $(id).textContent = s
}
let lastSky = '',
  lastSpeed = ''
function hide(el: HTMLElement, hidden: boolean) {
  if (el.hidden !== hidden) el.hidden = hidden
}
let last = performance.now()
let interval = 0,
  timer = 0,
  pageAway = false

function syncPlayback() {
  const paused = !loaded || !!dialog || waiting || document.hidden || pageAway || M.isPaused(g)
  const speed = paused ? 'paused' : String(g.speed)
  if (speed !== lastSpeed) {
    document.body.classList.toggle('paused', paused)
    set('fast', g.speed > 1 ? '×' + g.speed : '')
    lastSpeed = speed
  }
  const delay = paused || busy ? 0 : Power.interval()
  if (interval === delay) return
  window.clearInterval(timer)
  interval = delay
  // Reset elapsed time on resume so background time is never played back.
  last = performance.now()
  if (delay) timer = window.setInterval(frame, delay)
}
let officeMarkup = ''
function render() {
  hide($('scene'), !!g.office)
  hide($('officeView'), !g.office)
  if (g.office) {
    const shift = g.company?.workEnd
    const content =
      '<div>' +
      icon('book') +
      '<h2>สำนักงานเจ้าของกิจการ</h2><p>' +
      C.date(g) +
      ' · ' +
      (shift ? 'กำลังรับงาน · เหลือ ' + Math.ceil(shift - g.time) + ' นาที' : 'พร้อมเริ่มกิจการครั้งใหม่') +
      '</p>' +
      (g.growth && Market.loanWarning(g) ? info(esc(Market.loanWarning(g))) : '') +
      ok('งานและเงินทุน', 'biz:assets') +
      (g.growth
        ? btn('ตลาดโรงแรม', 'market:buy', 'full', !!shift) + btn('สินเชื่อบริษัท', 'market:loans', 'full')
        : btn('เปิดโรงแรมใหม่ · ' + baht(E.branch), 'x:new', 'full', !!shift || g.money < E.branch)) +
      '</div>'
    if (officeMarkup !== content) {
      $('officeView').innerHTML = content
      officeMarkup = content
    }
  } else if (g.growth) Campus.render(g)
  else draw(g)
  document.body.classList.toggle('office', !!g.office)
  hide($('branchStrip'), !g.company?.others.length && !B.closed(g))
  const travel = g.company?.journey
  if (!$('branchStrip').hidden)
    set(
      'branchStrip',
      g.name +
        (B.closed(g) ? ' · ' + P.status(g) : '') +
        (travel
          ? ' · เดินทาง ' + Math.ceil(travel.end - g.time) + ' นาที'
          : g.absent
            ? ' · ระยะไกล'
            : ' · เจ้าของอยู่ที่นี่'),
    )
  document.body.classList.toggle('growth', !!g.growth)
  document.body.classList.toggle('opening', !loaded)
  if (!g.growth) workerHits()
  const held = !!g.decisionHold,
    decisions = outstanding()
  hide($('growthBar'), !g.growth || (!!g.office && !held))
  hide($('hold'), !held)
  if (held) set('hold', decisions ? 'หยุดเวลา · รอตอบ ' + decisions + ' เรื่อง  ›' : '▶ เล่นต่อ')
  const need = g.growth && !held && !g.office ? alerts() : []
  hide($('attention'), !need.length)
  if (need.length) set('attention', need[0].text + (need.length > 1 ? ' +' + (need.length - 1) : '') + '  ›')
  hide($('bookingTap'), !g.computer)
  const requests = M.bookingRequests(g).length
  set('bookRequests', requests ? String(requests) : '')
  const low = M.stock(g).alerts.length
  hide($('legacySwitch'), !loaded || !!g.growth || temporary || !!g.office)
  set('supplyDot', low ? String(low) : '')
  const hint = !(waiting && !dialog && g.time === 0 && g.guests.length > 0)
  if ($('hint').hidden !== hint) $('hint').hidden = hint
  if (g.growth) hide($('hint'), true)
  const a = g.actors.find((a) => a.current || a.held.length || a.queue.length) ?? g.actors[0]
  const j = a.current
  const site = g.crew?.to || g.renovations[0]
  const crewJob = !j && site ? M.renovation(g, site) : null
  const idle = !crewJob && !j && !a.held.length && !a.queue.length
  hide($('task'), idle || (!!g.growth && (held || need.length > 0)))
  const portraitNode = $('task').querySelector<HTMLElement>('.portrait')!
  const role = crewJob ? 3 : a.role
  if (portraitNode.dataset.role !== String(role)) {
    portraitNode.dataset.role = String(role)
    portraitNode.innerHTML =
      role === 0 ? portrait : '<svg viewBox="-23 -77 46 46">' + person(role === 3 ? 2 : role, role) + '</svg>'
  }
  const ownerIdle = !g.absent && M.restingAtDesk(g.actors[0])
  if ($('ownerRest').hidden === ownerIdle) $('ownerRest').hidden = !ownerIdle
  const { full } = M.availability(g)
  if ($('full').hidden === full) $('full').hidden = !full
  const seats = M.loungeGuests(g)
  set('seatCount', seats.length ? 'รอ ' + seats.length : '')
  $('lounge').classList.toggle(
    'ready',
    seats.some((v) => v.lounge?.readyAt !== undefined && !M.guestJob(g, v)),
  )
  const night = M.isNight(g)
  const sky = night ? 'night' : g.time % 1440 >= clock.sunsetMinute ? 'sunset' : 'morning'
  if (sky !== lastSky) {
    document.body.dataset.sky = sky
    $('dayIcon').innerHTML = icon(night ? 'moon' : 'sun')
    lastSky = sky
  }
  syncPlayback()
  if (interval && !g.office) Power.pose(performance.now())
  set('day', C.date(g))
  set('clock', M.clock(g))
  set('money', baht(g.money))
  $('money').classList.toggle('large', Math.abs(g.money) >= 100000)
  const energy = Math.round(a.energy)
  set(
    'job',
    crewJob
      ? (crewJob.offDuty
          ? 'ช่างพัก · ' + M.contractorStart + ' ห้อง '
          : crewJob.working
            ? 'ปรับปรุงห้อง '
            : crewJob.active
              ? 'ช่างไปห้อง '
              : 'คิวช่างห้อง ') + site
      : j
        ? M.isWalking(a)
          ? 'ไป' + (j.kind === 'serve' ? 'เคาน์เตอร์' : j.room ? 'ห้อง ' + j.room : 'พักผ่อน')
          : M.cleaners(g, j).length > 1
            ? 'ช่วยกันเก็บห้อง ' + j.room
            : g.growth && j.kind === 'serve'
              ? 'กำลังรับแขก'
              : M.label(j)
        : M.isWalking(a)
          ? 'กลับล็อบบี้'
          : 'พร้อมทำงาน',
  )
  const fraction = (crewJob ? crewJob.percent : j ? M.percent(j) : energy) + '%'
  set('pct', crewJob && !crewJob.active ? 'รอคิว' : j || crewJob ? fraction : 'พลัง ' + fraction)
  if ($('fill').style.width !== fraction) $('fill').style.width = fraction
  const count = M.allJobs(g).length + g.renovations.length - (j || crewJob?.active ? 1 : 0)
  set('count', g.growth ? 'ดูคิว' + (count > 0 ? ' ' + count : '') + ' ›' : 'คิว ' + Math.max(0, count))
  if (g.noteId !== lastNote) {
    lastNote = g.noteId
    if (g.note && !dialog) toast(g.note)
  }
}
function mark() {
  revision++
  dirty = true
}
function remember() {
  try {
    localStorage.setItem('hotel-slot', String(key))
  } catch {}
}
async function save(force = false) {
  X.sync(g)
  if (!loaded || temporary || !dirty || (!force && err)) return !err
  const rev = revision
  lastSave = performance.now()
  try {
    await vault.write(key, g)
    if (revision === rev) dirty = false
    err = ''
    saved = 'บันทึกแล้ว · ' + M.clock(g)
    if (!dirty && dialog === 'pause' && $('saveStatus')) set('saveStatus', saved)
    return true
  } catch (e) {
    err = e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ'
    if (dialog !== 'error') open('error')
    return false
  }
}
function open(name: string, remember = false) {
  if (remember && dialog) stack.push(dialog)
  else if (!remember) stack = []
  if (g.growth && name === 'hotel') name = 'dashboard:hotel'
  if (g.growth && name === 'x:plan') name = 'space:plan'
  if (g.growth && name === 'x:new') name = 'market:buy'
  if (g.growth && (name === 'issue' || name === 'urgent')) trackDecision()
  dialog = name
  if (dialog) {
    $('notice').hidden = true
  }
  show()
}
function show() {
  render()
  document.body.classList.toggle('sheet', !!dialog)
  $('game').inert = !!dialog
  $('veil').hidden = !dialog
  if (!dialog) return
  const [page, x, y] = dialog.split(':')
  const n = +x,
    m = +y
  $('sheet').classList.toggle(
    'simpleSheet',
    page === 'dashboard' || page === 'zones' || dialog.startsWith('grounds:plot:'),
  )
  $('sheet').classList.toggle('fullDesigner', dialog.startsWith('x:editor'))
  const [title, body] =
    page === 'dashboard' || page === 'zones'
      ? dashboard(x)
      : page === 'market'
        ? Market.panel(g, dialog)
        : page === 'space'
          ? Rooms.panel(g, dialog)
          : page === 'grounds'
            ? Grounds.panel(g, dialog)
            : page === 'biz'
              ? P.panel(g, dialog)
              : page === 'x'
                ? D.panel(g, dialog)
                : page === 'team'
                  ? T.teamScreen(g, dialog)
                  : menu(page, n, m)
  const lock =
    dialog === 'biz:migration' ||
    ['report', 'urgent', 'issue', 'error'].includes(page) ||
    !loaded ||
    (!temporary && !vault.slots[key])
  $('top').innerHTML =
    (stack.length ? btn('‹', 'back', 'round') : '') +
    `<h2 id="title">${title}</h2>` +
    (['market:start', 'market:edit', 'slots', 'pause'].includes(dialog)
      ? '<span class="release">v' + version + '</span>'
      : '') +
    (g.growth && (page === 'urgent' || page === 'issue')
      ? '<button class="foldBtn" data-act="fold" aria-label="พับไว้" title="พับไว้"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-linecap="round" stroke-width="3"/></svg></button>'
      : !lock
        ? btn('×', 'close', 'round')
        : '')
  $('content').innerHTML =
    (g.growth && dialog === 'team'
      ? row('ทีมบริการและพื้นที่', 'grounds:home', 'จัดกะ · จ้างพนักงานประจำบริการ')
      : '') +
    body +
    (dialog === 'market:start' && !loaded && originalSlot >= 0
      ? row('เล่นเซฟเดิมต่อ', 'resumeOld', 'ช่อง ' + (originalSlot + 1) + ' · ใช้ผังเดิม')
      : '')
  $('content').scrollTop = 0
}
function close() {
  if (err) {
    open('error')
    return
  }
  if (loaded && !g.calendar) return open('biz:migration')
  const blocked = blockingPanel()
  if (blocked && !g.folded) {
    if (g.growth && dialog === blocked) {
      g.folded = true
      mark()
      void save()
      open('')
      return
    }
    open(blocked)
    return
  }
  if (!loaded) {
    open('slots')
    return
  }
  waiting = false
  g.paused = false
  open('')
}
function back() {
  if (stack.length) {
    dialog = stack.pop()!
    show()
  } else close()
}
function changed(message = '', where = '') {
  if (message) {
    toast(message)
    return
  }
  mark()
  void save()
  if (where) open(where)
  else close()
}
function lightControls(r: Room) {
  const { lit, pose } = M.roomScene(g, r)
  const names = ['อัตโนมัติ', 'เปิดไฟ', 'ปิดไฟ']
  const choices = M.roomLights
    .map(
      (mode, i) =>
        `<button type="button" data-act="light:${r.no}:${i}" aria-pressed="${mode === r.light}" class="${mode === r.light ? 'selected' : ''}">${names[i]}</button>`,
    )
    .join('')
  return `<div class="lights" role="group" aria-label="ไฟห้อง ${r.no}">
    <div class="light-title"><span>ไฟห้องพัก</span><span aria-live="polite" class="lamp ${lit ? 'lit' : ''}">${lit ? 'เปิดอยู่' : 'ปิดอยู่'}</span></div>
    ${inline(choices)}
    ${pose === 'sleep' ? '<small>ปิดไฟขณะหลับ · ใช้ค่าที่เลือกเมื่อตื่น</small>' : ''}
    </div>`
}
function roomMenu(r: Room) {
  if (r.build) return D.panel(g, 'x:building:' + r.no)[1]
  if (r.layout?.type === 6)
    return g.growth
      ? Rooms.panel(g, 'space:place:' + X.floorNo(r.no) + ':1')[1]
      : D.panel(g, 'x:choose:' + r.no)[1]
  if (!X.rentable(r)) return D.panel(g, 'x:property:' + r.no)[1]
  const n = r.no,
    job = M.roomTask(g, n)
  const { pose, resting, routines } = M.roomScene(g, r)
  const estimated = M.estimate(r, g)
  const premium = estimated - M.estimate(r)
  const journey = M.trip(g, r)
  const waitingGuest = M.waitingForRoom(g, n)
  const activity =
    M.guestLocation(g, r) ||
    (pose === 'sleep'
      ? resting
        ? 'เจ้าของกำลังนอน'
        : 'แขกกำลังนอน'
      : routines.length
        ? routines.map((p) => M.activityNames[p.activity]).join(' · ')
        : M.status(g, r))
  let text =
    (g.growth
      ? row('ตกแต่งห้อง', 'space:decorate:' + n, 'เลือกจากรูป · จัดวางให้อัตโนมัติ', r.layout?.span + ' ช่อง')
      : '') +
    stat('สถานะ', activity) +
    lightControls(r) +
    stat('รองรับผู้เข้าพัก', X.capacity(r) + ' คน') +
    stat('ราคาประเมิน', baht(estimated) + ' / คืน') +
    (premium > 0 ? stat('รวมโบนัสสิ่งอำนวยความสะดวก', '+' + baht(premium)) : '')
  if (g.site?.repair?.room === n)
    text += stat('กำลังซ่อม', Math.floor((g.site.repair.done * 100) / serviceRules.repairMinutes) + '%')
  if (r.stay)
    text += info(
      `${(r.stay.names ?? [0]).map((_, i) => guestName(r.stay!, i)).join(' · ')} · ${M.partyLabel(r.stay)} · ออกวันที่ ${C.date(g, r.stay.due + r.stay.nights)} เวลา ${M.timeText(r.stay.checkout ?? clock.checkoutMinute)}`,
    )
  if (journey?.stage === 'checkin') text += info('แขกรับกุญแจแล้ว · ถึงห้องประมาณ ' + journey.label + ' น.')
  else if (journey?.away) {
    const children = journey.members.filter((i) => i >= 2).length
    const adults = journey.members.length - children
    const group = 'ผู้ใหญ่ ' + adults + ' คน' + (children ? ' กับเด็ก ' + children + ' คน' : '')
    text += info(`${group}ไป${journey.destination}<br>กลับถึงห้องประมาณ ${journey.label} น. · กันห้องไว้แล้ว`)
  }
  if (routines.length && journey?.away)
    text += info('คนที่อยู่ในห้อง · ' + routines.map((p) => M.activityNames[p.activity]).join(' · '))
  if (waitingGuest)
    text += row(
      'ห้องรับรอง · ' + guestName(waitingGuest),
      waitingGuest.lounge?.readyAt !== undefined && !M.guestJob(g, waitingGuest)
        ? 'guest:' + waitingGuest.id
        : 'lounge',
      r.dirt.some(Boolean) ? 'รอทำความสะอาด' : 'รอเช็กอิน',
      baht(waitingGuest.rate),
    )
  for (const v of g.reservations.filter((v) => v.room === n))
    text += info(
      `จองโดย ${guestName(v)} · วันที่ ${C.date(g, v.due)} เวลา ${M.timeText(M.arrivalMinute(v))} น. · ${v.nights} คืน`,
    )
  if (job) {
    const workers = M.cleaners(g, job)
    const team = workers.length > 1
    text += row(
      M.label(job),
      'queue',
      team
        ? workers.map((a) => M.roles[a.role]).join('และ') +
            ' · ' +
            (workers.some((a) => a.path.length) ? 'กำลังไปที่ห้อง' : 'ช่วยกันทำความสะอาด')
        : 'แตะดูคิวงาน',
      M.percent(job) + '%',
    )
    for (const role of [0, 1]) {
      if (M.canJoin(g, job, role))
        text += ok('ให้' + M.roles[role] + 'ช่วยเก็บห้อง', `doClean:${n}:-1:${role === 0 ? 1 : 2}`)
    }
  } else if (r.dirt.some(Boolean) && !M.blocksCleaning(g, n)) {
    text += supplyWarning()
    text += ok(
      'ทำความสะอาดทั้งหมด · ' + Math.ceil(r.dirt.reduce((a, b) => a + b, 0)) + ' นาที',
      'clean:' + n + ':-1',
    )
    text +=
      section('หรือเลือกทำทีละอย่าง') +
      M.chores
        .map((s, i) =>
          r.dirt[i] > 0
            ? row(s, `clean:${n}:${i}`, '', Math.ceil(r.dirt[i]) + ' นาที')
            : stat(s, 'เรียบร้อย'),
        )
        .join('')
  } else if (M.status(g, r) === 'ว่าง') {
    text +=
      row('เสนอห้องให้แขก', 'service', 'เลือกแขกที่เคาน์เตอร์') +
      row(
        'เจ้าของพักในห้องนี้',
        'rest:' + n,
        M.durationText(rules.owner.restMinutes) + ' · ฟื้นพลังสูงสุด 100%',
      )
  }
  text +=
    section('ราคาห้องพัก') +
    inline(
      `<input id="price" type="number" inputmode="numeric" min="${E.minRate}" max="${E.maxRate}" value="${r.rate}" aria-label="ราคาต่อคืน">` +
        btn('ตั้งราคา / คืน', 'rate:' + n, 'primary'),
    )
  const pending = M.renovation(g, n)
  text += r.upgraded
    ? info('ปรับปรุงแล้ว · ' + (M.upgrades[M.numbers.indexOf(n)] ?? 'เครื่องนอน'))
    : pending
      ? renovationRow(n)
      : row('ปรับปรุงห้อง', 'upgrade:' + n, 'จองคิวทีมช่างภายนอก', baht(M.costs[1]))
  return text + D.roomTools(g, r)
}
function idleLabel(a: M.Actor) {
  if (M.behindBuilding(a)) return 'พักหลังตึก'
  if (M.restingAtDesk(a))
    return a.energy < 100 ? 'พักหลังเคาน์เตอร์ · กำลังฟื้นพลัง' : 'พักหลังเคาน์เตอร์ · พลังเต็มแล้ว'
  if (M.isWalking(a)) return a.path.at(-1)?.[0] === M.staffExit[0] ? 'กำลังไปหลังตึก' : 'กำลังกลับล็อบบี้'
  return 'ยังไม่มีงาน'
}
function renovationRow(n: number) {
  const task = M.renovation(g, n)!
  return row(
    (M.getRoom(g, n).build ? 'ก่อสร้าง ' : 'ปรับปรุงห้อง ') + n,
    (M.getRoom(g, n).build ? 'room:' : 'upgrade:') + n,
    task.label,
    task.working || (task.active && task.offDuty)
      ? task.percent + '%'
      : task.active
        ? 'กำลังเดินทาง'
        : 'คิว ' + (task.index + 1),
  )
}
function queueMenu() {
  const owner = g.actors[0]
  return (
    stat('พลังงานเจ้าของ', Math.floor(owner.energy) + '%') +
    (g.absent
      ? row('บริหารระยะไกล', 'x:network', 'เดินทางมาสาขานี้')
      : inline(btn('พักหลังเคาน์เตอร์', 'rest:0') + btn('พักในห้อง', 'sleep'))) +
    (g.renovations.length ? section('ทีมช่างภายนอก') + g.renovations.map(renovationRow).join('') : '') +
    g.actors
      .map((a) => {
        const current = a.current
        return (
          section(a.role ? T.employeeName(g, a) + ' · ' + M.roles[a.role] : M.roles[0]) +
          (current
            ? stat((a.path.length ? 'กำลังเดิน · ' : '') + M.label(current), M.percent(current) + '%')
            : empty(idleLabel(a))) +
          a.held
            .slice()
            .reverse()
            .map((j) => stat('พักไว้ · ' + M.label(j), M.percent(j) + '%'))
            .join('') +
          a.queue
            .map(
              (j, i) =>
                `<div class="jobRow"><span>${i + 1}. ${M.label(j)}</span>${btn('↑', `move:${M.workerId(a)}:${j.id}:-1`, 'mini', i === 0) + btn('↓', `move:${M.workerId(a)}:${j.id}:1`, 'mini', i === a.queue.length - 1) + btn('×', `move:${M.workerId(a)}:${j.id}:0`, 'mini')}</div>`,
            )
            .join('')
        )
      })
      .join('') +
    info(
      'เมื่อว่าง เจ้าของจะพักหลังเคาน์เตอร์ ถ้าพลังเต็มและห้องเต็มจะไปพักหลังตึก สั่งงานได้เสมอ หรือเลือกพัก ' +
        M.durationText(rules.owner.restMinutes) +
        'เพื่อฟื้นพลังเร็วขึ้น',
    )
  )
}
function loungeRow() {
  const visitors = M.loungeGuests(g)
  const ready = visitors.filter((v) => v.lounge?.readyAt !== undefined && !M.guestJob(g, v)).length
  return row(
    'ห้องรับรอง',
    'lounge',
    ready ? 'พร้อมเช็กอิน ' + ready + ' กลุ่ม' : 'สำหรับแขกที่รอทำความสะอาด',
    visitors.length + ' กลุ่ม',
  )
}
function lounge() {
  const visitors = M.loungeGuests(g)
  return (
    loungeView(visitors) +
    supplyWarning() +
    (visitors
      .map((v) => {
        const n = v.room
        const job = M.guestJob(g, v)
        const ready = v.lounge!.readyAt !== undefined
        const cleaning = M.roomTask(g, n)
        const detail = job
          ? 'กำลังเช็กอิน'
          : ready
            ? 'ห้องพร้อมแล้ว'
            : cleaning
              ? 'ทำความสะอาด ' + M.percent(cleaning) + '%'
              : 'รอทำความสะอาด'
        return row(
          portraitOf(v) + guestName(v) + ' · ห้อง ' + n,
          job ? 'queue' : ready ? 'guest:' + v.id : 'room:' + n,
          M.partyLabel(v) + ' · ' + detail + (job ? '' : '<br>รอได้อีก ' + M.waitLeft(g, v) + ' นาที'),
          job ? 'ดูคิว' : ready ? 'รับแขก' : 'ดูห้อง',
        )
      })
      .join('') || empty('ยังไม่มีแขกรอ')) +
    info(
      'แขกที่รอทำความสะอาดจะนั่งที่นี่ ระบบกันห้องและราคาไว้ให้ ถ้าห้องเต็ม แขกที่ไม่ได้จองจะเดินกลับออกไป',
    ) +
    row('ดูแขกที่เคาน์เตอร์', 'service')
  )
}
function requestRow(v: Guest) {
  const pending = v.online && !v.booked
  const job = M.guestJob(g, v)
  const detail = pending
    ? `วันที่ ${C.date(g, v.due)} · ${M.timeText(M.arrivalMinute(v))} น.${v.originalDue ? ' · เลื่อนวัน' : ''}`
    : job
      ? 'กำลังเช็กอิน'
      : (v.booked ? 'จองห้อง ' + v.room : M.types[v.kind]) + ' · รอได้อีก ' + M.waitLeft(g, v) + ' นาที'
  return row(
    portraitOf(v) + guestName(v) + ' · ' + M.partyLabel(v) + ' · ' + v.nights + ' คืน',
    'guest:' + v.id,
    detail,
    job ? '' : baht(v.budget),
    !!job,
  )
}
function bookingRow() {
  if (!g.computer) return ''
  const pending = M.bookingRequests(g).length
  const next = g.reservations
    .slice()
    .sort((a, b) => a.due - b.due || M.arrivalMinute(a) - M.arrivalMinute(b))[0]
  return row(
    'Booking · ปฏิทินจอง',
    'booking',
    next
      ? `มาถัดไป วันที่ ${C.date(g, next.due)} เวลา ${M.timeText(M.arrivalMinute(next))} น.`
      : 'ตารางเข้าพักและคำขอออนไลน์',
    pending ? pending + ' คำขอ' : 'ดูตาราง',
  )
}
function calendar(selected: number) {
  const today = C.civilDay(g)
  const next = g.reservations.reduce((d, v) => Math.min(d, v.due), Infinity)
  const date = selected || (!M.bookingDay(g, today).length && Number.isFinite(next) ? next : today)
  const start = 1 + Math.floor((date - 1) / 7) * 7
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = start + i,
      count = M.bookingDay(g, d).length
    return `<button class="bookDay" data-act="bookDay:${d}" aria-pressed="${d === date}" aria-label="วันที่ ${C.date(g, d)} มา ${count} กลุ่ม"><b>${C.date(g, d, true)}</b><small>${count || '–'}</small></button>`
  }).join('')
  const arrivals = M.bookingDay(g, date)
  const schedule = arrivals
    .map((v) => {
      const a = v.waiting
      const when =
        v.bookedAt === undefined
          ? 'ยืนยันแล้ว'
          : `จองวันที่ ${C.date(g, C.civilDay(g, v.bookedAt))} · ${M.timeText(v.bookedAt)} น.`
      const state = a
        ? M.guestJob(g, a)
          ? 'กำลังเช็กอิน'
          : a.lounge
            ? 'ห้องรับรอง'
            : 'ถึงแล้ว'
        : v.actual !== undefined
          ? 'เช็กอิน ' + M.timeText(v.actual)
          : 'ห้อง ' + v.room
      return row(
        `${M.timeText(v.eta)} · ${guestName(v)} · ${v.people ?? 1} คน`,
        a ? (a.lounge ? 'lounge' : 'guest:' + a.id) : 'room:' + v.room,
        `ห้อง ${v.room} · ${v.nights} คืน<br>${when}`,
        state,
        a && !!M.guestJob(g, a),
      )
    })
    .join('')
  const requests = M.bookingRequests(g)
  const changes = g.bookingUpdates
    .slice(0, 4)
    .map((u) =>
      info(
        `${guestName(u)} · ${u.next ? 'เลื่อนจาก ' + C.date(g, u.due) + ' เป็น ' + C.date(g, u.next) : 'ปฏิเสธวันที่ ' + C.date(g, u.due) + ' เพราะห้องเต็ม'}`,
      ),
    )
    .join('')
  return (
    `<div class="bookingWeek"><div class="bookingNav">${btn('‹', 'bookDay:' + Math.max(1, start - 7), 'mini', start === 1)}${btn('วันนี้ · ' + C.date(g, today), 'bookDay:' + today, 'today')}${btn('›', 'bookDay:' + (start + 7), 'mini')}</div>
  <div class="bookingDays">${days}</div><p>ตัวเลขแถวล่างคือจำนวนกลุ่มที่จะมาถึง</p></div>` +
    section('นัดเช็กอิน ' + C.date(g, date) + ' · ' + arrivals.length + ' กลุ่ม') +
    (schedule || empty('ไม่มีแขกจองเข้าวันนี้')) +
    section('รออนุมัติ · ' + requests.length) +
    (requests.map(requestRow).join('') || empty('ไม่มีคำขอค้าง')) +
    (changes ? section('การเปลี่ยนแปลงล่าสุด') + changes : '')
  )
}
function supplyWarning() {
  const warnings = M.stock(g).alerts
  return warnings.length
    ? `<div class="supplyNotice">${row('คลังใกล้หมด', 'stock', warnings.join(' · '), 'เติมของ')}</div>`
    : ''
}
function service() {
  const guests = g.guests.filter((v) => !v.lounge && (!v.online || v.booked))
  return (
    supplyWarning() +
    bookingRow() +
    (M.loungeGuests(g).length ? loungeRow() : '') +
    section('แขกที่เคาน์เตอร์') +
    (guests.map(requestRow).join('') || empty('เคาน์เตอร์ว่าง')) +
    (!M.loungeGuests(g).length ? loungeRow() : '') +
    row('สมุดแขก', 'history', 'ดูประวัติการเข้าพัก')
  )
}
function roomOffer(r: Room, v: Guest, online: boolean) {
  const q = C.offer(g, r, v)
  const extra = v.booked ? 0 : q.rate - v.budget
  return row(
    (extra > 0 ? 'เสนอห้อง ' : 'ห้อง ') + r.no,
    (online ? 'book:' : 'offer:') + v.id + ':' + r.no,
    (q.nightly ?? [v.rate]).map(baht).join(' + ') +
      ' · รวม ' +
      v.nights +
      ' คืน' +
      (extra > 0 ? ' · เกินงบเฉลี่ย ' + baht(extra) + '/คืน' : ''),
    baht(q.total),
  )
}
function guestMenu(v: Guest) {
  const rooms = M.allowed(g, v)
  const online = v.online && !v.booked
  const alternate = online && !rooms.length ? M.alternativeDate(g, v) : null
  return (
    info(
      `${portraitOf(v)}${M.types[v.kind]} · ${M.partyLabel(v)} · ${v.nights} คืน${v.people >= 3 && v.relation !== 'friends' ? '<br>ผู้ใหญ่ 2 คน · เด็ก ' + (v.people - 2) + ' คน' : ''}<br>งบ ${baht(v.budget)} / คืน · ${online ? 'วันที่ ' + C.date(g, v.due) + ' · ' + M.timeText(M.arrivalMinute(v)) + ' น.' : 'รอได้อีก ' + M.waitLeft(g, v) + ' นาที'}`,
    ) +
    (v.names && v.names.length > 1 ? info(v.names.map((_, i) => guestName(v, i)).join(' · ')) : '') +
    (C.late(g, v)
      ? info(
          'ราคาเข้าพักช่วงดึก · ออก ' +
            C.date(g, v.due + v.nights) +
            ' เวลา ' +
            M.timeText(v.checkout ?? (g.calendar!.checkoutHour * 60 - M.dayOffset + 1440) % 1440) +
            ' น.',
        )
      : '') +
    section(online ? 'เสนอห้องเพื่อยืนยันการจอง' : 'เลือกห้องที่จะเสนอ') +
    (!v.booked && rooms.some((r) => C.offer(g, r, v).rate > v.budget)
      ? info('เสนอเกินงบได้ ถ้าแขกยอมเพิ่มงบจะตกลงตามราคาที่เสนอ หากขอลดราคาคุณเลือกได้อีกครั้ง')
      : '') +
    (rooms.map((r) => roomOffer(r, v, online)).join('') ||
      empty(v.booked ? 'รอห้อง ' + v.room + ' พร้อมเข้าพัก' : 'ไม่มีห้องว่างตรงตามวันที่ขอ')) +
    (alternate ? ok('แขกสะดวกเลื่อนไปวันที่ ' + C.date(g, alternate), 'reschedule:' + v.id) : '') +
    (!v.booked ? btn('ปฏิเสธอย่างสุภาพ', 'decline:' + v.id, 'plain') : '')
  )
}
function invest() {
  return (
    stat('เงินคงเหลือ', baht(g.money)) +
    row(
      'คอมพิวเตอร์',
      'confirm:0',
      'ปลดล็อกการจองออนไลน์',
      g.computer ? 'มีแล้ว' : baht(M.costs[0]),
      g.computer,
    ) +
    row('ปรับปรุงห้อง', 'upgrades', 'ทีมช่างภายนอก · ทำทีละห้อง', baht(M.costs[1])) +
    row('รับสมัครพนักงาน', 'team:hire', 'เลือกตำแหน่งและกะ · ดูเรซูเม่')
  )
}
function ledger() {
  const week = B.firstWeek(g)
  return (
    row('รายงานย้อนหลัง', 'biz:reports:0:0', 'วัน · สัปดาห์ · เดือน · ปี · เปรียบเทียบสาขา') +
    stat('เงินกองกลางต้นวัน', baht(g.daily.opening)) +
    stat('รายรับวันนี้ · ' + esc(g.name), baht(g.daily.earn)) +
    stat('รายจ่ายวันนี้ · ' + esc(g.name), baht(g.daily.spend)) +
    stat('เงินกองกลางคงเหลือ', baht(g.money)) +
    (week ? row('ผล ' + week.day + ' วันแรก', 'week') : '') +
    section('รายการล่าสุด') +
    (g.log
      .map((e) => stat(C.date(g, e.day) + ' · ' + esc(e.title), (e.amount > 0 ? '+' : '') + baht(e.amount)))
      .join('') || empty('ยังไม่มีรายการ'))
  )
}
function reportData(r: NonNullable<Game['report']>) {
  return (
    `<div class="hero">${icon('book')}<span>ผลดำเนินงานสุทธิ${r.week ? ' ' + r.day + ' วัน' : 'วันนี้'}</span><b>${r.earn >= r.spend ? '+' : ''}${baht(r.earn - r.spend)}</b></div>` +
    stat('เงินต้นงวด', baht(r.opening)) +
    stat('รายรับ', baht(r.earn)) +
    stat('รายจ่าย', baht(r.spend)) +
    stat('เงินกองกลางคงเหลือ', baht(r.last)) +
    stat('แขกเข้าพัก', r.guests + ' กลุ่ม') +
    stat('เจ้าของทำงาน', Math.round(r.work / 6) / 10 + ' ชั่วโมง')
  )
}
function inputName(s: string) {
  return `<input id="name" value="${esc(s)}" placeholder="ชื่อโรงแรม" maxlength="28" aria-label="ชื่อโรงแรม">`
}
function slotMenu() {
  return (
    (vault.slots.some((s) => s.current || s.backup || s.previous)
      ? row('ล้างเซฟในเครื่องทั้งหมด', 'resetAll', '3 ช่องและสำเนา · ต้องยืนยันก่อนล้าง')
      : '') +
    vault.slots
      .map((s, i) => {
        const data = safe(s.current)
        return row(
          i +
            1 +
            ' · ' +
            (data ? esc(data.company?.companyName ?? data.name) : s.current ? 'ข้อมูลเสียหาย' : 'ช่องว่าง'),
          'slot:' + i,
          data
            ? C.date(data) + ' · ' + M.clock(data) + ' · ' + baht(data.money)
            : s.current
              ? 'ลองกู้คืน'
              : 'เริ่มกิจการหรือนำเข้าไฟล์',
          i === key && loaded && !temporary ? 'กำลังเล่น' : '',
        )
      })
      .join('') +
    info(
      vault.slots.every((s) => s.current)
        ? 'ครบ ' + vault.slots.length + ' ช่องแล้ว เลือกช่องเพื่อส่งออกไฟล์ก่อนลบ หรือกลับไปเล่นต่อ'
        : 'ข้อมูลอยู่ในเบราว์เซอร์นี้ เก็บไฟล์สำรองก่อนล้างข้อมูลหรือย้ายเครื่อง',
    )
  )
}
function slotDetail(n: number) {
  const s = vault.slots[n],
    data = safe(s.current)
  return (
    (data
      ? stat(esc(data.name), C.date(data)) +
        ok('เล่นต่อ', 'load:' + n) +
        inline(btn('เปลี่ยนชื่อ', 'rename:' + n) + btn('ส่งออกไฟล์', 'export:' + n))
      : !s.current
        ? ok('ตั้งบริษัทใหม่', 'found:' + n)
        : info('เซฟนี้เปิดไม่ได้ ลองกู้สำเนาหรือนำเข้าไฟล์')) +
    btn('นำเข้าไฟล์เซฟ', 'import:' + n, 'full') +
    (safe(s.previous) ? btn('กู้คืนจากรุ่นก่อนหน้า', 'restore:' + n + ':0', 'full') : '') +
    (safe(s.backup) ? btn('กู้คืนก่อนนำเข้า', 'restore:' + n + ':1', 'full') : '') +
    (s.current ? btn('ลบเซฟช่องนี้', 'delete:' + n, 'danger') : '')
  )
}

function dealPanel(
  no: number,
  rate: number,
  amount: number,
  nights: number,
  yes: string,
  noAction: string,
  online = false,
) {
  return (
    '<div class="dealPrices"><b>ห้อง ' +
    no +
    '</b><div>' +
    (online ? 'ราคาที่เสนอ' : 'ราคาวันนี้') +
    '<strong>' +
    baht(rate) +
    '</strong></div><div>ขอลดเป็น<strong>' +
    baht(amount) +
    '</strong></div></div>' +
    '<div class="dealTotal">ราคาต่อคืน' +
    (nights > 1 ? ' · รวม ' + nights + ' คืน ' + baht(amount * nights) : '') +
    '</div>' +
    '<div class="decisionActions">' +
    ok('ตกลง', yes) +
    btn('ปฏิเสธ', noAction) +
    '</div>'
  )
}
function menu(page: string, n: number, m: number): [string, string] {
  const v = g.guests.find((v) => v.id === n)!
  const r = M.getRoom(g, n)
  const ask = (command: string, helper = false) =>
    info('งานเดิมจะเก็บความคืบหน้าไว้จนกว่าจะกลับมาทำต่อ') +
    ok(g.actors[0].current ? 'แทรกงานด่วน' : 'ทำทันที', command + ':1') +
    (g.actors[0].current ? btn('เพิ่มท้ายคิว', command + ':0', 'full') : '') +
    (helper ? btn('ให้แม่บ้านทำ', command + ':2', 'full') : '') +
    (helper && rules.limits.maxCleanersPerRoom > 1 && !g.actors[0].current && !M.staff(g, 1)?.current
      ? btn('เจ้าของและแม่บ้านช่วยกันทำ', command + ':3', 'full')
      : '')
  switch (page) {
    case 'urgent': {
      const b = X.blocker(g)!,
        p = b.pending![0]
      const count = X.branches(g).reduce((sum, b) => sum + (b.pending?.length ?? 0) + (b.issue ? 1 : 0), 0)
      if (p.key.startsWith('discount:')) {
        const visitor = b.guests.find((v) => p.key === 'discount:' + v.id)
        const room = visitor && X.discountRoom(b, visitor)
        if (visitor && room)
          return [
            esc(p.title),
            stat(esc(b.name), 'รอ ' + count + ' เรื่อง') +
              dealPanel(
                room.no,
                C.offer(b, room, visitor).rate,
                visitor.budget,
                visitor.nights,
                'remote:1',
                'remote:0',
                true,
              ) +
              (b !== g ? btn('ไปดูสาขานี้', 'inspect:' + X.branchId(b), 'plain') : ''),
          ]
      }
      return [
        esc(p.title),
        stat(esc(b.name), 'รอ ' + count + ' เรื่อง') +
          info(esc(p.detail)) +
          stat('เงินกองกลาง', baht(g.money)) +
          ok(esc(p.yes), 'remote:1') +
          btn(esc(p.no), 'remote:0', 'full') +
          (b !== g ? btn('ไปดูสาขานี้', 'inspect:' + X.branchId(b), 'plain') : ''),
      ]
    }
    case 'jobs':
      return ['งานทุกสาขา', jobsPanel()]
    case 'newEdition': {
      const available = vault.slots.findIndex((slot) => !slot.current)
      const existing = vault.slots.findIndex((slot) => safe(slot.current)?.growth)
      return [
        'Hotel Tycoon · รุ่นบริษัท',
        info('ตอนนี้กำลังเล่นเซฟเดิม เลือกบริษัทเพื่อใช้ผัง 5 ช่อง ปุ่มลัด ลิฟต์ และพื้นที่บริการ') +
          (existing >= 0 ? ok('เล่นบริษัทในช่อง ' + (existing + 1), 'load:' + existing) : '') +
          (available >= 0
            ? ok('ตั้งบริษัทในช่อง ' + (available + 1), 'found:' + available) +
              info('โรงแรมเดิมยังอยู่ในช่อง ' + (key + 1))
            : info('เซฟเต็มแล้ว ส่งออกไฟล์ก่อนลบช่องเพื่อเริ่มใหม่')) +
          row('จัดการเซฟ', 'slots', 'ส่งออกไฟล์ · นำเข้า · ล้างทุกช่อง') +
          btn('เล่นเซฟเดิมต่อ', 'close', 'full'),
      ]
    }
    case 'resetAll':
      return [
        'ล้างเซฟทุกช่องในเครื่อง',
        info(
          'ลบกิจการทั้ง 3 ช่อง สำเนาย้อนหลัง และสำเนาก่อนนำเข้าในเบราว์เซอร์นี้ถาวร ไฟล์ที่ส่งออกและโหมดประหยัดแบตจะยังอยู่',
        ) +
          btn('ยืนยันล้างทั้งหมดและเริ่มใหม่', 'wipe', 'danger full') +
          btn('กลับ', 'back', 'full'),
      ]
    case 'rooms':
      return ['ห้องพัก', roomList()]
    case 'hotel':
      return [
        'โรงแรม',
        info(esc(g.name) + ' · ' + badge('ช่อง ' + (key + 1))) +
          (B.closed(g) ? row(P.status(g), 'biz:close', 'จัดการยอดจอง พนักงาน หรือเปิดใหม่') : '') +
          row('ผังและการก่อสร้าง', 'x:plan', 'เพิ่มชั้น · สร้างห้อง · คลังเฟอร์นิเจอร์') +
          roomList() +
          loungeRow() +
          row('คิวงานและการพักผ่อน', 'queue') +
          row('จัดการเซฟ', 'slots'),
      ]
    case 'room':
      return ['ห้อง ' + n, roomMenu(r)]
    case 'queue':
      return ['คิวงาน', queueMenu()]
    case 'clean':
      return [(m === -1 ? 'เก็บห้อง' : M.chores[m]) + ' ' + n, ask('doClean:' + n + ':' + m, !!M.staff(g, 1))]
    case 'sleep':
      return [
        'เลือกห้องพัก',
        (B.feature(g, 3) ? ok('ห้องส่วนตัวเจ้าของ', 'do:rest') : '') +
          g.rooms
            .filter(X.rentable)
            .map((r) =>
              row(
                'ห้อง ' + r.no,
                'rest:' + r.no,
                M.status(g, r),
                '',
                !X.ownerRoom(r) && M.status(g, r) !== 'ว่าง',
              ),
            )
            .join('') +
          info('พัก ' + M.durationText(rules.owner.restMinutes) + 'และกันห้องไว้ตลอดเวลาพัก'),
      ]
    case 'terrace': {
      const deck = g.deck,
        visit = deck?.visit
      const names = Terrace.options()
      const current = deck?.mode ?? 0
      return [
        'ดาดฟ้า',
        stat('เหนือชั้น ' + (Terrace.floor(g) - 1), Terrace.opening) +
          (visit
            ? stat('ห้อง ' + visit.room + ' · ' + visit.people + ' คน', Terrace.status(visit))
            : info('แขกที่ว่างจะขึ้นมาเองเมื่อมีเวลาพอก่อนออกเที่ยวหรือเช็กเอาต์')) +
          (!visit && current < names.length - 1 ? ok('ชวนแขกขึ้นดาดฟ้า', 'roofInvite') : '') +
          section('กิจกรรมรอบถัดไป') +
          '<div class="roofOptions">' +
          names
            .map((name, i) =>
              btn((i === current ? '✓ ' : '') + name, 'roofMode:' + i, i === current ? 'selected' : ''),
            )
            .join('') +
          '</div>',
      ]
    }
    case 'lounge':
      return ['ห้องรับรอง', lounge()]
    case 'booking':
      return g.computer ? ['Booking · ปฏิทินจอง', calendar(n)] : ['บริการ', service()]
    case 'service':
      return [g.growth ? 'รับแขก' : 'บริการ', service()]
    case 'guest':
      return [guestName(v), guestMenu(v)]
    case 'counter': {
      const room = M.getRoom(g, m),
        price = M.counterRate(g, room, v)
      return [
        guestName(v) + ' ขอต่อราคา',
        dealPanel(
          m,
          C.offer(g, room, v).rate,
          price,
          v.nights,
          'agree:' + n + ':' + m,
          'decline:' + n,
          true,
        ) + btn('กลับไปเลือกห้อง', 'back', 'plain'),
      ]
    }
    case 'offer':
      return [
        'ต้อนรับ' + guestName(v) + ' · ' + M.partyLabel(v),
        stat('ห้อง ' + m, baht(C.offer(g, M.getRoom(g, m), v).total) + ' / ' + v.nights + ' คืน') +
          (C.late(g, v)
            ? info(
                'ออก ' +
                  C.date(g, v.due + v.nights) +
                  ' เวลา ' +
                  M.timeText(C.offer(g, M.getRoom(g, m), v).checkout ?? clock.checkoutMinute),
              )
            : '') +
          ask('serve:' + n + ':' + m) +
          (M.staff(g, 2) ? btn('ให้พนักงานต้อนรับทำ', 'serve:' + n + ':' + m + ':2', 'full') : ''),
      ]
    case 'history':
      return [
        'สมุดแขก',
        g.history
          .map((h) =>
            stat(
              'วันที่ ' +
                C.date(g, h.day) +
                ' · ' +
                guestName(h) +
                ' · ' +
                h.room +
                (h.people ? ' · ' + h.people + ' คน' : ''),
              (h.online ? 'ออนไลน์ · ' : '') + h.nights + ' คืน · ' + baht(C.total(h)),
            ),
          )
          .join('') || empty('ยังไม่มีแขกเข้าพัก'),
      ]
    case 'manage':
      return [
        'บริหาร · ' + esc(g.name),
        '<div class="branchHeader">' +
          stat(C.date(g), C.season(g).name) +
          stat(C.location(g).name + ' · ' + P.status(g), baht(g.money)) +
          '</div>' +
          (supplyWarning() || '') +
          management(),
      ]
    case 'ledger':
      return [
        'บัญชีโรงแรม',
        (g.growth ? row('สินเชื่อบริษัท', 'market:loans', 'ค่างวด · วงเงินคงเหลือ') : '') + ledger(),
      ]
    case 'invest':
      return ['ลงทุนและจ้างคน', invest()]
    case 'confirm':
      return [
        ['ซื้อคอมพิวเตอร์', '', 'จ้างแม่บ้าน', 'จ้างพนักงานต้อนรับ'][n],
        info(
          [
            'รับคำขอจองล่วงหน้าทางออนไลน์ และยังรับแขกที่เดินเข้ามาได้ตามปกติ',
            '',
            'แม่บ้านจะเดินไปเก็บห้องให้โดยอัตโนมัติ ปรับนโยบายได้ที่เมนูพนักงาน',
            'พนักงานดูแลเคาน์เตอร์ เจ้าของจึงไปช่วยเก็บห้องเมื่อว่างได้ ปรับได้ที่พนักงานและนโยบาย เมื่อมีคอมพิวเตอร์จะเปิดรับจองอัตโนมัติได้',
          ][n],
        ) +
          stat('ค่าใช้จ่ายครั้งแรก', baht(M.costs[n])) +
          (n ? stat('ค่าแรงต่อวัน', baht(M.wages[n - 1])) : '') +
          stat('เงินหลังลงทุน', baht(g.money - M.costs[n])) +
          ok(g.money >= M.costs[n] ? 'ยืนยันการลงทุน' : 'เงินยังไม่พอ', 'buy:' + n, g.money < M.costs[n]),
      ]
    case 'upgrades':
      return [
        'คิวปรับปรุงห้อง',
        (g.renovations.length
          ? section('ทีมช่างภายนอก') + g.renovations.map(renovationRow).join('') + section('ห้องอื่น')
          : '') +
          g.rooms
            .filter((r) => X.rentable(r) && !g.renovations.includes(r.no))
            .map((r) =>
              row(
                'ห้อง ' + r.no,
                'upgrade:' + r.no,
                r.upgraded ? 'ปรับปรุงแล้ว' : M.status(g, r),
                r.upgraded ? '' : baht(M.costs[1]),
                r.upgraded,
              ),
            )
            .join(''),
      ]
    case 'upgrade': {
      const task = M.renovation(g, n)
      const item = M.upgrades[M.numbers.indexOf(n)] ?? 'ชุดเครื่องนอน'
      if (r.upgraded) return ['ห้อง ' + n, info('ปรับปรุงแล้ว · ' + item)]
      const summary =
        info('ติดตั้ง' + item + ' โดยทีมช่างภายนอก') +
        stat(
          'ราคาประเมินต่อคืน',
          baht(M.estimate(r, g)) + ' → ' + baht(M.estimate({ ...r, upgraded: true }, g)),
        )
      if (task)
        return [
          'คิวปรับปรุงห้อง ' + n,
          summary +
            stat('สถานะ', task.label) +
            (task.working || (task.active && task.offDuty)
              ? stat('ความคืบหน้า', task.percent + '%')
              : !task.active
                ? stat('ลำดับที่จอง', String(task.index + 1))
                : '') +
            stat('จ่ายค่าจ้างแล้ว', baht(M.costs[1])) +
            D.hireButton(g, n) +
            (task.active
              ? info('เมื่อช่างเริ่มเดินทางแล้วจะยกเลิกงานไม่ได้')
              : btn('ยกเลิกคิวและรับคืน ' + baht(M.costs[1]), 'cancelUpgrade:' + n, 'full')) +
            row('ดูคิวทั้งหมด', 'upgrades'),
        ]
      const wait = M.renovationWait(g, n)
      const cost = M.costs[1]
      return [
        'ปรับปรุงห้อง ' + n,
        summary +
          stat('ค่าจ้างรวมอุปกรณ์', baht(cost)) +
          stat('เวลาทำงาน', M.renovationMinutes / 60 + ' ชั่วโมงในเกม') +
          stat('เวลาช่าง', M.contractorHours) +
          stat('เงินหลังจอง', baht(g.money - cost)) +
          info(
            (wait ? wait + 'ก่อนเริ่มงาน · ' : '') +
              'ช่างทำทีละห้องตามลำดับที่พร้อม ห้องนี้จะงดรับแขกใหม่จนกว่างานเสร็จ',
          ) +
          info('จ่ายตอนจอง ยกเลิกได้เต็มจำนวนก่อนช่างออกเดินทาง ราคาขายเดิมจะไม่เปลี่ยน') +
          ok(
            g.money < cost ? 'เงินยังไม่พอ' : 'เพิ่มลงคิวช่าง · ' + baht(cost),
            'buy:1:' + n,
            g.money < cost,
          ),
      ]
    }
    case 'staff': {
      const policy = (s: string, cmd: string, on: boolean) => row(s, 'toggle:' + cmd, '', on ? 'เปิด' : 'ปิด')
      return [
        'พนักงานและนโยบาย',
        (g.growth ? ownerPanel() : '') +
          row('ทีมงานและตารางกะ', 'team', 'ทักษะ · ความสัมพันธ์ · กะงาน') +
          g.actors
            .map((a) => stat(T.employeeName(g, a), a.current ? M.label(a.current) : idleLabel(a)))
            .join('') +
          (T.staffAssigned(g, 1) ? policy('เก็บห้องอัตโนมัติ', 'autoClean', g.autoClean) : '') +
          (T.staffAssigned(g, 2)
            ? policy('ต้อนรับแขกอัตโนมัติ', 'autoDesk', g.autoDesk) +
              (g.growth ? '' : policy('เจ้าของช่วยเก็บห้องเมื่อว่าง', 'autoHelp', g.autoHelp)) +
              (g.computer
                ? policy('รับจองอัตโนมัติ', 'autoBook', g.autoBook)
                : info('ซื้อคอมพิวเตอร์เพื่อเริ่มรับจองออนไลน์'))
            : '') +
          row('จ้างพนักงาน', 'team:hire') +
          row('ดูงานของทุกคน', 'queue'),
      ]
    }
    case 'stock':
      return [
        'คลังและซักรีด',
        stat('เงินคงเหลือ', baht(g.money)) +
          stat('ผ้าสะอาด', g.linen + ' ชุด') +
          stat('ผ้ารอซัก', g.dirty + ' ชุด') +
          stat('ของใช้ในห้อง', g.kits + ' ชุด') +
          info(
            'หักของที่จองไว้ในคิวแล้ว เหลือผ้า ' +
              M.stock(g).linen +
              ' ชุด และของใช้ ' +
              M.stock(g).kits +
              ' ชุด',
          ) +
          row('จัดการซักรีดและสั่งซื้อ', 'x:ops', 'ตั้งงบ · ซักในโรงแรม · ส่งร้าน') +
          row(
            'ส่งซักทั้งหมด',
            X.hasFacility(g, 'laundry') ? 'x:wash:0' : 'buy:5',
            X.hasFacility(g, 'laundry')
              ? 'ร้านส่งคืนใน ' +
                  M.durationText(serviceRules.outsourcedWashMinutes) +
                  ' · ชุดละ ' +
                  costInfo(E.outsourcedWash)
              : 'ร้านส่งคืนทันที · ชุดละ ' + costInfo(E.outsourcedWash),
            baht(g.dirty * E.outsourcedWash),
            !g.dirty,
          ) +
          row(
            'ซื้อของใช้ ' + E.kitPackSize + ' ชุด',
            'buy:4',
            'ใช้ห้องละ ' + serviceRules.kitsPerRoom + ' ชุด',
            baht(E.kitPackSize * E.serviceKit),
          ) +
          info('หากใช้จนหมด ร้านให้ลงบัญชีติดลบได้เพื่อเปิดห้องต่อ'),
      ]
    case 'clock':
      return [
        'ความเร็วเกม',
        stat(C.date(g) + ' · วันที่ ' + C.civilDay(g), M.clock(g)) +
          info('เปิดกิจการ ' + C.date(g, 1) + ' · ปิดบัญชี 06:00 น.') +
          inline(
            clock.speeds.map((i) => btn(i + '×', 'speed:' + i, g.speed === i ? 'selected' : '')).join(''),
          ) +
          info(
            'ที่ 1× เวลาหนึ่งวันเท่ากับ ' +
              Number((24 / clock.minutesPerSecond).toFixed(2)) +
              ' นาทีจริง เกมหยุดเมื่อเปิดเมนูหรือสลับแอป',
          ) +
          ok('เล่นต่อ', 'close'),
      ]
    case 'pause':
      return [
        'หยุดเกม',
        stat(esc(g.name), temporary ? 'เล่นชั่วคราว' : 'ช่อง ' + (key + 1)) +
          info(
            temporary
              ? 'อย่าลืมส่งออกไฟล์ก่อนปิดเกม'
              : '<span id="saveStatus">' + (dirty ? 'กำลังบันทึก' : saved) + '</span>',
          ) +
          (!g.growth && !temporary
            ? row('เริ่มบริษัทใหม่', 'slots', 'ใช้ช่องว่างหรือล้างทั้ง 3 ช่องหลังยืนยัน')
            : '') +
          (g.decisionHold
            ? ok(outstanding() ? 'กลับไปตอบ' : 'เล่นต่อ', 'decision')
            : ok('เล่นต่อ', 'close')) +
          row('ความเร็วเกม', 'clock', '', g.speed + '×') +
          row(
            'ประหยัดแบต',
            'power',
            Power.saving ? 'ลดเอฟเฟกต์ · ตัวละครยังเดินตามปกติ' : 'ใช้ภาพและเอฟเฟกต์เต็ม',
            Power.saving ? 'เปิด' : 'ปิด',
          ) +
          (!temporary ? row('จัดการเซฟ', 'slots', 'สลับช่อง · เริ่มใหม่ · ย้ายเครื่อง') : '') +
          (App.enabled ? row(App.label(), 'pwa', App.message()) : '') +
          row('ส่งออกเซฟปัจจุบัน', 'download') +
          row('วิธีเล่น', 'help'),
      ]
    case 'pwa': {
      const android =
        section('Android · Chrome') +
        info('เปิดเมนู ⋮ แล้วเลือก “ติดตั้งแอป” หรือ “เพิ่มลงในหน้าจอหลัก” จากนั้นกดติดตั้ง')
      const ios =
        section('iPhone และ iPad · Safari') +
        info('แตะปุ่มแชร์ เลือก “เพิ่มไปยังหน้าจอโฮม” เปิด “เปิดเป็นเว็บแอป” หากมี แล้วแตะ “เพิ่ม”')
      return [
        App.label(),
        section(App.message()) +
          info('เปิดเกมจากไอคอนขณะออนไลน์ครั้งแรก รอจนขึ้น “พร้อมเล่นออฟไลน์” แล้วจึงเล่นโดยไม่ใช้เน็ตได้') +
          (App.isApp()
            ? ''
            : (App.canInstall() ? ok('ติดตั้ง Hotel Tycoon', 'pwaPrompt') : '') +
              (App.ios ? ios : android + ios)) +
          section('เซฟเก็บในเครื่อง') +
          info('หากเปิดจากไอคอนแล้วไม่พบเซฟ ให้ส่งออกไฟล์จากเกมเดิมแล้วนำเข้าที่เมนูจัดการเซฟ') +
          row('ส่งออกเซฟปัจจุบัน', 'download'),
      ]
    }
    case 'help':
      if (g.growth)
        return [
          'วิธีเล่น',
          section('1 · ให้ทีมรับงาน') +
            info('เลือกโหมดที่ ทีมงาน → เจ้าของ พนักงานรับงานหลักเองตามกะ ดูงานค้างที่ บริการ → งานและคิว') +
            section('2 · ขยายโรงแรม') +
            info(
              'แตะช่อง + เพื่อสร้างห้อง แตะห้องเพื่อตกแต่ง ติดตั้งลิฟต์จากเมนูโรงแรม ปัดซ้ายขวาเพื่อสร้างบริการ หรือแตะชื่อพื้นที่ด้านบนเพื่อเลือกโซนและปรับซูม',
            ) +
            section('3 · วางแผนลงทุน') +
            info('เข้าเมนูบริหารเพื่อดูสินเชื่อและซื้อสาขาจากตลาด ทุกสาขาใช้เงินกองกลางเดียวกัน') +
            section('4 · พับเรื่องรอตอบ') +
            info('ยังจัดการงานอื่นได้ขณะหยุดเวลา เมื่อตอบครบแล้วแตะเล่นต่อที่แถบลอย') +
            ok('กลับ', 'close'),
        ]
      return [
        'วิธีเล่น',
        section('1 · แตะกระดิ่งรับแขก') +
          info('เลือกห้องที่พร้อมแล้วสั่งให้เจ้าของไปต้อนรับ แทรกงานด่วนได้โดยไม่เสียงานเดิม') +
          section('2 · แตะห้องหลังเช็กเอาต์') +
          info('แตะห้องเพื่อเก็บห้อง จัดคิวและพักผ่อนที่เมนูโรงแรม เติมของใช้และส่งผ้าซักที่เมนูบริหาร') +
          section('3 · เก็บเงินแล้วลงทุน') +
          info(
            'ซื้อคอมพิวเตอร์ อัปเกรดห้อง หรือจ้างตามกะที่เมนูทีมงาน เปิดดูผล ' +
              clock.summaryDay +
              ' วันแรกย้อนหลังได้ที่บัญชี เกมเดินต่อโดยไม่หยุดสรุปผล',
          ) +
          section('4 · ขยายกิจการ') +
          info(
            'บริหาร → ผังและก่อสร้าง เลือกชั้นและจัดห้อง หรือเปิดเมนูทีมงานเพื่อวางแผนพนักงาน ดูเวลาเดินทางก่อนส่งเจ้าของไปช่วยสาขาอื่น',
          ) +
          info('เริ่มบริษัทใหม่ที่ จัดการเซฟ → ช่องว่าง → ตั้งบริษัทใหม่') +
          ok('กลับไปเล่น', 'close'),
      ]
    case 'slots':
      return ['เลือกช่องเซฟ', slotMenu()]
    case 'slot':
      return ['ช่องเซฟ ' + (n + 1), slotDetail(n)]
    case 'rename':
      return [
        'เปลี่ยนชื่อโรงแรม',
        inputName(safe(vault.slots[n].current)!.name) + ok('บันทึกชื่อ', 'setname:' + n),
      ]
    case 'delete':
      return [
        'ยืนยันลบช่อง ' + (n + 1),
        info('ข้อมูลและสำเนาในช่องนี้จะถูกลบถาวร ช่องอื่นจะไม่เปลี่ยนแปลง') +
          btn('ลบเซฟถาวร', 'erase:' + n, 'danger') +
          ok('ยกเลิก', 'back'),
      ]
    case 'restore':
    case 'replace': {
      const s = vault.slots[n],
        old = safe(s.current),
        data = page === 'restore' ? safe(m ? s.backup : s.previous)! : pending!
      return [
        'ยืนยันช่อง ' + (n + 1),
        stat('เซฟเดิม', old ? esc(old.name) + ' · วันที่ ' + M.day(old) : '—') +
          stat('เซฟที่จะเปิด', esc(data.name) + ' · วันที่ ' + M.day(data)) +
          stat('เงิน', baht(data.money)) +
          ok(
            'ยืนยัน' + (old ? 'แทนที่' : 'นำเข้า'),
            page === 'restore' ? 'recover:' + n + ':' + m : 'install:' + n,
          ) +
          btn('ยกเลิก', 'back', 'full'),
      ]
    }
    case 'error':
      return [
        'บันทึกไม่สำเร็จ',
        info(esc(err || 'เปิดข้อมูลไม่ได้')) +
          btn('ส่งออกไฟล์ที่เล่นอยู่', 'download', 'full') +
          ok('ลองอีกครั้ง', 'retry') +
          btn('โหลดเซฟล่าสุดจากเครื่อง', 'refresh', 'full') +
          btn('เล่นชั่วคราวในหน้านี้', 'temporary', 'plain') +
          info('หากมีการเปิดเกมในอีกแท็บ โปรดส่งออกไฟล์แล้วโหลดหน้านี้ใหม่เพื่อใช้เซฟล่าสุด'),
      ]
    case 'issue': {
      const b = X.blocker(g)!,
        e = b.issue!,
        visitor = b.guests.find((v) => v.id === e.id)
      const prefix = g.company?.others.length ? stat('สาขา', esc(b.name)) : ''
      if (e.type === 'wage')
        return [
          'เงินไม่พอจ่ายค่าแรง',
          prefix +
            info('ค่าแรงวันนี้ ' + costInfo(e.amount) + ' จะถูกหักจากบัญชีแม้ยอดจะติดลบ') +
            ok('จ่ายและจ้างต่อ', 'answer:1') +
            btn('จ่ายแล้วเลิกจ้างทั้งทีม', 'answer:0', 'full'),
        ]
      if (e.type === 'offer' && visitor)
        return [
          guestName(visitor) + ' ขอต่อราคา',
          prefix +
            dealPanel(
              visitor.room,
              visitor.nightly?.[0] ?? visitor.rate,
              e.amount,
              visitor.nights,
              'answer:1',
              'answer:0',
            ) +
            (M.canReoffer(b, visitor) ? btn('เสนอห้องอื่น', 'answer:2', 'plain') : ''),
        ]
      return [
        guestName(visitor!) + ' รอคำตอบ',
        prefix +
          info('“ขอดูห้องอื่นได้ไหม”') +
          '<div class="decisionActions">' +
          ok('เสนอห้องอื่น', 'answer:1') +
          btn('ปฏิเสธ', 'answer:0') +
          '</div>',
      ]
    }
    case 'week': {
      const week = B.firstWeek(g)!
      return ['ผล ' + week.day + ' วันแรก · ทุกสาขา', reportData(week)]
    }
    default:
      return ['โรงแรม', '']
  }
}

async function loadSlot(n: number) {
  const s = safe(vault.slots[n].current)
  if (!s) throw new Error('ไม่มีเซฟที่เปิดได้')
  expanded.clear()
  originalSlot = -1
  if (!s.growth) {
    try {
      localStorage.setItem('hotel-chosen-classic', s.uid)
    } catch {}
  }
  g = structuredClone(s)
  key = n
  loaded = true
  temporary = false
  err = ''
  saved = 'บันทึกแล้ว · ' + M.clock(g)
  dirty = false
  lastNote = g.noteId
  lastSave = performance.now()
  remember()
  trackDecision()
  close()
}
let importKey = 0
$('file').addEventListener('change', async () => {
  const el = $('file') as HTMLInputElement
  try {
    const f = el.files?.[0]
    if (!f) return
    if (f.size > C.config.maxSaveBytes) throw new Error('ไฟล์ใหญ่เกินไป')
    pending = parseFile(await f.text())
    open('replace:' + importKey, true)
  } catch (e) {
    toast((e as Error).message)
  } finally {
    el.value = ''
  }
})
async function action(command: string) {
  const [a, x, y, z] = command.split(':'),
    n = Number(x),
    m = Number(y),
    o = Number(z)
  const v = g.guests.find((v) => v.id === n)!
  const input = () => ($('name') as HTMLInputElement).value.trim()
  if (!dialog && loaded) {
    waiting = false
    void save()
  }
  if (g.growth && ['serve', 'decline', 'reschedule', 'book', 'agree', 'guest', 'offer'].includes(a)) {
    if (!v) return close()
    if (M.waitingDecision(g, v)) {
      g.folded = false
      return open(blockingPanel())
    }
  }
  if (g.office && ['team', 'manage', 'hotel', 'service'].includes(a)) return open('biz:assets')
  if (g.business?.mode === 'paused' && ['service', 'queue', 'clean', 'rest', 'doClean', 'serve'].includes(a))
    return open('biz:close', true)
  switch (a) {
    case 'roofInvite':
      return changed(Terrace.invite(g))
    case 'roofMode': {
      const deck = (g.deck ??= { mode: 0, next: 0 })
      deck.mode = n
      deck.next = g.time
      mark()
      void save()
      return show()
    }
    case 'goZone':
      Campus.focusZone(n)
      return close()
    case 'camera':
      Campus.adjustZoom(n)
      return show()
    case 'resumeOld': {
      if (originalSlot < 0) return
      await loadSlot(originalSlot)
      waiting = !g.growth && g.time === 0
      return render()
    }
    case 'found':
      if (vault.slots[n]?.current) return
      draftSlot = n
      Market.act(g, 'market:start')
      return open('market:start', true)
    case 'market': {
      const result = Market.act(g, command)
      if (result.error) return toast(result.error)
      if (x === 'random') return show()
      if (result.game) {
        if (temporary) {
          g = result.game
          loaded = true
          return close()
        }
        if (vault.slots[draftSlot]?.current) return toast('เลือกช่องว่างก่อนเริ่มใหม่')
        await vault.write(draftSlot, result.game)
        return loadSlot(draftSlot)
      }
      if (!result.page) return changed()
      if (x === 'sign' || x === 'revise') return changed('', result.page)
      return open(result.page, result.page !== 'slots' && result.page !== dialog)
    }
    case 'grounds':
    case 'space': {
      const result = a === 'grounds' ? Grounds.act(g, command) : Rooms.act(g, command)
      if (result.error) return toast(result.error)
      mark()
      void save()
      if (!result.page) return close()
      if (result.page === dialog) {
        const top = $('content').scrollTop
        show()
        $('content').scrollTop = top
        if (x === 'save') toast('บันทึกแบบห้องแล้ว')
        return
      }
      return open(result.page, true)
    }
    case 'wipe':
      if (dialog !== 'resetAll') return
      await vault.resetAll()
      g = M.createGame()
      loaded = false
      temporary = false
      dirty = false
      waiting = true
      pending = null
      try {
        localStorage.removeItem('hotel-chosen-classic')
      } catch {}
      originalSlot = -1
      key = draftSlot = 0
      return open('market:start')
    case 'fold':
      g.folded = true
      g.decisionHold = true
      return changed()
    case 'decision': {
      const which = blockingPanel()
      g.folded = false
      g.decisionHold = !!which
      return changed('', which)
    }
    case 'owner':
      M.ownerSite(g).ownerMode = n as 0 | 1 | 2
      mark()
      void save()
      return show()
    case 'jump': {
      const reason = X.switchView(g, n)
      if (reason) return toast(reason)
      mark()
      void save()
      return open(command.split(':').slice(2).join(':'), true)
    }
    case 'do': {
      const [error, dest] = P.act(g, command)
      if (error) return toast(error)
      if (x === 'migrate') waiting = false
      return changed('', dest)
    }
    case 'floors':
      scrollFloors(g, n)
      mark()
      void save()
      render()
      return
    case 'x': {
      const result = D.act(g, command, dialog)
      if (result.error) return toast(result.error)
      if (result.refresh) {
        const y = $('content').scrollTop,
          left = $('content').querySelector('.catalog')?.scrollLeft
        show()
        $('content').scrollTop = y
        if (left) $('content').querySelector('.catalog')!.scrollLeft = left
        return
      }
      if (result.push) return open(result.page, true)
      if (result.page === dialog) {
        mark()
        void save()
        const y = $('content').scrollTop
        show()
        $('content').scrollTop = y
        return
      }
      return changed('', result.page)
    }
    case 'team': {
      const result = T.teamAction(g, command)
      if (result.error) return toast(result.error)
      mark()
      void save()
      if (command === 'team:sign' || command.startsWith('team:site:')) return open(result.page)
      if (!result.page) return close()
      if (command.startsWith('team:applyShift:')) {
        if (stack.at(-1) === result.page) back()
        else open(result.page)
        toast('เปลี่ยนกะประจำแล้ว · เริ่มพรุ่งนี้')
        return
      }
      if (dialog.startsWith('team:edit:') && stack.at(-1) === result.page) return back()
      return open(result.page, dialog !== result.page)
    }
    case 'inspect': {
      X.switchView(g, n)
      mark()
      void save()
      return open('hotel')
    }
    case 'remote': {
      const b = X.blocker(g)!
      if (dialog !== 'urgent' || !b?.pending?.length) return
      if (n && b.pending[0].amount && b.pending[0].amount > g.money)
        return toast('เงินกองกลางไม่พอ · พับไว้เพื่อจัดการเงิน')
      X.remote(g, b, () => X.answer(b, !!n))
      if (g.growth) {
        g.folded = true
        g.decisionHold = true
      }
      return changed()
    }
    case 'close':
      return close()
    case 'back':
      return back()
    case 'power':
      Power.toggle()
      return show()
    case 'speed':
      if (!clock.speeds.includes(n)) return
      g.speed = n
      return changed()
    case 'continue':
      for (const b of X.branches(g)) b.report = null
      return changed()
    case 'move':
      M.changeQueue(g, n, m, o)
      return changed('', 'queue')
    case 'doClean':
      if (o === 3) return changed(M.cleanTogether(g, n, m))
      return changed(M.clean(g, n, m, o === 1, o === 2 ? 1 : 0))
    case 'rest':
      return changed(M.rest(g, n))
    case 'light': {
      const room = M.getRoom(g, n)
      if (!M.roomLights[m]) return
      room.light = M.roomLights[m]
      mark()
      render()
      const panel = document.querySelector('.lights')!
      panel.outerHTML = lightControls(room)
      document
        .querySelector<HTMLButtonElement>('.lights [aria-pressed="true"]')
        ?.focus({ preventScroll: true })
      void save()
      return
    }
    case 'rate': {
      const rate = Number(($('price') as HTMLInputElement).value)
      if (!X.validRate(rate)) return toast(X.rateHint())
      X.setRates(g, n, rate, 0)
      M.note(g, 'ตั้งราคาห้อง ' + n + ' แล้ว')
      return changed()
    }
    case 'serve':
      return changed(M.serve(g, v, m, o === 1, o === 2 ? 2 : 0))
    case 'bookDay':
      dialog = 'booking:' + n
      return show()
    case 'reschedule':
      return changed(M.shiftBooking(g, v), 'guest:' + n)
    case 'book': {
      const room = M.getRoom(g, m)
      if (v.online && !v.booked && M.free(g, room, v) && !M.acceptsQuote(g, room, v))
        return open('counter:' + n + ':' + m, true)
      return changed(M.book(g, v, m), 'booking:' + v.due)
    }
    case 'agree':
      if (dialog !== 'counter:' + n + ':' + m) return
      return changed(M.book(g, v, m, M.counterRate(g, M.getRoom(g, m), v)), 'booking:' + v.due)
    case 'decline':
      M.decline(g, v)
      return changed('', v.online && !v.booked ? 'booking:' + v.due : '')
    case 'answer': {
      const b = X.blocker(g)!,
        choice = b?.issue
      if (dialog !== 'issue' || !choice) return
      const reoffer = n === 2 && choice.type === 'offer'
      X.remote(g, b, () => M.answer(b, !!n, reoffer))
      if (g.growth) {
        g.folded = true
        g.decisionHold = true
      }
      if (n && (choice.type === 'other' || reoffer)) {
        if (g !== b) X.switchView(g, X.branchId(b))
        return changed('', 'guest:' + choice.id)
      }
      return changed()
    }
    case 'cancelUpgrade':
      return changed(M.cancelRenovation(g, n))
    case 'buy':
      return changed(M.buy(g, n, m), n >= 4 ? 'stock' : '')
    case 'toggle': {
      if (x === 'autoClean' || x === 'autoBook' || x === 'autoDesk' || x === 'autoHelp') g[x] = !g[x]
      mark()
      void save()
      return show()
    }
    case 'slots':
      if (temporary) return toast('โหมดชั่วคราว · ส่งออกจากเมนูหยุดเกม')
      if (loaded && !(await save(true))) return open('error')
      return open(a, true)
    case 'load':
      return loadSlot(n)
    case 'setname': {
      if (!input()) return toast('ระบุชื่อโรงแรม')
      const s = structuredClone(safe(vault.slots[n].current)!)
      s.name = input()
      await vault.write(n, s)
      if (n === key && loaded) g.name = s.name
      return back()
    }
    case 'erase': {
      await vault.write(n, null)
      if (n === key) {
        loaded = false
        dirty = false
        g = M.createGame()
        waiting = true
      }
      open('slots')
      return
    }
    case 'export':
      return download(safe(vault.slots[n].current)!)
    case 'pwaPrompt':
      await App.install()
      return show()
    case 'download':
      return download(g)
    case 'import':
      importKey = n
      $('file').click()
      return
    case 'install':
    case 'recover': {
      const sl = vault.slots[n],
        s = a === 'install' ? pending : safe(m ? sl.backup : sl.previous)
      if (!s) throw new Error('เซฟนี้เปิดไม่ได้')
      await vault.write(n, s, a === 'install' ? 'replace' : 'recover')
      pending = null
      return loadSlot(n)
    }
    case 'temporary':
      err = ''
      temporary = true
      if (!loaded) return open('market:start')
      close()
      return
    case 'refresh':
      location.reload()
      return
    case 'retry':
      if (!vault.db || !loaded) {
        location.reload()
        return
      }
      if (await save(true)) close()
      else toast(err)
      return
    default:
      return open(command, true)
  }
}
async function send(command: string) {
  if (busy) return
  busy = true
  try {
    await action(command)
  } catch (e) {
    toast(e instanceof Error ? e.message : 'ทำรายการไม่สำเร็จ')
  } finally {
    busy = false
    last = performance.now()
    syncPlayback()
  }
}
D.setupDrag($('content'), show)
function blockingPanel() {
  const b = X.blocker(g)
  return !b ? '' : b.issue ? 'issue' : 'urgent'
}
function workerHits() {
  const root = $('workerHits')
  const list = g.actors.filter(
    (a) =>
      g.business?.mode !== 'paused' &&
      a.role &&
      (T.onDuty(g, a) || (T.resting(g, a) && (!X.hasFacility(g, 'break') || a.path.length))) &&
      !M.behindBuilding(a),
  )
  const key = X.branchId(g) + '-' + list.map((a) => M.workerId(a) + ':' + T.employeeName(g, a)).join(',')
  if (root.dataset.key !== key) {
    root.dataset.key = key
    root.innerHTML = list
      .map(
        (a) =>
          '<button aria-label="ดูข้อมูล' +
          esc(T.employeeName(g, a)) +
          '" data-act="team:person:' +
          M.workerId(a) +
          '"></button>',
      )
      .join('')
  }
  const offset = -($('inn') as unknown as SVGSVGElement).viewBox.baseVal.y
  list.forEach((a, i) => {
    const el = root.children[i] as HTMLElement
    el.style.left = (a.xy[0] + M.deskOffset(g, a)) / 3.9 + '%'
    el.style.top = (a.xy[1] + offset - 53) / 5 + '%'
    hide(el, a.xy[1] + offset > 495 || a.xy[1] + offset < 35)
  })
}
$('app').addEventListener('click', (e) => {
  const target = e.target as Element
  const button = target.closest<HTMLButtonElement>('[data-act]')
  if (button && !button.disabled) {
    const act = button.dataset.act!
    void send(g.growth && !g.office && button.closest('nav') ? 'dashboard:' + act : act)
  } else if (target.id === 'veil' && loaded) void send('close')
  else if (waiting && !dialog && loaded) {
    waiting = false
    render()
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && loaded) void send(dialog ? (stack.length ? 'back' : 'close') : 'pause')
})
function frame() {
  const now = performance.now(),
    elapsed = Math.min(500, now - last)
  last = now
  if (!interval || busy || document.hidden || pageAway) return
  const seq = g.seq,
    notif = g.noteId,
    job = g.actors[0].current?.id,
    walking = g.actors.some(M.isWalking),
    crew = g.crew,
    wasLeaving = g.turnaways.length > 0
  const priorDay = M.day(g)
  M.tick(g, (elapsed * g.speed * clock.minutesPerSecond) / 1000)
  mark()
  const block = blockingPanel()
  if (block) open(block)
  else if (
    walking ||
    crew !== g.crew ||
    (g.crew && (!g.crew.to || !M.renovation(g, g.crew.to)?.working)) ||
    wasLeaving ||
    g.turnaways.length > 0 ||
    g.rooms.some(
      (r) =>
        r.stay && (M.trip(g, r)?.traveling || M.roomScene(g, r).routines.some((p) => p.activity === 'walk')),
    ) ||
    g.actors.some((a) => a.current) ||
    g.noteId !== notif ||
    g.seq !== seq ||
    $('clock').textContent !== M.clock(g)
  )
    render()
  if (
    block ||
    M.day(g) !== priorDay ||
    (walking && !g.actors.some(M.isWalking)) ||
    crew !== g.crew ||
    g.seq !== seq ||
    g.noteId !== notif ||
    job !== g.actors[0].current?.id ||
    now - lastSave > clock.autosaveSeconds * 1000
  )
    void save()
}
document.addEventListener('visibilitychange', () => {
  syncPlayback()
  if (document.hidden) void save()
})
window.addEventListener('pagehide', () => {
  pageAway = true
  syncPlayback()
  void save()
})
window.addEventListener('pageshow', () => {
  pageAway = false
  syncPlayback()
})
async function init() {
  busy = true
  render()
  try {
    await vault.open()
    let selected = 0
    try {
      selected = Number(localStorage.getItem('hotel-slot'))
    } catch {}
    if (!vault.slots[selected]?.current) selected = vault.slots.findIndex((s) => s.current)
    if (selected < 0) {
      draftSlot = 0
      open('market:start')
    } else {
      const current = safe(vault.slots[selected].current)
      if (!current) return open('slots')
      if (!current.growth) {
        let choseOld = false
        try {
          choseOld = localStorage.getItem('hotel-chosen-classic') === current.uid
        } catch {}
        if (!choseOld) {
          originalSlot = selected
          draftSlot = vault.slots.findIndex((s) => !s.current)
          return open(draftSlot < 0 ? 'slots' : 'market:start')
        }
      }
      await loadSlot(selected)
      waiting = !g.growth && g.time === 0
    }
  } catch (e) {
    err = (e as Error).message
    open('error')
  } finally {
    busy = false
    last = performance.now()
    render()
  }
}
App.start(() => {
  if (dialog === 'pwa' || dialog === 'pause') show()
})
void init()
