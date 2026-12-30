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
function decor(room: Room) {
  const b = P.bounds(room),
    l = room.layout,
    w = b.width
  if (!l || l.type === 6) return ''
  const beds = l.items.filter((it) => it.kind < 2),
    stuff = l.items.filter((it) => it.kind >= 2)
  const otherWidth = stuff.length ? Math.min(w * 0.34, 38) : 0
  const s = Math.min(0.98, (w - otherWidth - 4) / (115 * Math.max(1, beds.length)))
  let out = Art.windowPane(w / 2 - Math.min(17, w * 0.24), -81, Math.min(34, w * 0.48), 47)
  for (let n = 0; n < beds.length; n++)
    out += Art.bed(4 + 17 * s + n * s * 113, -6, s, beds[n].kind === 0 ? '#eeaa67' : '#4b9f95')
  const n = Math.max(1, Math.ceil(stuff.length / 3)),
    size = Math.min(32, otherWidth / n, 26)
  stuff.forEach((it, i) => {
    out += group(
      w - ((i % n) + 1) * size - 3,
      -6 - (Math.floor(i / n) + 1) * size,
      Art.furnitureArt(it.kind),
      size / 42,
    )
  })
  return out
}
function floor(g: Game, f: number) {
  const y = P.baseline(f)
  let base =
    rect(15, y - 118, 337, 123, 'url(#wall)') +
    rect(15, y - 16, 337, 18, 'url(#plank)') +
    rect(13, y - 120, 7, 128, '#834529')
  if (f === 1) return base + Art.lobby() + Art.crossbar(461, 357)
  const rooms = g.rooms.filter((r) => P.level(r.no) === f && P.slab(r)?.type !== 6)
  for (const r of rooms) {
    const { x, width } = P.bounds(r)
    base += group(
      x,
      y,
      decor(r) +
        rect(0, -118, 3, 121, '#a1562b') +
        rect(width - 3, -118, 3, 121, '#8b4d2b') +
        '<g id="stay' +
        r.no +
        '"></g>',
    )
  }
  for (let slot = 1; slot <= grid.cells; slot++)
    if (P.fits(g, f, slot, 1)) {
      const x = P.left(slot)
      base += hit(
        'space:place:' + f + ':' + slot,
        'สร้างห้องชั้น ' + f + ' ช่อง ' + slot,
        x,
        y - 116,
        48,
        114,
        rect(x + 3, y - 106, 42, 91, '#a6794933', 7) +
          '<rect x="' +
          (x + 4) +
          '" y="' +
          (y - 105) +
          '" width="40" height="89" rx="7" fill="none" stroke="#a5764b" stroke-width="1.5" stroke-dasharray="4 4"/>' +
          txt(x + 24, y - 53, '＋', '#95603c', 23),
      )
    }
  return base + Art.crossbar(y, 351) + Art.stairs(f - 2)
}
let lastShape = '',
  viewId = '',
  top = 3,
  x = 0,
  bottom = 500,
  z = 1,
  camera = '',
  lastZone = 0
const pointers = new Map<number, [number, number]>()
let moved = false
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
function view() {
  const w = 390 / z,
    h = 530 / z,
    limit = 390 * 1.5 - w / 2
  x = clamp(x, -limit, limit)
  const zone = x > 195 ? 1 : x < -195 ? -1 : 0
  if (zone !== 0 && lastZone !== zone) bottom = 500
  lastZone = zone
  bottom = clamp(bottom, h - 30 - (top - 3) * 128, 500)
  const box = [195 + x - w / 2, bottom - h, w, h].join(' ')
  if (camera !== box) {
    id('campus').setAttribute('viewBox', box)
    camera = box
    id('centreName').textContent = zone === 0 ? 'ตึกหลัก' : zone < 0 ? 'ฝั่งซ้าย' : 'ฝั่งขวา'
    id('zoomValue').textContent = Math.round(z * 100) + '%'
  }
}
function zoom(v: number, cx = 0.5, cy = 0.5) {
  const before = z
  z = clamp(v, 1, 2.6)
  x += (cx - 0.5) * 390 * (1 / before - 1 / z)
  bottom += (cy - 1) * 530 * (1 / before - 1 / z)
  view()
}
function home() {
  x = 0
  bottom = 500
  z = 1
  view()
}
export function mount(root: HTMLElement, game: () => Game) {
  root.insertAdjacentHTML(
    'beforeend',
    '<div class="mapTools"><button data-pan="-1" aria-label="พื้นที่ฝั่งซ้าย">‹</button><button data-pan="0" aria-label="กลับตึกหลัก"><span id="centreName">ตึกหลัก</span><span id="zoomValue"></span></button><button data-pan="1" aria-label="พื้นที่ฝั่งขวา">›</button><button data-pan="-" aria-label="ซูมออก">−</button><button data-pan="+" aria-label="ซูมเข้า">+</button></div><svg id="campus" preserveAspectRatio="none" aria-label="ผังโรงแรม"><g id="west" transform="translate(-390 0)"></g><g id="east" transform="translate(390 0)"></g><g id="structure"></g><g id="motion"></g><g id="reception"></g><g id="front"></g></svg>',
  )
  const el = id('campus')
  root.querySelector('.mapTools')!.addEventListener('click', (e) => {
    const dir = (e.target as HTMLElement).closest('button')?.dataset.pan
    if (!dir) return
    if (dir === '+' || dir === '-') zoom(z + (dir === '+' ? 0.25 : -0.25))
    else {
      home()
      x = 390 * Number(dir)
      view()
    }
    render(game())
  })
  const coordinates = () => {
    const [a, b = a] = Array.from(pointers.values())
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]
  }
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    moved = pointers.size > 0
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
    if (!moved && Math.hypot(p[0] - e.clientX, p[1] - e.clientY) < 6) return
    if (!el.hasPointerCapture(e.pointerId) && e.buttons) el.setPointerCapture(e.pointerId)
    moved = true
    const [px, py, d] = coordinates()
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    const [nx, ny, nd] = coordinates(),
      r = el.getBoundingClientRect()
    x -= ((nx - px) * 390) / r.width / z
    bottom -= ((ny - py) * 530) / r.height / z
    if (d && nd) zoom((z * nd) / d, (nx - r.x) / r.width, (ny - r.y) / r.height)
    else view()
    paint()
  })
  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId)
    if (!pointers.size && moved && z === 1) {
      x = Math.round(x / 390) * 390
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
  home()
}
const cache = new WeakMap<HTMLElement, string>()
function html(el: HTMLElement, value: string) {
  if (cache.get(el) !== value) {
    el.innerHTML = value
    cache.set(el, value)
  }
}
function drawSides(g: Game) {
  if (x < 0) html(id('west'), Grounds.side(g, 'left'))
  if (x > 0) html(id('east'), Grounds.side(g, 'right'))
}
function structure(g: Game) {
  top = Math.max(3, ...g.rooms.map((r) => P.level(r.no)))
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
  let out =
    '<svg x="0" y="0" width="390" height="500" overflow="hidden" pointer-events="none">' +
    Art.palm(1, 475, 1.93) +
    Art.palm(400, 468, 2.22) +
    '</svg>'
  for (let f = 1; f <= top; f++) out += floor(g, f)
  out += group(0, dy - 14, Art.roof() + Art.crossbar(91, 382))
  if (lift)
    out +=
      rect(351, dy + 94, 37, 375 - dy, '#254e4c', 3) +
      rect(355, dy + 99, 29, 364 - dy, '#88b8af') +
      rect(365, dy + 99, 4, 364 - dy, '#365957')
  out += rect(9, 470, 373, 10, '#e4a965', 4) + rect(8, 470, 374, 4, '#ffedba', 2)
  id('structure').innerHTML = out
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
      (g.computer ? hit('booking', 'ปฏิทินการจอง', 226, 381, 47, 44) : '') +
      hit(
        'grounds:lift',
        'อัปเกรดลิฟต์',
        314,
        346,
        73,
        46,
        rect(313, 353, 65, 24, '#155754', 8) + txt(345, 370, lift ? 'ลิฟต์ ' + lift : '+ ลิฟต์'),
      ),
  )
  view()
}
function roomLayer(g: Game, r: Room) {
  const { width: w } = P.bounds(r),
    state = M.roomScene(g, r)
  const v = r.stay
  let out = ''
  const who = state.present.filter((n) => !Grounds.away(g, r.no, n))
  if (v)
    who.forEach((n, k) => {
      const a = state.routines.find((rt) => rt.member === n)
      const u = (k + 0.5) / who.length,
        walk = a?.activity === 'walk'
      const pos = clamp(u * w + (a ? Math.sin(a.x * 0.08) * Math.min(12, w / who.length / 4) : 0), 11, w - 11)
      const face = (v.face + n) % M.names.length
      if (state.pose === 'sleep') {
        out += group(
          u * w,
          -18,
          '<g transform="rotate(-78)">' + sprite(face, -1, 'sleep', n > 1) + '</g>',
          0.39,
        )
      } else
        out +=
          '<g transform="translate(' +
          pos +
          ' -3) scale(' +
          (a?.dir ?? 1) * 0.66 +
          ' .66)">' +
          sprite(face, -1, walk ? 'walking' : (a?.activity ?? ''), n > 1) +
          '</g>'
    })
  if ((!state.lit && M.isNight(g)) || r.light === 'off') out += rect(1, -117, w - 1, 118, '#102546a8')
  if (state.pose === 'sleep' && who.length) out += txt(w * 0.5, -51, 'z z', '#fff8d1')
  const job = M.renovation(g, r.no),
    dirty = r.dirt.some(Boolean)
  const color = job ? '#944830' : dirty ? '#ffc452' : v ? '#3b6a93' : '#105953'
  out +=
    rect(w / 2 - 21, -115, 42, 21, color, 9) +
    txt(w / 2, -100, String(r.no), dirty && !job ? '#56361b' : '#fff5d7', 14)
  if (job)
    out +=
      rect(4, -91, w - 8, 20, '#fff3d3', 5) +
      txt(w / 2, -77, job.working ? job.percent + '%' : 'รอช่าง', '#843b2b', 12)
  return hit('room:' + r.no, 'ห้อง ' + r.no, 0, -117, w, 118, out)
}
function figure(x: number, y: number, art: string, dir = 1, scale = 0.72) {
  return (
    '<g transform="translate(' +
    x.toFixed(1) +
    ' ' +
    y.toFixed(1) +
    ') scale(' +
    dir * scale +
    ' ' +
    scale +
    ')">' +
    art +
    '</g>'
  )
}
export function render(g: Game) {
  const key = g.uid + '-' + X.branchId(g)
  if (viewId !== key) {
    viewId = key
    home()
  }
  structure(g)
  drawSides(g)
  let rear = '',
    front = ''
  const full = M.availability(g).full
  const lift = Grounds.liftLevel(g)
  if (lift)
    rear += group(
      Lift.shaft,
      Lift.height(g.cabin, g.time),
      rect(-18, -59, 36, 60, '#165c59', 4) + rect(-15, -54, 30, 52, '#ffd995', 2),
    )
  for (const r of g.rooms) {
    if (P.slab(r)?.type === 6) continue
    const bottomY = P.baseline(P.level(r.no))
    if (bottomY >= bottom - 530 / z - 6 && bottomY - 120 <= bottom) html(id('stay' + r.no), roomLayer(g, r))
    if (r.stay && M.trip(g, r)?.traveling)
      for (let i = 0; i < M.partySize(r.stay); i++) {
        const travel = M.trip(g, r, i)
        if (travel?.point && !Grounds.away(g, r.no, i))
          front += figure(
            ...travel.point,
            sprite((r.stay.face + i) % M.names.length, -1, 'walking', i > 1, i === 0),
            travel.dir,
            0.69,
          )
      }
  }
  const cover = Grounds.coverage(g)
  for (const a of g.actors) {
    if (
      (!a.role && g.absent) ||
      M.behindBuilding(a) ||
      cover.includes(M.workerId(a)) ||
      (a.role && !T.onDuty(g, a) && !T.resting(g, a)) ||
      (a.current?.privateRest && !a.path.length)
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
    const dx = px + M.deskOffset(g, a),
      dy = py - (desk ? 20 : 0)
    rear += figure(
      dx,
      dy,
      sprite(a.role ? M.workerId(a) % 6 : 0, a.role, mode),
      desk ? -1 : a.dir,
      desk ? 0.83 : 0.71,
    )
    front += hit(
      a.role ? 'team:person:' + M.workerId(a) : 'staff',
      a.role ? 'พนักงาน' : 'เจ้าของ',
      dx - 18,
      dy - 52,
      36,
      desk ? 30 : 52,
    )
  }
  for (const c of [g.crew, ...(g.extras ?? [])])
    if (c)
      M.crewPositions(g, c).forEach((p, i) => {
        rear += figure(...p.point, sprite(2 + i, 3, p.walking ? 'walking' : 'repair'), p.dir, 0.73)
      })
  const seats = M.loungeGuests(g)
  let seat = 0
  for (const v of seats)
    for (let j = 0; j < M.partySize(v); j++)
      front += figure(
        90 + seat++ * M.seatSpacing(M.seatedCount(seats)),
        455,
        sprite(v.face + j, -1, '', j > 1),
        1,
        0.54,
      )
  const visitor = g.guests.find((v) => (!v.online || v.booked) && !v.lounge)
  if (visitor) {
    for (let i = 0; i < M.partySize(visitor); i++)
      front += figure(
        153 - i * Math.min(20, 92 / M.partySize(visitor)),
        461,
        sprite(visitor.face + i, -1, '', i > 1, i === 0),
        1,
        0.75,
      )
    front += hit(
      'guest:' + visitor.id,
      'รับแขก',
      79,
      364,
      86,
      91,
      rect(80, 373, 82, 25, '#fff5d3', 12) + txt(121, 391, 'รับแขก ›', '#8c401b', 14),
    )
  }
  if (full)
    front += hit(
      'service',
      'ห้องเต็ม',
      14,
      350,
      65,
      42,
      rect(17, 357, 62, 25, '#a44627', 6) + txt(48, 375, 'ห้องเต็ม'),
    )
  for (const v of g.turnaways) {
    const p = M.turnawayPosition(g, v)
    if (p) front += figure(...p.point, sprite(v.face, -1, 'walking', false, true), p.dir, 0.7)
  }
  front += Grounds.lobby(g)
  html(id('motion'), rear)
  html(id('front'), front)
  const count = g.guests.filter((v) => !M.guestJob(g, v)).length + M.stock(g).alerts.length
  const dot = count ? String(count) : ''
  if (id('dot').textContent !== dot) id('dot').textContent = dot
}
