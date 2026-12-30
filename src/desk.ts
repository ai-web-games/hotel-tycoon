import { locationPicker, status } from './portal'
import { location, season } from './calendar'
import * as M from './game'
import { economy as E, rules, guests as guestData } from './data'
const { service } = rules
import type { Game, Room } from './game'
import * as X from './world'
import * as T from './team'
import { furnitureArt, focusFloor } from './art'

const cash = (v: number) => '฿' + M.price(v)
const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const row = (title: string, action: string, body = '', end = '', off = false) =>
  '<button class="row" data-act="' +
  action +
  '" ' +
  (off ? 'disabled' : '') +
  '><span>' +
  title +
  '<small>' +
  body +
  '</small></span><b>' +
  end +
  ' <i>›</i></b></button>'
const stat = (t: string, v: string | number) =>
  '<div class="stat"><span>' + t + '</span><b>' + v + '</b></div>'
const h = (s: string) => '<h3>' + s + '</h3>'
const p = (s: string) => '<p>' + s + '</p>'
const btn = (t: string, a: string, off = false, cls = 'primary') =>
  '<button class="' + cls + '" data-act="' + a + '" ' + (off ? 'disabled' : '') + '>' + t + '</button>'
const pair = (s: string) => '<div class="inline">' + s + '</div>'
const field = (label: string, key: string, value: number, min = 0, max = rules.limits.maxBudget) =>
  '<label class="setting">' +
  label +
  '<input id="' +
  key +
  '" aria-label="' +
  label +
  '" type="number" inputmode="numeric" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  value +
  '"></label>'
const read = (key: string) => {
  const i = document.getElementById(key) as HTMLInputElement
  return i.value.trim() && i.checkValidity() ? Number(i.value) : NaN
}
const art = (i: number) => '<svg viewBox="0 0 42 42" aria-hidden="true">' + furnitureArt(i) + '</svg>'
let draft: X.Layout = X.emptyLayout(),
  selected = -1,
  source = -1
const dims = (wide: boolean) => (wide ? 'เต็มชั้น' : 'ครึ่งชั้น')
function grid(l: X.Layout, editable = false) {
  const cols = l.wide ? 6 : 4
  let html = '<div class="roomGrid ' + (editable ? 'editGrid' : '') + '" style="--cols:' + cols + '">'
  for (let i = 0; i < X.cells(l); i++) {
    const piece = l.items.find((p) => p.pos === i)
    html +=
      '<button aria-label="ช่อง ' +
      (i + 1) +
      (piece ? ' ' + X.furniture[piece.kind] : '') +
      '" ' +
      (editable ? 'data-act="x:cell:' + i + '" data-cell="' + i + '"' : 'disabled') +
      ' class="' +
      (editable && i === source ? 'picked' : '') +
      '">' +
      (piece ? art(piece.kind) : editable ? '·' : '') +
      '</button>'
  }
  return html + '</div>'
}
const summary = (g: Game, n: number) => {
  const q = X.quote(g, n, draft)
  return (
    stat('รวมค่าก่อสร้างและของ', cash(q.cost)) +
    (draft.type <= 2 ? stat('ราคาประเมินต่อคืน', cash(q.estimated)) : '')
  )
}
const floor = (n: number) => X.floorNo(n)
function editor(g: Game, n: number) {
  let a =
    h(X.categories[draft.type] + ' · ' + dims(draft.wide)) +
    ((!M.getRoom(g, n) || M.getRoom(g, n).layout?.type === 6) && X.vacant(g, n, true)
      ? btn(draft.wide ? 'เปลี่ยนเป็นครึ่งชั้น' : 'ขยายเป็นเต็มชั้น', 'x:size', false, 'full')
      : '') +
    grid(draft, true)
  a += p(selected >= 0 ? 'เลือกช่องวาง ' + X.furniture[selected] : 'ลากของลงห้อง หรือแตะเลือกของแล้วแตะช่อง')
  a +=
    '<div class="catalog">' +
    X.furniture
      .map(
        (v, i) =>
          '<button data-item="' +
          i +
          '" data-act="x:pick:' +
          i +
          '" class="' +
          (i === selected ? 'picked' : '') +
          '">' +
          art(i) +
          '<small>' +
          v +
          '</small><b>' +
          cash(X.prices[i]) +
          '</b></button>',
      )
      .join('') +
    '</div>'
  a += pair(
    btn('จัดอัตโนมัติ', 'x:auto', false, '') +
      btn('เก็บชิ้นนี้', 'x:remove', source < 0, '') +
      btn(
        'บันทึกแบบ' + (g.site?.plans.length ? ' (' + g.site.plans.length + ')' : ''),
        'x:savePlan',
        false,
        '',
      ),
  )
  return (
    a +
    (draft.type <= 2 ? stat('รองรับผู้เข้าพัก', X.layoutCapacity(draft) + ' คน') : '') +
    summary(g, n) +
    btn('ตรวจแบบและค่าใช้จ่าย', 'x:preview:' + n) +
    p('ราคาในแถบของเป็นราคาซื้อใหม่ ระบบจะใช้ของในคลังที่สภาพผ่านเกณฑ์ก่อน')
  )
}
function plan(g: Game) {
  const s = X.state(g),
    top = Math.max(...g.rooms.map((r) => floor(r.no)))
  let a =
    '<div class="estate">' +
    stat('เงินกองกลาง', cash(g.money)) +
    stat('ชั้นที่สร้างเสร็จ', s.floor + ' ชั้น · สร้างได้ถึงชั้น ' + rules.limits.maxFloors) +
    '</div>'
  if (top === s.floor && top < M.maxFloor)
    a += pair(
      btn('ต่อชั้นเปล่า', 'x:empty:' + ((top + 1) * 100 + 1), false, 'full') +
        btn('＋ สร้างห้อง', 'x:choose:' + ((top + 1) * 100 + 1)),
    )
  if (g.renovations.length)
    a += row('คิวช่าง ' + g.renovations.length + ' งาน', 'upgrades', 'ติดตามงาน · จ้างทีมเพิ่ม')
  for (let f = top; f >= 2; f--) {
    const level = g.rooms.filter((r) => floor(r.no) === f).sort((a, b) => a.no - b.no)
    let rooms = ''
    for (const r of level) {
      const l = r.build?.layout ?? r.layout,
        blank = !r.build && l?.type === 6
      rooms += btn(
        '<b>' +
          (blank ? '＋' : r.no) +
          '</b><small>' +
          (blank ? 'สร้างห้อง' : r.build ? 'กำลังก่อสร้าง' : X.categories[l?.type ?? 0]) +
          '</small>',
        blank ? 'x:choose:' + r.no : 'room:' + r.no,
        false,
        blank ? 'vacancy' : 'lot',
      )
    }
    if (
      f >= 4 &&
      f <= rules.limits.maxFloors &&
      !level.some((r) => r.layout?.wide || r.build?.layout.wide || r.build?.floor) &&
      !level.some((r) => r.no % 100 === 2)
    )
      rooms += btn('<b>＋</b><small>สร้างห้อง</small>', 'x:choose:' + (100 * f + 2), false, 'vacancy')
    a += '<div class="storey"><strong>' + f + '</strong>' + rooms + '</div>'
  }
  return (
    a +
    row('คลังเฟอร์นิเจอร์', 'x:warehouse', 'ขาย ซ่อม หรือนำกลับมาใช้', s.inventory.length + ' ชิ้น') +
    p('แตะเลขห้องเพื่อดูห้อง ตั้งราคา หรือเปลี่ยนการจัดวาง')
  )
}
function preview(g: Game, n: number) {
  const q = X.quote(g, n, draft)
  const floorOnly = draft.type === 6
  return (
    (floorOnly
      ? h('ชั้น ' + floor(n) + ' · พื้นที่ 2 ส่วน')
      : h(X.categories[draft.type] + ' · ' + dims(draft.wide)) +
        grid(q.layout) +
        (M.getRoom(g, n)?.stay ? p('ทีมช่างจะรอให้แขกเช็กเอาต์ก่อนเริ่มงาน') : '')) +
    stat('ค่าต่อชั้น', cash(q.floor ? E.floor : 0)) +
    stat('สร้างและตกแต่ง', cash(q.construction - (q.floor ? E.floor : 0))) +
    (q.used.length
      ? p('ใช้ของเดิม ' + q.used.map((i) => X.furniture[i.kind] + ' ' + i.hp + '%').join(' · '))
      : '') +
    stat('ซื้อของเพิ่ม ' + (draft.items.length - q.used.length) + ' ชิ้น', cash(q.shopping)) +
    (draft.type <= 2 ? stat('รองรับผู้เข้าพัก', X.layoutCapacity(draft) + ' คน') : '') +
    summary(g, n) +
    stat('เวลาช่าง', M.contractorHours) +
    stat('เวลาทำงานของช่าง', q.minutes + ' นาที') +
    stat('เงินหลังยืนยัน', cash(g.money - q.cost)) +
    btn('ยืนยันเข้าคิวช่าง · ' + cash(q.cost), 'x:order:' + n, g.money < q.cost) +
    btn('ยกเลิก', 'x:plan', false, 'plain')
  )
}
export function roomTools(g: Game, r: Room) {
  const n = r.no
  return (
    row(
      g.growth ? 'ตรวจสภาพและซ่อม' : 'ตกแต่งและซ่อม',
      'x:design:' + n,
      X.categories[r.layout?.type ?? 0] + ' · ' + (r.layout?.items.length ?? 0) + ' ชิ้น',
    ) + row('ตั้งราคาหลายห้อง', 'x:rates:' + n, 'ทั้งชั้นหรือทั้งประเภทห้อง')
  )
}
export const hireButton = (g: Game, n: number) =>
  !X.activeCrew(g, n) && !M.renovationWait(g, n)
    ? row('จ้างทีมช่างเพิ่ม', 'x:crew:' + n, 'เริ่มงานคู่กับทีมเดิม', cash(E.additionalCrew))
    : ''
function design(g: Game, r: Room) {
  const l = r.layout
  return (
    (!g.growth && l ? grid(l) : '') +
    (!g.growth
      ? row(
          'จัดห้องใหม่',
          'x:choose:' + r.no,
          'ของเดิมที่ไม่ได้ใช้จะกลับเข้าคลัง',
          '',
          !!(M.roomTask(g, r.no) || r.build),
        )
      : '') +
    (l
      ? l.items
          .map((it) =>
            row(
              X.furniture[it.kind] + ' · ' + it.hp + '%',
              'x:fix:' + r.no + ':' + it.pos,
              it.hp < 100 ? 'เจ้าของซ่อมเอง' : 'สภาพดี',
              it.hp < 100 ? cash(Math.ceil(X.repairPrice(it) * E.ownerRepairRatio)) : '',
              it.hp >= 100 || !!r.stay,
            ),
          )
          .join('')
      : '') +
    row('คลังเฟอร์นิเจอร์', 'x:warehouse')
  )
}
function facilities(g: Game) {
  const s = X.state(g),
    need = X.need(g)
  let a = stat('งบสาขาที่ใช้ได้', cash(X.budgetLeft(g)))
  a += row(
    'ระบบจัดซื้อ',
    'x:research:0',
    s.system ? 'ตั้งระดับสั่งซื้อด้านล่าง' : 'ปลดล็อกการซื้อของอัตโนมัติ',
    s.system ? 'ซื้อแล้ว' : cash(E.purchasingSystem),
    s.system,
  )
  a += row(
    'เครื่องมือช่าง',
    'x:research:1',
    s.tools ? 'จ้างช่างได้ที่เมนูทีมงาน' : 'ปลดล็อกตำแหน่งช่างซ่อม',
    s.tools ? 'ซื้อแล้ว' : cash(E.tools),
    s.tools,
  )
  a += row(
    'ห้องซักรีด',
    'x:plan',
    X.hasFacility(g, 'laundry') ? 'เปิดใช้งานแล้ว' : 'สร้างห้องและติดตั้งเครื่องซักผ้า',
  )
  a +=
    h('ผ้าสำรองและการซัก') +
    stat(
      'ผ้าสำหรับยอดจองใน ' + M.durationText(service.laundryForecastMinutes) + ' + สำรอง',
      need.booked * service.linenPerRoom + ' + ' + s.reserve,
    ) +
    stat('พร้อมใช้ + คืนทัน', need.clean + ' + ' + need.back) +
    stat('ต้องซักเพิ่ม', need.want + ' ชุด')
  for (const l of s.laundry)
    a += stat(
      l.inside ? 'ซักในโรงแรม' : 'ร้านซักรีด',
      l.count + ' ชุด · อีก ' + Math.ceil(l.due - g.time) + ' นาที',
    )
  a += pair(
    btn(
      'ซักเอง ' + Math.min(service.washLoad, g.dirty) + ' ชุด',
      'x:wash:1',
      !X.hasFacility(g, 'laundry') || !g.dirty,
      'full',
    ) + btn('ส่งร้าน ' + g.dirty + ' ชุด', 'x:wash:0', !g.dirty, 'full'),
  )
  a += p(
    'ซักเองรอบละ ' +
      service.washLoad +
      ' ชุด · ' +
      M.durationText(service.inHouseWashMinutes) +
      ' · ชุดละ ' +
      cash(E.inHouseWash) +
      ' ส่งร้าน ' +
      M.durationText(service.outsourcedWashMinutes) +
      ' · ชุดละ ' +
      cash(E.outsourcedWash),
  )
  a +=
    h('งานอัตโนมัติ') +
    ['สั่งซื้อของใช้', 'ซักและส่งร้านส่วนขาด', 'ซ่อมตามสภาพ']
      .map((title, i) =>
        row(
          title,
          'x:toggle:' + i,
          [
            'ต้องมีระบบจัดซื้อ',
            'ต้องมีห้องซักรีดและคนที่ช่วยงานซักได้',
            g.growth ? 'ต้องมีเครื่องมือและคนที่ช่วยซ่อมได้' : 'ต้องจ้างช่างซ่อม',
          ][i],
          [s.autoBuy, s.autoWash, s.autoRepair][i] ? 'เปิด' : 'ปิด',
          ![s.system, X.hasFacility(g, 'laundry'), s.tools && (g.growth || M.staff(g, 3))][i],
        ),
      )
      .join('')
  a +=
    field('เมื่อของเหลือ', 'reorder', s.reorder, 0, rules.limits.maxReorder) +
    field('เติมให้ครบ', 'fillKits', s.fill, 1, rules.limits.maxRestock) +
    field('ผ้าสำรอง Walk-in', 'reserve', s.reserve, 0, rules.limits.maxLinenReserve) +
    field('ซ่อมเมื่อต่ำกว่า %', 'threshold', s.threshold, 1, 100)
  a +=
    h('งบรายวัน · ใช้แล้ว / เพดาน') +
    ['ซ่อม', 'ซื้อของ', 'ส่งซัก']
      .map((v, i) => field(v + ' · ' + cash(s.used[i]), 'limit' + i, s.limits[i]))
      .join('') +
    btn('บันทึกนโยบาย', 'x:saveOps')
  return a
}
function policies(g: Game) {
  const s = X.state(g)
  return (
    h('บริการกลางคืน') +
    row(
      'แขก Walk-in',
      'x:cycle:night',
      'ช่วงเวลาที่กำหนด',
      ['เวลาเดิม', 'รับทั้งคืน', 'งดรับช่วงนี้'][s.night],
    ) +
    field('เริ่มช่วงกลางคืน', 'nightFrom', s.shiftStart, 0, 23) +
    field('สิ้นสุด', 'nightUntil', s.shiftEnd, 0, 23) +
    btn('บันทึกเวลา', 'x:hours', false, 'full') +
    row(
      'เมื่อไม่มีคนต้อนรับ',
      'x:cycle:wake',
      'ปลุกเจ้าของเพื่อรับแขก',
      ['ไม่ปลุก', 'เฉพาะแขกจอง', 'แขกทุกกลุ่ม'][s.wake],
    ) +
    h('การจองออนไลน์') +
    row(
      'เมื่อห้องเต็ม',
      'x:cycle:fullPolicy',
      'กรณีขอส่วนลดเกินงบ เลือกส่งให้เจ้าของได้',
      ['เลื่อนวันหรือปฏิเสธ', 'ปฏิเสธทันที', 'ให้เจ้าของตัดสินใจ'][s.fullPolicy],
    ) +
    h('การแจ้งเตือน') +
    ['วงเงินไม่พอ', 'แขกกลางคืน', 'ซักผ้าเสร็จ']
      .map((v, i) => row(v, 'x:alert:' + i, '', ['บันทึก', 'แจ้งเตือน', 'หยุดเวลา'][s.alerts[i]]))
      .join('') +
    p('แตะรายการเพื่อเปลี่ยนค่า เรื่องที่ต้องตัดสินใจจะหยุดเวลาเสมอ') +
    h('ประวัติ') +
    (s.events.map((e) => p(esc(e))).join('') || p('ยังไม่มีเหตุการณ์'))
  )
}
const itemBranch = (b: Game) => stat(location(b).name + ' · ' + season(b).name, status(b))
function branches(g: Game) {
  const c = g.company,
    t = c?.journey,
    all = X.branches(g)
  const owner = all.find(X.availableOwner)
  return (
    '<div class="estate">' +
    stat('กองกลาง', cash(g.money)) +
    stat('กำไรรวม', cash(all.reduce((a, b) => a + b.all.earn - b.all.spend, 0))) +
    '</div>' +
    (t
      ? p(
          'เจ้าของกำลังไป ' +
            esc(all.find((b) => b.branch === t.to || X.branchId(b) === t.to)!.name) +
            ' · อีก ' +
            Math.ceil(t.end - g.time) +
            ' นาที',
        )
      : p('เจ้าของอยู่ที่ ' + esc(owner?.name ?? g.name))) +
    all
      .map((b) =>
        row(
          esc(b.name) + (g === b ? ' · กำลังดู' : ''),
          'x:branch:' + X.branchId(b),
          location(b).name +
            ' · ' +
            status(b) +
            ' · ' +
            b.rooms.filter(X.rentable).length +
            ' ห้อง · ' +
            (b.actors.length - 1) +
            ' พนักงาน',
          cash(b.all.earn - b.all.spend),
        ),
      )
      .join('') +
    (all.length >= rules.limits.maxBranches
      ? p('เปิดครบ ' + rules.limits.maxBranches + ' สาขาแล้ว')
      : g.growth
        ? row('ตลาดโรงแรม', 'market:buy', 'เลือกซื้อกิจการเพิ่ม')
        : row('เปิดสาขาใหม่', 'x:new', M.numbers.length + ' ห้องและพนักงานต้อนรับ 1 คน', cash(E.branch))) +
    row('จัดการสถานะสาขานี้', 'biz:close', 'พักกิจการ · ขายสาขา') +
    row('เป้าหมายและรางวัล', 'x:goals')
  )
}
export function panel(g: Game, cmd: string): [string, string] {
  const [, key, x] = cmd.split(':'),
    n = Number(x)
  const s = X.state(g),
    r = M.getRoom(g, n)
  switch (key) {
    case 'plan':
      return ['ผังโรงแรม', plan(g)]
    case 'choose':
      return [
        'เลือกห้อง ' + n,
        (r?.layout && r.layout.type !== 6 ? row('แก้ไขผังเดิม', 'x:edit:' + n + ':-1') : '') +
          h('ประเภทห้อง') +
          X.categories
            .slice(0, 3)
            .map((v, i) =>
              row(
                v,
                'x:edit:' + n + ':' + i,
                [
                  'รองรับตามแบบ ' + X.layoutCapacity(X.preset(i, false)) + ' คน',
                  'สิ่งอำนวยความสะดวกครบ',
                  'รองรับตามแบบ ' + X.layoutCapacity(X.preset(i, false)) + ' คน',
                  'เตียงดีช่วยฟื้นพลัง',
                  'ปลดล็อกงานซักรีด',
                  'ช่วยทีมฟื้นตัว',
                ][i],
              ),
            )
            .join('') +
          row('ระบบหลังบ้าน', 'biz:facilities', 'ห้องซักรีด · ห้องพักทีม · ห้องเจ้าของ') +
          (s.plans.length
            ? h('แบบที่บันทึกไว้') +
              s.plans
                .map((l, i) =>
                  l.type > 2
                    ? ''
                    : row(
                        'แบบ ' + (i + 1) + ' · ' + X.categories[l.type],
                        'x:template:' + n + ':' + i,
                        dims(l.wide),
                      ),
                )
                .join('')
            : ''),
      ]
    case 'editor':
      return ['จัดห้อง ' + n, editor(g, n)]
    case 'preview':
      return ['ตรวจค่าใช้จ่าย', preview(g, n)]
    case 'design':
      return ['ห้อง ' + n, design(g, r)]
    case 'property':
      return [
        X.categories[r.layout!.type] + ' ' + n,
        (X.ownerRoom(r) ? btn('นอนพัก ' + M.durationText(rules.owner.restMinutes), 'rest:' + n) : '') +
          (r.layout!.type === 4 ? row('จัดการซักรีด', 'x:ops') : '') +
          design(g, r),
      ]
    case 'rates':
      return [
        'กำหนดราคาขาย',
        field('ราคาต่อคืน', 'multiRate', r.rate, E.minRate, E.maxRate) +
          '<label class="overwrite"><input type="checkbox" id="overwrite">เขียนทับราคาที่ตั้งเฉพาะห้อง</label>' +
          btn('ใช้กับชั้น ' + floor(n), 'x:bulk:' + n + ':1') +
          btn(
            'ใช้กับทุกห้องประเภท' + X.categories[r.layout?.type ?? 0],
            'x:bulk:' + n + ':2',
            false,
            'full',
          ) +
          p('รายการจองที่ยืนยันแล้วจะใช้ราคาเดิม'),
      ]
    case 'crew':
      return [
        'ช่างเสริม · ห้อง ' + n,
        stat('เวลาช่าง', M.contractorHours) +
          stat('เวลาทำงาน', X.duration(g, n) + ' นาที') +
          stat('ไม่ต้องรอคิวก่อนหน้า', g.renovations.indexOf(n) + ' งาน') +
          stat('เงินหลังจ้าง', cash(g.money - E.additionalCrew)) +
          btn(
            'จ้างทีมเสริมเฉพาะงานนี้ · ' + cash(E.additionalCrew),
            'x:hire:' + n,
            g.money < E.additionalCrew,
          ),
      ]
    case 'building': {
      const job = M.renovation(g, n)!,
        order = r.build!
      return [
        'ก่อสร้าง ' + n,
        stat('สถานะ', job.label) +
          stat('ความคืบหน้า', job.percent + '%') +
          stat('จ่ายแล้ว', cash(order.cost)) +
          hireButton(g, n) +
          (!job.active ? btn('ยกเลิกและรับเงินคืน', 'cancelUpgrade:' + n, false, 'full') : '') +
          row('กลับไปที่ผัง', 'x:plan'),
      ]
    }
    case 'warehouse':
      return [
        'คลังเฟอร์นิเจอร์',
        s.inventory
          .map(
            (v, i) =>
              stat(X.furniture[v.kind], v.hp + '%') +
              pair(
                btn('ซ่อม ' + cash(X.repairPrice(v)), 'x:repair:' + i, v.hp === 100, 'full') +
                  btn('ขาย ' + cash(X.receipt(v)), 'x:sell:' + i, false, 'full'),
              ),
          )
          .join('') || p('ยังไม่มีของเก็บไว้ ของที่ถอดออกจะกลับเข้าคลังเมื่อช่างเสร็จงาน'),
      ]
    case 'ops':
      return ['งานหลังบ้าน', facilities(g)]
    case 'rules':
      return ['นโยบายบริการ', policies(g)]
    case 'network':
      return ['กิจการของฉัน', branches(g)]
    case 'new':
      return [
        'เปิดสาขาใหม่',
        '<input id="branchName" maxlength="24" placeholder="ชื่อสาขา" value="สาขา ' +
          (X.branches(g).length + 1) +
          '">' +
          locationPicker() +
          p('เปิดพร้อมพนักงานต้อนรับ ค่าแรง ' + cash(M.wages[2]) + ' ต่อวัน นาฬิกาเดินพร้อมกันทุกสาขา') +
          btn('ลงทุน ' + cash(E.branch), 'x:newBranch', g.money < E.branch),
      ]
    case 'branch': {
      const b = X.branches(g).find((b) => X.branchId(b) === n)!
      const st = X.state(b)
      return [
        esc(b.name),
        itemBranch(b) +
          (b === g ? row('จัดการสถานะสาขา', 'biz:close') : '') +
          stat('รายรับสะสม', cash(b.all.earn)) +
          stat('ค่าใช้จ่ายสะสม', cash(b.all.spend)) +
          stat('กำไรสุทธิ', cash(b.all.earn - b.all.spend)) +
          stat('จ่ายวันนี้', cash(st.spent)) +
          field('งบต่อวัน · 0 ไม่จำกัด', 'branchBudget', st.budget) +
          btn('บันทึกงบสาขา', 'x:budget:' + n, false, 'full') +
          (b !== g ? btn('สลับไปดูสาขานี้', 'x:view:' + n) : '') +
          (b.absent && !g.company?.journey
            ? row(
                'ให้เจ้าของเดินทางมาที่นี่',
                'x:trip:' + n,
                'ถึงเวลาประมาณ ' + M.timeText((g.time + E.travelMinutes) % 1440),
                E.travelMinutes + ' นาที',
              )
            : ''),
      ]
    }
    case 'trip':
      return [
        'ยืนยันการเดินทาง',
        p(
          'เจ้าของเดินทาง ' +
            E.travelMinutes +
            ' นาที งานเดิมจะส่งต่อให้คนที่ว่างหรือพักไว้ ระหว่างทางยังบริหารทุกสาขาได้',
        ) + btn('ออกเดินทาง', 'x:go:' + n),
      ]
    case 'goals': {
      const active = g.company?.goals ?? [],
        won = g.company?.awards ?? []
      return [
        'ความสำเร็จ',
        stat('ทีมพอใจ', T.satisfaction(g) + '%') +
          stat('คะแนนรีวิวสาขา', g.all.guests ? (s.stars / g.all.guests).toFixed(2) + ' / 5' : '–') +
          p('แตะเพื่อติดตามหลายเป้าหมาย รับเงินและดอกไม้ประดับโรงแรมเมื่อทำสำเร็จ') +
          X.goals(g)
            .map((v, i) =>
              row(
                (active.includes(i) ? '★ ' : '') + v.name,
                (v.value >= v.target ? 'x:claim:' : 'x:goal:') + i,
                M.price(v.value) + ' / ' + M.price(v.target),
                won.includes(i)
                  ? 'รับแล้ว'
                  : v.value >= v.target
                    ? 'รับ ' + cash(v.reward)
                    : active.includes(i)
                      ? 'ติดตามอยู่'
                      : 'ติดตาม',
                won.includes(i),
              ),
            )
            .join(''),
      ]
    }
  }
  return ['โรงแรม', plan(g)]
}

function place(pos: number) {
  const item = draft.items.find((p) => p.pos === pos)
  if (selected < 0) {
    if (item) {
      source = pos
      selected = item.kind
    }
    return
  }
  if (source >= 0) {
    const from = draft.items.find((p) => p.pos === source)!
    if (item) item.pos = source
    from.pos = pos
  } else {
    draft.items = draft.items.filter((p) => p.pos !== pos)
    draft.items.push({ kind: selected, hp: 100, pos })
  }
  selected = -1
  source = -1
}
export function setupDrag(root: HTMLElement, redraw: () => void) {
  let drag: { start: HTMLElement; x: number; y: number; ghost?: HTMLElement } | undefined,
    blockedUntil = 0
  root.addEventListener('pointerdown', (e) => {
    const start = (e.target as Element).closest<HTMLElement>('[data-item],[data-cell]')
    if (!start || !start.querySelector('svg')) return
    drag = { start, x: e.clientX, y: e.clientY }
    start.setPointerCapture(e.pointerId)
  })
  root.addEventListener('pointermove', (e) => {
    if (!drag) return
    if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return
    if (!drag.ghost) {
      drag.ghost = document.createElement('div')
      drag.ghost.className = 'dragArt'
      drag.ghost.appendChild(drag.start.querySelector('svg')!.cloneNode(true))
      document.body.appendChild(drag.ghost)
    }
    drag.ghost.style.left = e.clientX + 'px'
    drag.ghost.style.top = e.clientY + 'px'
  })
  root.addEventListener('pointercancel', () => {
    drag?.ghost?.remove()
    drag = undefined
  })
  root.addEventListener('pointerup', (e) => {
    const d = drag
    drag = undefined
    if (!d?.ghost) return
    d.ghost.remove()
    blockedUntil = performance.now() + 300
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]')
    if (cell) {
      source = Number(d.start.dataset.cell ?? -1)
      selected = source >= 0 ? draft.items.find((p) => p.pos === source)!.kind : Number(d.start.dataset.item)
      place(Number(cell.dataset.cell))
      redraw()
    }
  })
  root.addEventListener(
    'click',
    (e) => {
      if (performance.now() < blockedUntil) e.stopPropagation()
    },
    true,
  )
}
export function act(
  g: Game,
  cmd: string,
  dialog: string,
): { page: string; error?: string; push?: boolean; refresh?: boolean } {
  const [, k, x, y] = cmd.split(':'),
    n = +x,
    i = +y,
    s = X.state(g),
    r = M.getRoom(g, n)
  const nav = (page: string, error = '', push = false) => ({ page, error, push })
  const refresh = () => ({ page: dialog, refresh: true })
  const fail = (err: string) => nav(dialog, err)

  switch (k) {
    case 'edit':
    case 'template': {
      const fixed = r && r.layout?.type !== 6
      const wide = fixed ? (r.layout?.wide ?? n === 201) : false
      draft = structuredClone(k === 'template' ? s.plans[i] : i === -1 ? r.layout! : X.preset(i, wide))
      if ((fixed && draft.wide !== wide) || (!fixed && !X.vacant(g, n, draft.wide)))
        return fail('แบบนี้ไม่พอดีกับพื้นที่')
      selected = source = -1
      return nav('x:editor:' + n, '', true)
    }
    case 'size':
      {
        const oldCols = draft.wide ? 6 : 4,
          cols = draft.wide ? 4 : 6
        if (draft.items.length > cols * 3) return fail('เก็บของบางชิ้นก่อนลดขนาดห้อง')
        draft.wide = !draft.wide
        const seen = new Set<number>()
        for (const p of draft.items) {
          let next = Math.floor(p.pos / oldCols) * cols + Math.min(cols - 1, p.pos % oldCols)
          while (seen.has(next)) next = (next + 1) % (cols * 3)
          p.pos = next
          seen.add(next)
        }
      }
      source = selected = -1
      return refresh()
    case 'pick':
      source = -1
      selected = n
      return refresh()
    case 'cell':
      place(n)
      return refresh()
    case 'remove':
      draft.items = draft.items.filter((p) => p.pos !== source)
      selected = source = -1
      return refresh()
    case 'auto':
      draft = X.preset(draft.type, draft.wide)
      selected = source = -1
      return refresh()
    case 'savePlan':
      s.plans.push(structuredClone(draft))
      M.note(g, 'บันทึกแบบห้องแล้ว')
      return nav(dialog)
    case 'empty':
      draft = X.emptyLayout()
      return nav('x:preview:' + n, '', true)
    case 'order': {
      const error = X.order(g, n, draft)
      if (!error) {
        focusFloor(g, floor(n))
        M.note(g, 'เพิ่มคิวก่อสร้างแล้ว')
      }
      return nav('', error)
    }
    case 'bulk':
      return nav(
        'x:plan',
        X.setRates(
          g,
          n,
          read('multiRate'),
          i,
          (document.getElementById('overwrite') as HTMLInputElement).checked,
        ),
      )
    case 'hire':
      return nav('', X.hireCrew(g, n))
    case 'fix':
      return nav('', X.fix(g, n, i))
    case 'repair':
    case 'sell':
      return nav('x:warehouse', X.warehouse(g, n, k === 'sell'))
    case 'research': {
      const cost = n ? E.tools : E.purchasingSystem
      if (g.money < cost) return fail('เงินยังไม่พอ')
      if (n ? s.tools : s.system) return fail('มีแล้ว')
      if (n) s.tools = true
      else s.system = true
      M.money(g, n ? 'ซื้อเครื่องมือช่าง' : 'ระบบจัดซื้อ', -cost)
      return nav('x:ops')
    }
    case 'toggle': {
      const field = (['autoBuy', 'autoWash', 'autoRepair'] as const)[n]
      s[field] = !s[field]
      return nav('x:ops')
    }
    case 'wash':
      return nav('x:ops', X.wash(g, n ? Math.min(service.washLoad, g.dirty) : g.dirty, !!n))
    case 'saveOps': {
      const [reorder, fill, reserve, threshold, ...limits] = [
        'reorder',
        'fillKits',
        'reserve',
        'threshold',
        'limit0',
        'limit1',
        'limit2',
      ].map(read)
      if (![reorder, fill, reserve, threshold, ...limits].every(Number.isInteger) || fill <= reorder)
        return fail('กรอกตัวเลขให้ครบและเติมให้สูงกว่าจุดสั่งซื้อ')
      Object.assign(s, { reorder, fill, reserve, threshold, limits, blocked: [] })
      T.manageXP(g)
      return nav('manage')
    }
    case 'cycle': {
      const field = x as 'night' | 'wake' | 'fullPolicy'
      s[field] = (s[field] + 1) % 3
      if (field === 'night' && s.night === 1)
        g.nextWalk = Math.min(g.nextWalk, g.time + guestData.arrivals.nightFirst)
      return nav('x:rules')
    }
    case 'alert':
      s.alerts[n] = (s.alerts[n] + 1) % 3
      return nav('x:rules')
    case 'hours': {
      const a = read('nightFrom'),
        b = read('nightUntil')
      if (!Number.isInteger(a + b) || a === b) return fail('เลือกชั่วโมงที่ต่างกัน 0–23')
      s.shiftStart = a
      s.shiftEnd = b
      return nav('x:rules')
    }
    case 'newBranch':
      return nav(
        'x:network',
        X.openBranch(g, (document.getElementById('branchName') as HTMLInputElement).value, read('location')),
      )
    case 'budget': {
      const b = X.branches(g).find((b) => X.branchId(b) === n)!,
        value = read('branchBudget')
      if (!Number.isInteger(value)) return fail('กรอกงบอย่างน้อย 0 บาท')
      X.state(b).budget = value
      T.manageXP(g)
      return nav('x:network')
    }
    case 'view':
      return nav('', X.switchView(g, n))
    case 'go':
      return nav('', X.travel(g, n))
    case 'goal': {
      const c: X.Company = (g.company ??= { others: [], goals: [], awards: [] })
      if (c.goals.includes(n)) c.goals = c.goals.filter((v) => v !== n)
      else c.goals.push(n)
      return nav('x:goals')
    }
    case 'claim':
      return nav('x:goals', X.award(g, n))
    default:
      return nav(cmd, '', true)
  }
}
