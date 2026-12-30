import { paint, type Layer } from './layers'
import * as Street from './street'
import * as Terrace from './terrace'
import { dialogue, type Pair } from './dialogue'
import * as M from './game'
import type { Game, Room } from './game'
import * as Art from './art'
import * as X from './world'
import * as T from './team'
import * as Grounds from './grounds'
import * as P from './plot'
import * as Lift from './lift'
import grid from '../data/building.json'

const id = (s: string) => document.getElementById(s)!
const group = (x: number, y: number, art: string, scale = 1) =>
  '<g transform="translate(' + x + ' ' + y + ') scale(' + scale + ')">' + art + '</g>'
const rect = (x: number, y: number, w: number, h: number, c: string, r = 0) =>
  '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + c + '"/>'
const txt = (x: number, y: number, s: string, color = '#fff8db', size = 13) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" fill="' +
  color +
  '" font-size="' +
  size +
  '" font-weight="800" text-anchor="middle">' +
  s +
  '</text>'
const hit = (act: string, label: string, x: number, y: number, w: number, h: number, art = '') =>
  '<g role="button" tabindex="0" aria-label="' +
  label +
  '" data-act="' +
  act +
  '">' +
  art +
  rect(x, y, w, h, 'transparent') +
  '</g>'
const artwork = new Map<string, string>()
function sprite(face: number, role: number, mode: string, child = false, bag = false) {
  const key = [face, role, mode, child, bag].join(',')
  let value = artwork.get(key)
  if (!value) artwork.set(key, (value = Art.person(face, role, mode, bag, child)))
  return value
}
const cell = Lift.cellWidth
const edge = 376
function visualBounds(r: Room) {
  const b = P.bounds(r)
  return { x: Lift.project([b.x, b.y])[0], width: (b.width * cell) / 48 }
}
function entry(g: Game, y: number, floor: number, roof = false) {
  const lift = Grounds.liftLevel(g)
  const stair =
    '<g class="stair-door">' +
    rect(0, 0, 24, 50, '#75432d', 3) +
    rect(2, 3, 20, 47, '#e39c57', 2) +
    rect(4, 5, 16, 45, '#965631') +
    rect(6, 8, 12, 14, '#623d31', 1) +
    rect(6, 25, 12, 21, '#80472c', 1) +
    rect(16, 25, 3, 3, '#ffd87d', 1) +
    '<path d="M4 -6h5v-4h5v-4h5" fill="none" stroke="#ffebc4" stroke-width="2"/>' +
    '</g>'
  const elevator =
    '<g class="lift-door">' +
    rect(0, 0, 24, 50, '#194d4e', 3) +
    rect(2, 3, 20, 47, '#8ec9c3') +
    rect(3, 4, 7, 46, '#b7e4d4') +
    rect(12, 3, 1, 47, '#276469') +
    '<path d="M4 -11l4-5 4 5z M12 -10h8l-4 5z" fill="#ffdb84"/></g>'
  const art =
    rect(0, roof ? -74 : -118, 56, 118 + (roof ? -44 : 0), roof ? '#d1874b' : '#eac08c', roof ? 5 : 0) +
    (roof ? rect(-1, -76, 58, 5, '#75432d', 2) : '') +
    rect(53, roof ? -72 : -118, 3, roof ? 72 : 118, '#985735') +
    (roof ? '' : rect(8, -102, 38, 21, '#ad7048', 8) + txt(27, -87, 'ชั้น ' + floor, '#fff5d9', 12)) +
    rect(2, -70, lift ? 50 : 24, 20, '#245b55', 4) +
    group(2, -51, stair) +
    (lift
      ? group(28, -51, elevator)
      : '<path d="M38 -15q-11 -7 -8 -19 9 4 9 12q0 -16 6 -17 4 10 -3 21l9 -9q1 10 -11 14Z" fill="#327456"/>' +
        rect(33, -15, 15, 13, '#b75b34', 3) +
        rect(31, -16, 19, 4, '#ffcd75', 2))
  return group(
    320,
    y,
    hit('grounds:lift', lift ? 'ลิฟต์และบันได' : 'บันได · ติดตั้งลิฟต์', 0, -73, 55, 72, art),
  )
}
function decor(room: Room) {
  const b = visualBounds(room),
    l = room.layout,
    w = b.width
  if (!l || l.type === 6) return ''
  const beds = l.items.filter((it) => it.kind < 2)
  const kinds = new Set(l.items.map((it) => it.kind))
  const compact = w < 92
  const tv = kinds.has(8),
    ac = kinds.has(9)
  const windowWidth = compact ? 26 : Math.min(40, w - 65)
  let out = compact && (tv || ac) ? '' : Art.windowPane((w - windowWidth) / 2, -69, windowWidth, 44)
  if (ac)
    out += group(
      compact ? 9 : 5,
      compact ? -64 : -68,
      Art.airConditioner(),
      compact ? 0.72 : Math.min(1, (w - 8 - windowWidth) / 84),
    )
  if (tv) {
    const scale = compact ? 0.6 : Math.min(0.96, (w - 8 - windowWidth) / 84)
    out += group(
      compact ? (w - 42 * scale) / 2 : w - 5 - 42 * scale,
      compact ? -51 : -73,
      Art.furnitureArt(8),
      scale,
    )
  }
  // Keep the bed footprint independent of accessories and wall-mounted items.
  const pitch = (w - 7) / Math.max(1, beds.length)
  const size = Math.min(1, pitch / 113)
  beds.forEach((bed, n) => {
    out +=
      '<g class="room-bed">' +
      Art.bed(
        3.5 + pitch * n + (pitch - 113 * size) / 2 + 17 * size,
        -7,
        size,
        bed.kind === 0 ? '#eeaa67' : '#4b9f95',
      ) +
      '</g>'
  })
  const items = Array.from(kinds).filter((k) => k >= 2 && k < 8)
  const step = compact ? 13 : 16,
    limit = Math.floor((w - 7) / step)
  const visible = items.slice(0, limit)
  if (visible.length) {
    let icons = ''
    visible.forEach((k, n) => {
      const x = n * step
      icons += rect(x, 0, step - 1, step - 1, '#fff4d8', 4)
      if (n === limit - 1 && items.length > limit)
        icons += txt(x + step / 2, 9, '+' + (items.length - limit + 1), '#255c58', 8)
      else icons += group(x + 0.5, 0.5, Art.furnitureArt(k), (step - 2) / 42)
    })
    out +=
      '<g class="room-icons">' + group((w - visible.length * step) / 2, compact ? -80 : -91, icons) + '</g>'
  }
  return out
}
function floor(g: Game, f: number) {
  const y = P.baseline(f)
  let base =
    rect(15, y - 118, edge - 15, 123, 'url(#wall)') +
    rect(15, y - 16, edge - 15, 18, 'url(#plank)') +
    rect(13, y - 120, 7, 128, '#834529') +
    entry(g, y, f)
  if (f === 1) return base + Art.lobby() + Art.crossbar(461, edge)
  const rooms = g.rooms.filter((r) => P.level(r.no) === f && P.slab(r)?.type !== 6)
  for (const r of rooms) {
    const { x, width } = visualBounds(r)
    base += group(
      x,
      y,
      decor(r) +
        rect(0, -118, 3, 121, '#a1562b') +
        rect(width - 3, -118, 3, 121, '#8b4d2b') +
        '<g id="stay' +
        r.no +
        '"></g>' +
        hit('room:' + r.no, 'ห้อง ' + r.no, 0, -117, width, 118),
    )
  }
  for (let slot = 1; slot <= grid.cells; slot++)
    if (P.fits(g, f, slot, 1)) {
      const x = 20 + (slot - 1) * cell
      base += hit(
        'space:place:' + f + ':' + slot,
        'สร้างห้องชั้น ' + f + ' ช่อง ' + slot,
        x,
        y - 116,
        cell,
        114,
        rect(x + 3, y - 106, cell - 6, 91, '#a6794933', 7) +
          '<rect x="' +
          (x + 4) +
          '" y="' +
          (y - 105) +
          '" width="' +
          (cell - 8) +
          '" height="89" rx="7" fill="none" stroke="#a5764b" stroke-width="1.5" stroke-dasharray="4 4"/>' +
          txt(x + cell / 2, y - 53, '＋', '#95603c', 23),
      )
    }
  return base + Art.crossbar(y, edge)
}
const ground = 548
let lastShape = '',
  viewId = '',
  top = 3,
  x = 0,
  bottom = ground,
  z = 1,
  camera = '',
  lastZone = 0
const pointers = new Map<number, [number, number]>()
let moved = false
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const zoneNames = ['บริการฝั่งซ้าย', 'ตึกหลัก', 'บริการฝั่งขวา']
const viewHeight = () => ground + 15
export const zoomPercent = () => Math.round(z * 100)
export function adjustZoom(step: number) {
  if (step) zoom(z + step * 0.25)
  else focusZone(lastZone)
}
function view() {
  const w = 390 / z,
    limit = 390 * 1.5 - w / 2
  x = clamp(x, -limit, limit)
  const zone = x > 195 ? 1 : x < -195 ? -1 : 0
  if (zone !== 0 && lastZone !== zone) bottom = ground
  lastZone = zone
  const h = viewHeight() / z
  bottom = clamp(bottom, h + (zone === 0 ? -15 - (top - 3) * 128 : 30), ground)
  const box = [195 + x - w / 2, bottom - h, w, h].join(' ')
  if (camera !== box) {
    id('campus').setAttribute('viewBox', box)
    camera = box
    id('centreName').textContent = zoneNames[zone + 1]
  }
}
function zoom(v: number, cx = 0.5, cy = 0.5) {
  const before = z
  z = clamp(v, 1, 2.6)
  x += (cx - 0.5) * 390 * (1 / before - 1 / z)
  bottom += (cy - 1) * viewHeight() * (1 / before - 1 / z)
  view()
}
export function focusZone(zone: number) {
  x = 390 * zone
  bottom = ground
  z = 1
  view()
}
export function mount(root: HTMLElement, game: () => Game) {
  root.insertAdjacentHTML(
    'beforeend',
    '<div class="mapTools"><button data-pan="-1" aria-label="พื้นที่ก่อนหน้า"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13 4 7 10 13 16"/></svg></button><button data-act="zones" id="centreName" aria-label="เลือกพื้นที่และปรับซูม">ตึกหลัก</button><button data-pan="1" aria-label="พื้นที่ถัดไป"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6"/></svg></button></div><svg id="campus" preserveAspectRatio="none" aria-label="ผังโรงแรม"><g id="west" class="grounds-yard" transform="translate(-390 0)"></g><g id="east" class="grounds-yard" transform="translate(390 0)"></g>' +
      Street.road +
      '<g id="hotelBlock"><g id="structure"></g><g id="motion"></g><g id="reception"></g><g id="front"></g></g><g id="traffic" pointer-events="none"></g></svg>',
  )
  const el = id('campus')
  root.querySelector('.mapTools')!.addEventListener('click', (e) => {
    const dir = (e.target as HTMLElement).closest('button')?.dataset.pan
    if (!dir) return
    focusZone(((lastZone + Number(dir) + 4) % 3) - 1)
    render(game())
  })
  const coordinates = () => {
    const [a, b = a] = Array.from(pointers.values())
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]
  }
  let dragOrigin = 0,
    swipe = false
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    moved = pointers.size > 0
    swipe = !moved && z === 1
    dragOrigin = lastZone * 390
    pointers.set(e.pointerId, [e.clientX, e.clientY])
  })
  // Scroll only the visible scene during a gesture, including when game time is held.
  let redraw = 0
  const paint = () => {
    if (redraw) return
    redraw = requestAnimationFrame(() => {
      redraw = 0
      if (game().growth) render(game())
    })
  }
  el.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const threshold = e.pointerType === 'touch' ? 10 : 6
    if (!moved && Math.hypot(p[0] - e.clientX, p[1] - e.clientY) < threshold) return
    if (!el.hasPointerCapture(e.pointerId) && e.buttons) el.setPointerCapture(e.pointerId)
    moved = true
    const [px, py, d] = coordinates()
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    const [nx, ny, nd] = coordinates(),
      r = el.getBoundingClientRect()
    x -= ((nx - px) * 390) / r.width / z
    bottom -= ((ny - py) * viewHeight()) / r.height / z
    if (d && nd) zoom((z * nd) / d, (nx - r.x) / r.width, (ny - r.y) / r.height)
    else view()
    paint()
  })
  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId)
    if (!pointers.size && moved && z === 1) {
      const dx = x - dragOrigin
      x =
        swipe && Math.abs(dx) >= 40 && e.type === 'pointerup'
          ? dragOrigin + Math.sign(dx) * 390
          : Math.round(x / 390) * 390
      view()
      render(game())
    }
  }
  el.addEventListener('pointerup', release)
  el.addEventListener('pointercancel', release)
  el.addEventListener(
    'click',
    (e) => {
      if (moved) {
        e.stopPropagation()
        e.preventDefault()
        moved = false
      }
    },
    true,
  )
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      moved = false
      ;(e.target as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true }))
    }
  })
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey)
        zoom(z * Math.exp(-e.deltaY * 0.004), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
      else {
        bottom += (e.deltaY * 0.55) / z
        x += (e.shiftKey ? e.deltaY : e.deltaX) / z
        view()
      }
      paint()
    },
    { passive: false },
  )
  focusZone(0)
}
const cache = new WeakMap<HTMLElement, string>()
function html(el: HTMLElement, value: string) {
  if (cache.get(el) !== value) {
    el.innerHTML = value
    cache.set(el, value)
  }
}
function drawSides(g: Game) {
  const left = 195 + x - 195 / z
  const right = 195 + x + 195 / z
  if (left < 0) paint(id('west'), Grounds.sideParts(g, 'left'))
  if (right > 390) paint(id('east'), Grounds.sideParts(g, 'right'))
  return right > 0 && left < 390
}
function structure(g: Game) {
  top = Terrace.floor(g) - 1
  const lift = Grounds.liftLevel(g)
  const shape =
    viewId +
    '|' +
    lift +
    '|' +
    g.computer +
    '|' +
    g.rooms
      .map((r) =>
        [
          r.no,
          r.build?.cost,
          r.layout?.type,
          P.slab(r)?.slot,
          P.slab(r)?.span,
          r.layout?.items.map((i) => i.kind),
        ].join(),
      )
      .join('|')
  if (shape === lastShape) return
  lastShape = shape
  const dy = -(top - 3) * 128
  const floors: Layer[] = []
  for (let f = 1; f <= top; f++) floors.push({ key: 'floor-' + f, art: floor(g, f) })
  const out = group(
    0,
    dy - 14,
    Art.crossbar(91, edge) +
      Art.terrace(320) +
      hit(
        'terrace',
        'ดาดฟ้า · กิจกรรมแขก',
        14,
        18,
        305,
        73,
        rect(16, 25, 63, 21, '#135955', 8) + txt(47, 40, 'ดาดฟ้า ›', '#fff4d6', 12),
      ) +
      entry(g, 91, top + 1, true),
  )
  floors.push({ key: 'exterior', art: out })
  paint(id('structure'), floors)
  html(
    id('reception'),
    hit(
      'service',
      'เคาน์เตอร์',
      165,
      411,
      119,
      52,
      Art.counter.replace('id="pc"', 'style="display:' + (g.computer ? 'inline' : 'none') + '"'),
    ) +
      hit('lounge', 'ห้องรับรอง', 70, 400, 92, 65) +
      (g.computer ? hit('booking', 'ปฏิทินการจอง', 226, 381, 47, 44) : ''),
  )
  view()
}
function roomLayers(g: Game, r: Room, pairs: Pair[]) {
  const { width: w } = visualBounds(r),
    state = M.roomScene(g, r)
  const v = r.stay
  const parts: Layer[] = []
  let out = ''
  const who = state.present
  const speakers: M.Point[] = []
  if (v && state.pose !== 'sleep')
    who.forEach((n, k) => {
      const a = state.routines.find((rt) => rt.member === n)
      const u = (k + 0.5) / who.length,
        walk = a?.activity === 'walk'
      const pos = clamp(u * w + (a ? Math.sin(a.x * 0.08) * Math.min(12, w / who.length / 4) : 0), 11, w - 11)
      if (who.length >= 2 && k < 2) speakers.push([visualBounds(r).x + pos, P.baseline(P.level(r.no))])
      const face = (v.face + n) % M.names.length
      const key = 'member-' + n
      parts.push(
        figure(
          key,
          pos,
          -3,
          sprite(face, -1, walk ? 'walking' : (a?.activity ?? ''), n > 1),
          a?.dir ?? 1,
          0.66,
        ),
      )
    })
  if (v && speakers.length === 2 && state.lit && w >= 2 * cell)
    pairs.push({
      topic: 'guests',
      seed: v.id,
      since: (v.checkedInAt ?? 0) + (v.id % 23),
      speakers: [speakers[0], speakers[1]],
    })
  if (!state.lit && (M.isNight(g) || r.light === 'off' || state.pose === 'sleep'))
    out += rect(1, -117, w - 1, 118, state.pose === 'sleep' ? '#102546cd' : '#102546a8')
  const job = M.renovation(g, r.no)
  const stateText = M.status(g, r)
  const [caption, color] = v
    ? [
        state.pose === 'sleep' ? 'หลับ' : g.deck?.visit?.room === r.no && !who.length ? 'ดาดฟ้า' : 'มีแขก',
        '#305886',
      ]
    : stateText === 'กำลังทำความสะอาด'
      ? ['กำลังเก็บ', '#6d4893']
      : stateText === 'รอเก็บ'
        ? ['รอเก็บ', '#a84513']
        : stateText === 'กำลังซ่อม'
          ? ['ซ่อม', '#814425']
          : job
            ? [job.working ? 'ช่าง ' + job.percent + '%' : 'รอช่าง', '#814425']
            : stateText === 'ว่าง'
              ? ['ว่าง', '#08635a']
              : [
                  stateText === 'รอเช็กอิน'
                    ? 'เช็กอิน'
                    : stateText === 'เจ้าของพัก'
                      ? 'เจ้าของ'
                      : stateText === 'จองแล้ว'
                        ? 'จองแล้ว'
                        : 'ใช้งาน',
                  '#585254',
                ]
  const compact = w < 92
  const width = Math.min(w - 7, 106)
  const plate = rect((w - width) / 2, -116, width, compact ? 34 : 23, color, 7)
  const number = txt(compact ? w / 2 : (w - width) / 2 + 21, -100, String(r.no), '#fffaf0', 14)
  const tag = txt(compact ? w / 2 : w / 2 + 19, compact ? -86 : -100, caption, '#fffaf0', compact ? 10.5 : 12)
  out += plate + number + tag
  const button = id('stay' + r.no).nextElementSibling
  const label = 'ห้อง ' + r.no + ' · ' + (v ? 'มีแขก · ' : '') + stateText
  if (button && button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label)
  parts.push({ key: 'room-status', art: out })
  return parts
}
function figure(key: string, x: number, y: number, art: string, dir = 1, scale = 0.72): Layer {
  return { key, art, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${dir * scale} ${scale})` }
}
export function render(g: Game) {
  const key = g.uid + '-' + X.branchId(g)
  if (viewId !== key) {
    viewId = key
    focusZone(0)
  }
  structure(g)
  const count = g.guests.filter((v) => !M.guestJob(g, v)).length + M.stock(g).alerts.length
  const dot = count ? String(count) : ''
  if (id('dot').textContent !== dot) id('dot').textContent = dot
  paint(id('traffic'), Street.traffic(g))
  if (!drawSides(g)) return
  const pairs: Pair[] = [],
    team: M.Point[] = []
  const rear: Layer[] = [],
    front: Layer[] = []
  const full = M.availability(g).full
  for (const r of g.rooms) {
    if (P.slab(r)?.type === 6) continue
    const bottomY = P.baseline(P.level(r.no))
    if (bottomY >= bottom - viewHeight() / z - 6 && bottomY - 120 <= bottom) {
      const { x: left, width } = visualBounds(r)
      if (left + width >= 195 + x - 195 / z && left <= 195 + x + 195 / z)
        paint(id('stay' + r.no), roomLayers(g, r, pairs))
    }
    if (r.stay && M.trip(g, r)?.traveling)
      for (let i = 0; i < M.partySize(r.stay); i++) {
        const travel = M.trip(g, r, i)
        if (travel?.point && !Grounds.away(g, r.no, i))
          front.push(
            figure(
              'guest-' + r.stay.id + '-' + i,
              ...Lift.project(travel.point),
              sprite((r.stay.face + i) % M.names.length, -1, 'walking', i > 1, i === 0),
              travel.dir,
              0.69,
            ),
          )
      }
  }
  const cover = Grounds.coverage(g)
  for (const a of g.actors) {
    if (
      (!a.role && g.absent) ||
      M.behindBuilding(a) ||
      Lift.inTransit(a) ||
      cover.includes(M.workerId(a)) ||
      (a.role && !T.onDuty(g, a) && !T.resting(g, a)) ||
      ((a.current?.privateRest || (a.current?.kind === 'rest' && a.current.room)) && !a.path.length)
    )
      continue
    const [px, py] = a.xy
    const desk = py === 461 && px > 169 && px < 282 && !a.path.length
    const mode = a.path.length
      ? 'walking'
      : X.repairing(g, a)
        ? 'repair'
        : a.current?.kind === 'rest' || T.resting(g, a)
          ? 'break'
          : (a.current?.kind ?? '')
    const dx = Lift.project(a.xy)[0] + M.deskOffset(g, a),
      dy = py - (desk ? 20 : 0)
    if (!a.path.length && mode !== 'break') team.push([dx, dy])
    const key = 'staff-' + M.workerId(a)
    rear.push(
      figure(
        key,
        dx,
        dy,
        sprite(a.role ? M.workerId(a) % 6 : 0, a.role, mode),
        desk ? -1 : a.dir,
        desk ? 0.83 : 0.71,
      ),
    )
    front.push({
      key,
      transform: `translate(${dx} ${dy})`,
      art: hit(
        a.role ? 'team:person:' + M.workerId(a) : 'staff',
        a.role ? 'พนักงาน' : 'เจ้าของ',
        -18,
        -52,
        36,
        desk ? 30 : 52,
      ),
    })
  }
  for (const c of [g.crew, ...(g.extras ?? [])])
    if (c)
      M.crewPositions(g, c).forEach((p, i) => {
        if (p.hidden) return
        rear.push(
          figure(
            'crew-' + c.to + '-' + c.from + '-' + c.started + '-' + i,
            ...Lift.project(p.point),
            sprite(2 + i, 3, p.walking ? 'walking' : 'repair'),
            p.dir,
            0.73,
          ),
        )
      })
  const roof = g.deck?.visit
  if (roof) {
    const guest = M.getRoom(g, roof.room)?.stay
    if (guest) {
      const speakers: M.Point[] = []
      for (let i = 0; i < roof.people; i++) {
        const pose = Terrace.position(g, roof, i)
        if (!pose) continue
        speakers.push(pose.point)
        front.push(
          figure(
            'roof-' + guest.id + '-' + i,
            ...pose.point,
            sprite((guest.face + i) % M.names.length, -1, pose.activity),
            pose.dir,
            0.67,
          ),
        )
      }
      if (roof.stage === 'stay' && speakers.length === 2)
        pairs.unshift({
          topic: 'roof',
          since: roof.start,
          seed: guest.id,
          speakers: [speakers[0], speakers[1]],
        })
    }
  }
  for (const p of g.pickups ?? []) {
    for (let j = 0; j < p.people; j++) {
      const pos = Street.leaving(g, p, j)
      if (pos)
        front.push(
          figure(
            'depart-' + p.id + '-' + j,
            ...pos.point,
            sprite((p.face + j) % M.names.length, -1, 'walking', j > 1, !j),
            pos.dir,
            0.68,
          ),
        )
    }
  }
  const seats = M.loungeGuests(g)
  const visitor = g.guests.find((v) => (!v.online || v.booked) && !v.lounge)
  let seat = 0
  for (const v of g.guests) {
    if (v.online && !v.booked) continue
    for (let j = 0; j < M.partySize(v); j++) {
      const pos = Street.entering(g, v, j)
      const face = (v.face + j) % M.names.length
      const sx = v.lounge
        ? 90 + seat++ * M.seatSpacing(M.seatedCount(seats))
        : 153 - j * Math.min(20, 92 / M.partySize(v))
      if (pos === null) continue
      if (pos)
        front.push(
          figure(
            'approach-' + v.id + '-' + j,
            ...pos.point,
            sprite(face, -1, 'walking', j > 1, !j),
            pos.dir,
            0.7,
          ),
        )
      else if (v.lounge || visitor === v)
        front.push(
          figure(
            (v.lounge ? 'seat-' : 'desk-') + v.id + '-' + j,
            sx,
            v.lounge ? 455 : 461,
            sprite(face, -1, '', j > 1, !v.lounge && !j),
            1,
            v.lounge ? 0.54 : 0.75,
          ),
        )
    }
  }
  const clerk = team.find((p) => p[1] === 441)
  if (visitor && Street.entering(g, visitor) === undefined) {
    if (clerk)
      pairs.unshift({
        topic: 'desk',
        seed: visitor.id,
        since: (visitor.arrivedAt ?? 0) + Street.arrivalMinutes(visitor),
        speakers: [clerk, [153, 461]],
      })
    front.push({
      key: 'reception',
      art: hit(
        'guest:' + visitor.id,
        'รับแขก',
        79,
        364,
        86,
        91,
        M.guestJob(g, visitor)
          ? ''
          : rect(80, 373, 82, 25, '#fff5d3', 12) + txt(121, 391, 'รับแขก ›', '#8c401b', 14),
      ),
    })
  }
  if (full)
    front.push({
      key: 'full',
      art: hit(
        'service',
        'ห้องเต็ม',
        14,
        350,
        65,
        42,
        rect(17, 357, 62, 25, '#a44627', 6) + txt(48, 375, 'ห้องเต็ม'),
      ),
    })
  for (const [index, v] of g.turnaways.entries()) {
    const p = M.turnawayPosition(g, v)
    if (p)
      front.push(
        figure('leaving-' + index, ...p.point, sprite(v.face, -1, 'walking', false, true), p.dir, 0.7),
      )
  }
  for (const [n, a] of team.entries()) {
    const b = team.find((p, k) => k > n && p[1] === a[1] && Math.abs(p[0] - a[0]) < 90)
    if (b) pairs.push({ topic: 'team', seed: n, since: 0, speakers: [a, b] })
  }
  front.push(...Grounds.lobbyParts(g))
  const reply = dialogue(g.time, pairs)
  if (reply) front.push(reply)
  paint(id('motion'), rear)
  paint(id('front'), front)
}
