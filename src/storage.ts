import { terrace as roof } from '../data/scene.json'
import * as Grounds from './grounds'
import * as C from './calendar'
import * as B from './business'
import { validPerson } from './identity'
import { allJobs, contractorMinutes, day, numbers as original, roomLights, type Game } from './game'
import * as X from './world'
import * as T from './team'
import { faces, goals, rules, formatLimits } from './data'

type Packet = { game: 'hotel-tycoon'; version: 1; schema?: 2 | 3 | 4; state: Game }
type Slot = { key: number; rev: number; current?: Packet; previous?: Packet; backup?: Packet }
export const pack = (state: Game): Packet => ({
  game: 'hotel-tycoon',
  version: 1,
  schema: state.growth ? 4 : state.calendar ? 3 : 2,
  state,
})
function assert(x: unknown): asserts x {
  if (!x) throw new Error('ข้อมูลไม่ครบหรือไฟล์ไม่รองรับ')
}
const integer = (n: number, max = 1e9) => Number.isSafeInteger(n) && n >= 0 && n <= max
const num = (x: number, min = 0, max = 1e9) => Number.isFinite(x) && x >= min && x <= max
const txt = (s: string, max = 120) => typeof s === 'string' && s.length <= max
function unique(ids: number[]) {
  assert(ids.every((n) => integer(n) && n > 0) && new Set(ids).size === ids.length)
}
function totals(x: Game['all']) {
  assert(x && num(x.opening, -1e9) && [x.earn, x.spend, x.guests, x.work].every((n) => num(n)))
}
export function unpack(raw: unknown, child = false) {
  const p = raw as Packet
  assert(p?.game === 'hotel-tycoon' && p.version === 1)
  const s = p.state
  assert(s && txt(s.uid) && txt(s.name, 32) && s.name.trim() && txt(s.note, 500))
  assert(p.schema === undefined || p.schema === 2 || p.schema === 3 || p.schema === 4)
  assert((p.schema === 4) === !!s.growth)
  if (s.growth) {
    assert(s.calendar && (child || s.company?.market))
    if (s.deck !== undefined) {
      assert(s.deck && integer(s.deck.mode, roof.activities.length + 1) && num(s.deck.next))
      const v = s.deck.visit
      if (v !== undefined) {
        assert(
          v && ['up', 'stay', 'down'].includes(v.stage) && integer(v.activity, roof.activities.length - 1),
        )
        assert(
          num(v.start, 0, s.time) &&
            integer(v.floor, formatLimits.floors + 1) &&
            v.floor >= 4 &&
            num(v.factor, 0, 100),
        )
        const stay = s.rooms.find((r) => r.no === v.room)?.stay
        assert(stay && v.guest === stay.id && integer(v.people, Math.min(2, stay.people)) && v.people > 0)
      }
    }
    if (s.pickups !== undefined) {
      assert(Array.isArray(s.pickups) && s.pickups.length <= formatLimits.floors * 5)
      for (const p of s.pickups) {
        assert(
          p &&
            integer(p.id) &&
            integer(p.face, faces.length - 1) &&
            integer(p.people, formatLimits.guests) &&
            p.people > 0,
        )
        assert(
          num(p.start, 0, s.time) &&
            num(p.factor, 0, 100) &&
            typeof p.taxi === 'boolean' &&
            num(p.stop, 0, 390),
        )
        assert(
          Array.isArray(p.from) &&
            num(p.from[0], 0, 390) &&
            num(p.from[1], 461 - (formatLimits.floors - 1) * 128, 461) &&
            Number.isInteger((461 - p.from[1]) / 128),
        )
      }
    }
    assert(Grounds.valid(s))
    for (const flag of [s.folded, s.decisionHold]) assert(flag === undefined || typeof flag === 'boolean')
    assert(s.ownerMode === undefined || integer(s.ownerMode, 2))
    for (const ride of [s.cabin, ...s.actors.map((a) => a.riding)])
      if (ride) {
        assert(num(ride.depart) && num(ride.end) && ride.end > ride.depart)
        for (const y of [ride.from, ride.to])
          assert(num(y, 461 - formatLimits.floors * 128, 461) && Number.isInteger((461 - y) / 128))
      }
    for (const c of [s.crew, ...(s.extras ?? [])])
      if (c) {
        assert(c.elevator === undefined || num(c.elevator, 0, 100))
        for (const a of [c.origin, c.target])
          if (a)
            assert(
              Array.isArray(a) &&
                num(a[0], 0, 390) &&
                num(a[1], 461 - (formatLimits.floors - 1) * 128, 461) &&
                Number.isInteger((461 - a[1]) / 128),
            )
      }
  }
  assert(p.schema !== 3 || s.calendar)
  assert(!child || !s.company)
  assert(
    Array.isArray(s.rooms) &&
      (s.growth
        ? s.rooms.length >= 1 && s.rooms.length <= (formatLimits.floors - 1) * 5
        : s.rooms.length >= 3 && s.rooms.length <= (formatLimits.floors - 3) * 2 + 3),
  )
  const numbers = s.rooms.map((r) => r.no)
  unique(numbers)
  if (!s.growth) assert(original.every((no, i) => numbers[i] === no))
  assert(s.branch === undefined || (integer(s.branch) && s.branch > 0))
  assert(X.validate(s) && T.validTeam(s) && B.valid(s) && C.valid(s) && !(child && s.office))
  if (s.company) {
    const c = s.company
    if (c.capital !== undefined) {
      assert(Array.isArray(c.capital))
      for (const e of c.capital)
        assert(txt(e.title, 300) && num(e.amount, -1e9) && integer(e.day, day(s)) && e.day > 0)
    }
    if (c.firstWeek !== undefined) assert(c.firstWeek?.week === true)
    assert(
      Array.isArray(c.others) &&
        c.others.length < formatLimits.branches &&
        Array.isArray(c.awards) &&
        Array.isArray(c.goals),
    )
    for (const ids of [c.awards, c.goals])
      assert(ids.every((i) => integer(i, goals.length - 1)) && new Set(ids).size === ids.length)
    const closing = (b: Game) => !!b.report || b.issue?.type === 'wage'
    for (const b of c.others) {
      assert(!!s.growth === !!b.growth)
      unpack(pack(b), true)
      assert(
        b.time === s.time &&
          b.uid === s.uid &&
          b.calendar?.opening === s.calendar?.opening &&
          closing(b) === closing(s),
      )
      b.money = s.money
    }
    const list = X.branches(s),
      ids = list.map(X.branchId)
    unique(ids)
    assert(list.filter(X.availableOwner).length === (c.journey || s.office ? 0 : 1))
    if (c.journey)
      assert(
        ids.includes(c.journey.from) &&
          ids.includes(c.journey.to) &&
          c.journey.from !== c.journey.to &&
          num(c.journey.end, s.time, s.time + 1440),
      )
  } else if (!child) assert(!s.absent)
  if (s.renovations === undefined) s.renovations = []
  if (s.crew === undefined) s.crew = null
  assert(Array.isArray(s.renovations) && s.renovations.length <= numbers.length)
  unique(s.renovations)
  for (const n of s.renovations)
    assert(numbers.includes(n) && s.rooms.some((r) => r.no === n && (!r.upgraded || r.build)))
  if (s.crew !== null) {
    const { from, to, started } = s.crew
    assert(
      [0, ...numbers].includes(from) &&
        [0, ...numbers].includes(to) &&
        from !== to &&
        num(started, 0, s.time),
    )
    if (from) assert(s.rooms.some((r) => r.no === from && (r.upgraded || r.layout)))
    if (to)
      assert(
        s.renovations.includes(to) &&
          !s.rooms.find((r) => r.no === to)?.stay &&
          !s.guests.some((v) => v.room === to),
      )
  }
  for (const c of [s.crew, ...(s.extras ?? [])]) {
    if (!c) continue
    assert(num(c.started, 0, s.time))
    const pausedMinutes = Math.max(0, s.time - c.started - contractorMinutes(c.started, s.time))
    if (c.credit === undefined) c.credit = pausedMinutes
    assert(num(c.credit, 0, pausedMinutes + 1e-6))
  }
  if (s.bookingUpdates === undefined) s.bookingUpdates = []
  assert(Array.isArray(s.bookingUpdates) && s.bookingUpdates.length <= formatLimits.history)
  for (const u of s.bookingUpdates)
    assert(num(u.at, 0, s.time) && integer(u.face, faces.length - 1) && integer(u.due) && integer(u.next))
  if (s.turnaways === undefined) s.turnaways = []
  if (s.autoHelp === undefined) s.autoHelp = true
  assert(typeof s.autoHelp === 'boolean')
  assert([s.guests, s.reservations, s.rooms, s.actors, s.log, s.history, s.turnaways].every(Array.isArray))
  for (const v of s.turnaways) {
    assert(v && integer(v.face, faces.length - 1) && num(v.since, 0, s.time))
    if (v.people !== undefined) assert(integer(v.people, formatLimits.guests) && v.people > 0)
    assert(v.fromX === undefined || num(v.fromX, 82, 161))
  }
  assert(
    num(s.time) &&
      integer(s.speed, formatLimits.speed) &&
      s.speed > 0 &&
      integer(s.seed, 4294967295) &&
      num(s.money, -1e9),
  )
  assert(
    [s.seq, s.noteId, s.kits, s.linen, s.dirty].every((n) => integer(n)) && num(s.nextNet) && num(s.nextWalk),
  )
  assert([s.computer, s.autoBook, s.autoClean, s.autoDesk, s.paused].every((b) => typeof b === 'boolean'))
  if (!rules.clock.speeds.includes(s.speed)) s.speed = 1
  assert(s.actors[0]?.role === 0 && s.actors.length <= formatLimits.staff + 1)
  assert(
    new Set(s.actors.map((a) => a.id ?? a.role)).size === s.actors.length &&
      s.actors.slice(1).every((a) => a.role > 0),
  )
  for (const a of s.actors) if (a.id !== undefined) assert(integer(a.id))
  for (const [i, r] of s.rooms.entries()) {
    // Early version 1 saves did not store a per-room lighting preference.
    if (r.light === undefined) r.light = 'auto'
    assert(roomLights.includes(r.light))
    assert(
      r.no === numbers[i] &&
        integer(r.rate, formatLimits.rate) &&
        r.rate > 0 &&
        typeof r.upgraded === 'boolean',
    )
    assert(
      Array.isArray(r.dirt) &&
        r.dirt.length === 5 &&
        r.dirt.every((n) => num(n, 0, formatLimits.taskMinutes)),
    )
    if (r.stay) assert(r.stay.room === r.no)
  }
  for (const a of s.actors) {
    assert(a.autoCleaning === undefined || typeof a.autoCleaning === 'boolean')
    assert(integer(a.role, 4) && num(a.energy, 0, 100) && [-1, 1].includes(a.dir))
    assert([a.path, a.queue, a.held].every(Array.isArray) && a.path.length <= formatLimits.floors + 3)
    for (const pt of [a.xy, ...a.path])
      assert(
        Array.isArray(pt) && num(pt[0], 0, 390) && num(pt[1], 461 - (formatLimits.floors - 1) * 128, 461),
      )
  }
  assert(!s.autoBook || (s.computer && (s.growth || s.actors.some((a) => a.role === 2))))
  // JSON loses shared references. Only matching active or interrupted cleaning
  // assignments for two different workers can refer to the same room job.
  const shared = new Map<number, Game['actors'][number]['current']>()
  for (const a of s.actors) {
    const restore = (j: typeof a.current) => {
      if (j?.kind !== 'clean') return j
      const prev = shared.get(j.id)
      if (prev) {
        assert(JSON.stringify(prev) === JSON.stringify(j))
        return prev
      }
      shared.set(j.id, j)
      return j
    }
    a.current = restore(a.current)
    a.held = a.held.map((j) => restore(j)!)
    a.queue = a.queue.map((j) => restore(j)!)
  }
  for (const a of s.actors) {
    const ids = [...a.held, ...a.queue, ...(a.current ? [a.current] : [])].map((j) => j.id)
    unique(ids)
  }
  const tasks = allJobs(s)
  const occupied = new Set<number>()
  const assigned = new Set<number>()
  for (const j of tasks) {
    assert(
      ['serve', 'clean', 'rest'].includes(j.kind) &&
        num(j.total, 0.001, formatLimits.taskMinutes) &&
        num(j.done, 0, j.total),
    )
    assert(numbers.includes(j.room) || (j.kind === 'rest' && j.room === 0))
    assert(Array.isArray(j.todo) && j.todo.every((i) => integer(i, 4)))
    if (j.room) {
      assert(!X.activeCrew(s, j.room) && !occupied.has(j.room) && !s.rooms.find((r) => r.no === j.room)?.stay)
      occupied.add(j.room)
    }
    if (j.kind === 'clean') {
      for (const units of [j.linenUnits, j.kitUnits])
        if (units !== undefined) assert(integer(units) && units > 0)
      const r = s.rooms.find((r) => r.no === j.room)!
      assert(new Set(j.todo).size === j.todo.length && j.todo.length > 0)
      assert(Math.abs(j.todo.reduce((sum, i) => sum + r.dirt[i], 0) - (j.total - j.done)) < 1e-5)
    }
    if (j.kind === 'serve') {
      assert(!assigned.has(j.guest) && s.guests.some((v) => v.id === j.guest && j.room === v.room))
      assigned.add(j.guest)
    }
  }
  const seats = new Set<number>()
  const people = [...s.guests, ...s.reservations, ...s.rooms.flatMap((r) => (r.stay ? [r.stay] : []))]
  for (const v of people) {
    assert(
      v.names === undefined ||
        (Array.isArray(v.names) && v.names.length <= formatLimits.guests && v.names.every(validPerson)),
    )
    assert(v.relation === undefined || ['solo', 'couple', 'family', 'friends'].includes(v.relation))
    if (v.nightly !== undefined)
      assert(
        Array.isArray(v.nightly) &&
          v.nightly.length === v.nights &&
          v.nightly.every((n) => integer(n, formatLimits.rate) && n > 0),
      )
    if (v.checkout !== undefined) assert(integer(v.checkout, 1439))
    if (v.declinedMove !== undefined)
      assert(Array.isArray(v.declinedMove) && v.declinedMove.every((n) => integer(n)))
    if (v.eta !== undefined) assert(integer(v.eta, 1439))
    if (v.originalDue !== undefined) assert(integer(v.originalDue, v.due))
    for (const time of [v.arrivedAt, v.requestedAt, v.bookedAt])
      if (time !== undefined) assert(num(time, 0, s.time))
    if (v.checkedInAt !== undefined) assert(num(v.checkedInAt, 0, s.time))
    if (v.elevator !== undefined) assert(num(v.elevator, 0, 100))
    if (v.entryGap !== undefined) assert(v.entryX !== undefined && num(v.entryGap, 0.01, 26))
    if (v.entryX !== undefined)
      assert(num(v.entryX, 82, 170) && v.checkedInAt !== undefined && s.rooms.some((r) => r.stay === v))
    assert(
      integer(v.face, faces.length - 1) &&
        integer(v.kind, 3) &&
        integer(v.budget) &&
        integer(v.nights, 30) &&
        v.nights &&
        integer(v.people, formatLimits.guests) &&
        v.people > 0,
    )
    assert(
      integer(v.due) &&
        num(v.expires) &&
        integer(v.rate, formatLimits.rate) &&
        [0, ...numbers].includes(v.room),
    )
    assert(
      typeof v.online === 'boolean' &&
        typeof v.booked === 'boolean' &&
        Array.isArray(v.tried) &&
        v.tried.every((x) => numbers.includes(x)),
    )
    if (v.booked) assert(v.room > 0 && v.rate > 0)
    if (v.lounge !== undefined) {
      assert(v.lounge && s.guests.includes(v) && (!v.online || v.booked) && v.rate > 0)
      const room = s.rooms.find((r) => r.no === v.room)
      assert(room && !room.stay && !seats.has(v.room))
      seats.add(v.room)
      assert(num(v.lounge.since, 0, s.time))
      const ready = v.lounge.readyAt
      assert(room.dirt.some(Boolean) ? ready === undefined : num(ready!, v.lounge.since, s.time))
      assert(
        !tasks.some(
          (task) =>
            task.room === v.room && (task.kind === 'rest' || (task.kind === 'serve' && task.guest !== v.id)),
        ),
      )
    }
  }
  for (const v of s.reservations) {
    assert(v.online && v.booked && v.room && v.rate > 0)
    for (const b of s.reservations)
      if (b !== v && b.room === v.room) assert(v.due >= b.due + b.nights || b.due >= v.due + v.nights)
  }
  const ids = [...people, ...tasks].map((x) => x.id)
  unique(ids)
  assert(ids.every((id) => id <= s.seq))
  for (const e of s.log) assert(txt(e.title, 300) && num(e.amount, -1e9) && integer(e.day))
  for (const h of [...s.history, ...s.bookingUpdates])
    assert(!h.names || (Array.isArray(h.names) && h.names.every(validPerson)))
  for (const h of s.history)
    if (h.nightly !== undefined)
      assert(
        Array.isArray(h.nightly) &&
          h.nightly.length === h.nights &&
          h.nightly.every((n) => integer(n, formatLimits.rate) && n > 0),
      )
  for (const h of s.history)
    assert(
      (h.people === undefined || (integer(h.people, formatLimits.guests) && h.people > 0)) &&
        (h.checkedInAt === undefined || num(h.checkedInAt, 0, s.time)) &&
        (h.bookedAt === undefined || num(h.bookedAt, 0, s.time)) &&
        (h.eta === undefined || integer(h.eta, 1439)) &&
        integer(h.face, faces.length - 1) &&
        numbers.includes(h.room) &&
        integer(h.day) &&
        integer(h.rate) &&
        integer(h.nights, 30),
    )
  totals(s.daily)
  totals(s.all)
  assert(!s.issue || !s.report)
  if (s.report || s.issue?.type === 'wage') assert(s.time > 0 && s.time % 1440 === 0)
  if (s.report) assert(s.report.day === day(s) - 1 && s.report.week === (s.week?.day === s.report.day))
  for (const r of [s.report, s.week, s.company?.firstWeek])
    if (r) {
      totals(r)
      assert(integer(r.day) && r.day <= day(s) && num(r.last, -1e9))
    }
  if (s.issue) {
    const ev = s.issue
    assert(integer(ev.amount) && ['offer', 'other', 'wage'].includes(ev.type))
    if (ev.type !== 'wage') assert(s.guests.some((v) => v.id === ev.id && v.room !== 0))
  }
  return s
}
export function parseFile(text: string) {
  try {
    assert(text.length <= C.config.maxSaveBytes)
    return unpack(JSON.parse(text))
  } catch {
    throw new Error('ไฟล์ไม่ใช่เซฟ Hotel Tycoon ที่รองรับ หรือข้อมูลเสียหาย')
  }
}
export function safe(p?: Packet) {
  try {
    return unpack(p)
  } catch {
    return null
  }
}
export function download(s: Game) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(pack(s))], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `hotel-${s.name}-day${day(s)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export class Vault {
  db!: IDBDatabase
  slots: Slot[] = []
  private chain = Promise.resolve()
  async open() {
    const req = indexedDB.open('hotel-tycoon', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('hotels', { keyPath: 'key' })
    this.db = await new Promise<IDBDatabase>((res, rej) => {
      req.onsuccess = () => res(req.result)
      req.onerror = () => rej(req.error)
    })
    await this.refresh()
  }
  async refresh() {
    const q = this.db.transaction('hotels').objectStore('hotels').getAll()
    const list = await new Promise<Slot[]>((res, rej) => {
      q.onsuccess = () => res(q.result)
      q.onerror = () => rej(q.error)
    })
    // Lowering the setting never hides an occupied slot or recovery copy.
    const count = list.reduce(
      (n, v) => (v.current || v.previous || v.backup ? Math.max(n, v.key + 1) : n),
      rules.limits.saveSlots,
    )
    this.slots = Array.from({ length: count }, (_, key) => list.find((i) => i.key === key) ?? { key, rev: 0 })
  }
  // Erase only this game's data after an explicit local confirmation. A single
  // revision-checked transaction also invalidates tabs open on a prior slot.
  async resetAll() {
    await this.chain
    await new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction('hotels', 'readwrite')
      const store = tx.objectStore('hotels')
      const q = store.getAll()
      q.onsuccess = () => {
        const stored = q.result as Slot[]
        if (stored.some((v) => v.rev !== this.slots[v.key]?.rev)) {
          tx.abort()
          return
        }
        for (const s of this.slots) store.put({ key: s.key, rev: s.rev + 1 })
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(new Error('ข้อมูลเปลี่ยนในอีกแท็บ โปรดเปิดเกมใหม่'))
    })
    try {
      localStorage.removeItem('hotel-slot')
    } catch {}
    await this.refresh()
  }
  // Tombstones keep older tabs from reviving a deleted game.
  write(key: number, state: Game | null, mode: 'save' | 'replace' | 'recover' = 'save') {
    const packet = state ? structuredClone(pack(state)) : undefined
    const task = this.chain.then(
      () =>
        new Promise<void>((res, rej) => {
          if (!this.db) return rej(new Error('เปิดพื้นที่บันทึกไม่ได้'))
          const tx = this.db.transaction('hotels', 'readwrite')
          const store = tx.objectStore('hotels')
          const read = store.get(key)
          let updated: Slot,
            conflict = false
          read.onsuccess = () => {
            const old: Slot = read.result ?? { key, rev: 0 }
            if (
              old.rev !== this.slots[key]?.rev ||
              (mode === 'save' && state && old.current && old.current.state.uid !== state.uid)
            ) {
              conflict = true
              tx.abort()
              return
            }
            updated = { key, rev: old.rev + 1 }
            if (packet) {
              updated.current = packet
              updated.previous = mode === 'save' ? old.current : undefined
              updated.backup = mode === 'replace' && safe(old.current) ? old.current : old.backup
            }
            store.put(updated)
          }
          tx.oncomplete = () => {
            this.slots[key] = updated
            res()
          }
          tx.onabort = () =>
            rej(new Error(conflict ? 'เซฟเปลี่ยนในอีกแท็บแล้ว' : 'บันทึกไม่ได้ โปรดตรวจพื้นที่ว่าง'))
        }),
    )
    this.chain = task.catch(() => {})
    return task
  }
}
