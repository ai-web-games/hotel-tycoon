import type { Game, Room } from './game'
import * as M from './game'
import * as X from './world'
import * as P from './plot'
import { furnitureArt } from './art'
import grid from '../data/building.json'
import { economy } from './data'
import { closed } from './business'

const cash = (n: number) => '฿' + M.price(n)
const button = (label: string, cmd: string, off = false, cls = '') =>
  '<button class="' + cls + '" data-act="' + cmd + '" ' + (off ? 'disabled' : '') + '>' + label + '</button>'
const thumb = (k: number) => '<svg viewBox="0 0 42 42" aria-hidden="true">' + furnitureArt(k) + '</svg>'
const sizes = ['', 'เล็ก', 'กลาง', 'ใหญ่', '', 'สวีท']
const plan = (g: Game, f: number) => g.rooms.filter((r) => P.level(r.no) === f)
function strip(g: Game, f: number, selected?: X.Layout) {
  let out = '<div class="floorSlots">'
  const rooms = plan(g, f)
  for (let slot = 1; slot <= grid.cells; slot++) {
    const r = rooms.find((r) => P.slab(r)?.slot === slot && P.slab(r)?.type !== 6)
    const preview = selected?.slot === slot
    const width = preview ? selected!.span! : r ? P.slab(r)!.span! : 1
    const text = preview ? 'ห้องใหม่' : r ? r.no + '' : '＋'
    out +=
      '<button style="grid-column:span ' +
      width +
      '" ' +
      (selected ? 'disabled' : 'data-act="' + (r ? 'room:' + r.no : 'space:place:' + f + ':' + slot) + '"') +
      ' class="' +
      (preview ? 'picked' : r ? 'built' : '') +
      '">' +
      text +
      '</button>'
    slot += width - 1
  }
  return out + '</div>'
}
function overview(g: Game) {
  const state = X.state(g),
    next = state.floor + 1
  const open = next <= M.maxFloor && !g.rooms.some((r) => r.build?.floor)
  let out = '<p>แตะ + เพื่อเลือกขนาดห้อง · ' + cash(g.money) + '</p>'
  if (open)
    out +=
      '<div class="spacePair">' +
      button('ซื้อชั้นเปล่า · ' + cash(economy.floor), 'space:floor:' + next) +
      button('สร้างห้องชั้นใหม่', 'space:place:' + next + ':1') +
      '</div>'
  if (g.renovations.length)
    out += button('คิวช่าง · ' + g.renovations.length + ' งาน', 'upgrades', false, 'full')
  for (let f = state.floor + (g.rooms.some((r) => r.build?.floor) ? 1 : 0); f >= 2; f--)
    out += '<h3>ชั้น ' + f + '</h3>' + strip(g, f)
  return out + button('คลังเฟอร์นิเจอร์ · ' + state.inventory.length + ' ชิ้น', 'x:warehouse', false, 'full')
}
let draft: X.Layout,
  number = 0,
  branch = '',
  newRoom = false
const id = (g: Game) => g.uid + '-' + X.branchId(g)
const picture = (l: X.Layout) =>
  '<div class="miniRoom">' + l.items.map((p) => thumb(p.kind)).join('') + '</div>'
function editor(g: Game) {
  const old = M.getRoom(g, number)
  const q = X.quote(g, number, draft)
  const quick = P.lightEdit(old, draft)
  const want = X.layoutCapacity(draft)
  const templates = X.state(g).plans
  const added = draft.items.filter(
    (it, i) =>
      draft.items.slice(0, i + 1).filter((p) => p.kind === it.kind).length >
      (old?.layout?.items.filter((p) => p.kind === it.kind).length ?? 0),
  )
  const changed = !!old?.layout && old.layout.type !== draft.type
  const pending =
    !!old?.layout && old.layout.type !== 6 && added.some((p) => !grid.small.includes(p.kind)) && !changed
  const nothing =
    old?.layout &&
    old.layout.type === draft.type &&
    old.layout.items
      .map((p) => p.kind)
      .sort()
      .join(',') ===
      draft.items
        .map((p) => p.kind)
        .sort()
        .join(',')
  const newPrice = old && old.layout?.type !== 6 ? cash(X.estimate(old, g)) + ' → ' : ''
  let out =
    '<div class="spaceEditor"><p>' +
    sizes[draft.span!] +
    ' · ' +
    draft.span +
    ' ช่อง · พักได้ ' +
    want +
    ' / ' +
    grid.beds[draft.span!] +
    ' คน</p>'
  if (newRoom) out += strip(g, P.level(number), draft)
  out +=
    '<div class="types">' +
    X.categories
      .slice(0, 3)
      .map((name, k) => button(name, 'space:type:' + k, false, draft.type === k ? 'picked' : ''))
      .join('') +
    '</div>'
  out += picture(draft)
  out +=
    '<div class="estimate"><b>ประเมิน ' +
    newPrice +
    cash(q.estimated) +
    '/คืน</b><br>ใช้ของเดิม ' +
    q.used.length +
    ' ชิ้น · ซื้อ ' +
    cash(q.shopping) +
    ' · งานช่าง ' +
    cash(q.construction) +
    (quick ? '' : '<br>ช่างทำงาน ' + M.contractorHours + ' · งานค้างทำต่อวันถัดไป') +
    '</div>'
  out += button(
    (quick ? 'ติดตั้งทันที' : old?.stay ? 'รอเช็กเอาต์แล้วติดตั้ง' : 'ยืนยันเข้าคิวช่าง') +
      ' · ' +
      cash(q.cost),
    'space:confirm',
    !!nothing || q.cost > g.money || !want,
    'primary',
  )
  if (!want || q.cost > g.money)
    out += '<p>' + (!want ? 'เพิ่มเตียงก่อนเปิดห้อง' : 'เงินยังขาด ' + cash(q.cost - g.money)) + '</p>'
  if (pending && added.some((p) => grid.small.includes(p.kind)))
    out += '<p>ของเล็กติดตั้งทันที ของใหญ่รอทีมช่าง</p>'
  out +=
    '<div class="shopGrid">' +
    X.furniture
      .map((name, k) => {
        if (k === 7) return ''
        const count = draft.items.filter((p) => p.kind === k).length
        const stock = X.state(g).inventory.filter(
          (p) => p.kind === k && p.hp >= X.minCondition[draft.type],
        ).length
        return (
          '<div>' +
          button(
            thumb(k) +
              '<b>' +
              name +
              '</b><small>' +
              cash(X.prices[k]) +
              (stock ? ' · คลัง ' + stock : '') +
              '</small>',
            'space:add:' + k,
            draft.items.length >= X.cells(draft),
          ) +
          '<div>' +
          button('−', 'space:minus:' + k, !count) +
          '<b>' +
          count +
          '</b>' +
          button('+', 'space:add:' + k, draft.items.length >= X.cells(draft)) +
          '</div></div>'
        )
      })
      .join('') +
    '</div>'
  out += button('บันทึกแบบห้อง', 'space:save', !want, 'full')
  templates.forEach((l, i) => {
    if (l.span === draft.span)
      out += button(
        'ใช้แบบ ' + (i + 1) + ' · ' + X.categories[l.type] + ' · ' + l.items.length + ' ชิ้น',
        'space:load:' + i,
        false,
        'full',
      )
  })
  return out + '</div>'
}
export function panel(g: Game, cmd: string): [string, string] {
  const [, k, a, b] = cmd.split(':'),
    f = +a
  if (k === 'place')
    return [
      'ชั้น ' + a + ' · ช่อง ' + b,
      '<p>เลือกขนาดห้อง · ใช้พื้นที่ติดกันทางขวา</p>' +
        strip(g, f) +
        grid.widths
          .map((w) => {
            const ok = P.fits(g, f, +b, w)
            return button(
              sizes[w] + ' · ' + w + ' ช่อง · ' + (ok ? 'สูงสุด ' + grid.beds[w] + ' คน' : 'ที่ว่างไม่พอ'),
              'space:size:' + f + ':' + b + ':' + w,
              !ok,
              'full',
            )
          })
          .join(''),
    ]
  if (k === 'floor')
    return [
      'ต่อชั้น ' + f,
      '<p>ชั้นเปล่า 5 ช่อง พร้อมบันได</p>' +
        button(
          'ยืนยันซื้อชั้น · ' + cash(economy.floor),
          'space:slab:' + f,
          g.money < economy.floor,
          'primary',
        ),
    ]
  if (k === 'edit' && draft && branch === id(g)) return ['แต่งห้อง ' + number, editor(g)]
  return ['ผังโรงแรม · 5 ช่อง', overview(g)]
}
function assignPositions(l: X.Layout) {
  l.items.forEach((it, i) => (it.pos = i))
}
function orderDraft(g: Game) {
  const r = M.getRoom(g, number)
  const original = r?.layout
  if (!original || original.type !== draft.type || P.lightEdit(r, draft)) return X.order(g, number, draft)
  // Carry small decorations into the visible room immediately. Reserve the
  // rest as a separate work order so cancelling it refunds only pending work.
  const light = (p: X.Piece) => grid.small.includes(p.kind)
  const interim = {
    ...original,
    items: [...original.items.filter((p) => !light(p)), ...draft.items.filter(light)].map((it) => ({
      ...it,
    })),
  }
  if (interim.items.length > X.cells(interim)) return 'เก็บของชิ้นใหญ่ออกให้เรียบร้อยก่อน'
  assignPositions(interim)
  const snapshot = {
    layout: r.layout,
    inventory: X.state(g).inventory,
    money: g.money,
    daily: { ...g.daily },
    all: { ...g.all },
    log: [...g.log],
    spent: X.state(g).spent,
    rate: r.rate,
  }
  if (
    original.items
      .filter(light)
      .map((p) => p.kind)
      .join() !==
    draft.items
      .filter(light)
      .map((p) => p.kind)
      .join()
  ) {
    const err = X.order(g, number, interim)
    if (err) return err
  }
  const error = X.order(g, number, draft)
  if (error) {
    r.layout = snapshot.layout
    r.rate = snapshot.rate
    X.state(g).inventory = snapshot.inventory
    X.state(g).spent = snapshot.spent
    g.money = snapshot.money
    g.daily = snapshot.daily
    g.all = snapshot.all
    g.log = snapshot.log
  }
  return error
}
export function act(g: Game, cmd: string): { page?: string; error?: string; refresh?: boolean } {
  const [, k, a, b, c] = cmd.split(':'),
    f = +a
  const error = 'พื้นที่นี้ยังไม่พร้อม'
  if (k === 'plan' || k === 'floor' || k === 'place') return { page: cmd }
  if (closed(g)) return { error: 'สาขานี้ปิดอยู่' }
  if (k === 'slab') return { error: X.order(g, f * 100 + 1, X.emptyLayout()) }
  if (k === 'size' || k === 'decorate') {
    branch = id(g)
    newRoom = k === 'size'
    if (newRoom) {
      if (!P.fits(g, f, +b, +c)) return { error }
      number = P.roomNo(g, f)
      draft = { ...X.preset(0, +c >= 3), span: +c, slot: +b }
    } else {
      const r = M.getRoom(g, f)
      if (!r || r.build || !r.layout) return { error }
      number = f
      draft = structuredClone(r.layout)
    }
    return { page: 'space:edit' }
  }
  if (!draft || id(g) !== branch) return { error }
  if (k === 'type') draft = { ...X.preset(f, draft.wide), slot: draft.slot, span: draft.span }
  if (k === 'add' && draft.items.length < X.cells(draft)) draft.items.push({ kind: f, hp: 100, pos: 0 })
  if (k === 'minus') {
    const index = draft.items.map((p) => p.kind).lastIndexOf(f)
    if (index >= 0) draft.items.splice(index, 1)
  }
  if (k === 'load') draft = { ...structuredClone(X.state(g).plans[f]), slot: draft.slot }
  if (k === 'save') {
    X.state(g).plans.push(structuredClone(draft))
    M.note(g, 'บันทึกแบบห้องแล้ว')
  }
  if (k === 'confirm') {
    const err = orderDraft(g)
    if (!err) M.note(g, M.getRoom(g, number).build ? 'เพิ่มงานในคิวช่างแล้ว' : 'ติดตั้งแล้ว')
    return { error: err }
  }
  assignPositions(draft)
  return { page: 'space:edit', refresh: true }
}
