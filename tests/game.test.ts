import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/game'
import type { Game } from '../src/game'
import { pack, parseFile } from '../src/storage'

const copy = (g: Game) => parseFile(JSON.stringify(pack(g)))
const pay = (g: Game, n: number, room = 0) => assert.equal(M.buy(g, n, room), '')
test('stairs, interrupt at 75%, resume and collect once', () => {
  let g = M.createGame()
  const a = g.actors[0]
  assert.equal(M.percent(a.current!), 75)
  assert.equal(M.serve(g, g.guests[0], 301), '')
  M.tick(g, 16)
  assert.ok(a.xy[1] > 333 && a.xy[1] < 461)
  assert.deepEqual(copy(g).actors[0].xy, a.xy)
  g = copy(g)
  M.tick(g, 72)
  assert.equal(g.money, 2100)
  assert.equal(M.percent(g.actors[0].current!), 75)
  g = copy(g)
  M.tick(g, 130)
  assert.equal(M.allJobs(g).length, 0)
  assert.equal(g.history.length, 1)
  assert.equal(g.money, 2100)
  assert.equal(M.status(g, g.rooms[0]), 'ว่าง')
})
test('reorder, cancel and run individual chores, preventing double use of supplies', () => {
  const g = M.createGame()
  for (const r of g.rooms.slice(1)) r.dirt = [24, 24, 24, 24, 24]
  g.linen = 1
  M.clean(g, 301, 1)
  assert.notEqual(M.clean(g, 302, 1), '')
  assert.equal(M.clean(g, 302, 0), '')
  const a = g.actors[0]
  const id = a.queue[1].id
  M.changeQueue(g, 0, id, -1)
  assert.equal(a.queue[0].room, 302)
  M.changeQueue(g, 0, id, 0)
  M.tick(g, 180)
  assert.equal(g.linen, 0)
  assert.deepEqual(g.rooms[1].dirt, [24, 0, 24, 24, 24])
  pay(g, 5)
  assert.equal(g.linen, 1)
  assert.equal(g.dirty, 0)
})
test('same price and budget, four personalities and persisted negotiation', () => {
  for (const kind of [0, 1, 2, 3]) {
    let g = M.createGame()
    g.rooms[1].rate = 900
    g.guests[0].kind = kind
    M.serve(g, g.guests[0], 301)
    M.tick(g, 100)
    g = copy(g)
    if (kind < 2) {
      const t = g.time
      M.tick(g, 250)
      assert.equal(g.time, t)
      assert.equal(g.issue?.type, kind ? 'other' : 'offer')
      M.answer(g, true)
      M.answer(g, true)
      if (kind === 1) {
        assert.equal(g.guests[0].room, 0)
        assert.ok(!M.allowed(g, g.guests[0]).some((r) => r.no === 301))
      }
    }
    assert.equal(g.money, 1450 + [700, 0, 900, 0][kind])
    assert.equal(g.history.length, kind % 2 === 0 ? 1 : 0)
  }
})
test('no overlapping bookings, reservation locks rate, no selling a resting or dirty room', () => {
  const g = M.createGame()
  g.money = 8000
  pay(g, 0)
  M.tick(g, 10)
  const v = g.guests.find((v) => v.online)!
  v.due = 2
  v.nights = 1
  assert.equal(M.book(g, v, 301), '')
  const walk = g.guests[0]
  walk.nights = 2
  assert.equal(M.free(g, g.rooms[1], walk), false)
  assert.equal(M.rest(g, 301), '')
  assert.equal(M.status(g, g.rooms[1]), 'เจ้าของพัก')
  walk.nights = 1
  assert.equal(M.free(g, g.rooms[1], walk), false)
  assert.equal(M.free(g, g.rooms[0], walk), false)
  g.rooms[1].rate = 1000
  assert.equal(v.rate, 650)
  M.tick(g, 1440)
  g.report = null
  M.tick(g, 464)
  assert.equal(M.serve(g, v, 301), '')
  M.tick(g, 120)
  assert.equal(g.rooms[1].stay?.rate, 650)
})
test('hire before or after computer, toggle automatic policies and allow concurrent chores', () => {
  for (const order of [
    [0, 3],
    [3, 0],
  ]) {
    const g = M.createGame()
    g.money = 15000
    pay(g, order[0])
    M.tick(g, 10)
    assert.equal(g.reservations.length, 0)
    pay(g, order[1])
    pay(g, 2)
    g.autoBook = true
    g.rooms[1].dirt = [24, 24, 24, 24, 24]
    M.tick(g, 10)
    assert.equal(M.staff(g, 1)?.current?.kind, 'clean')
    assert.equal(M.staff(g, 2)?.current?.kind, 'serve')
    assert.equal(g.reservations.length, 1)
    M.tick(g, 200)
    assert.equal(g.history.length, 1)
  }
})
test('7 days, check-in extends past the report, balances do not double after load', () => {
  let g = M.createGame()
  for (let i = 1; i < 7; i++) {
    M.tick(g, 1440)
    assert.equal(g.report?.day, i)
    g.report = null
  }
  const v = g.guests.find((v) => !v.online) ?? (M.tick(g, 100), g.guests[0])
  v.nights = 3
  v.kind = 2
  M.serve(g, v, 301)
  M.tick(g, 7 * 1440 - g.time)
  assert.equal(g.week?.day, 7)
  assert.equal(g.time / 8 / 60, 21)
  g = copy(g)
  const end = g.money
  M.tick(g, 10)
  assert.equal(g.money, end)
  g.report = null
  M.tick(g, 300)
  assert.equal(g.rooms[1].stay?.id, v.id)
  while (M.day(g) < 10) {
    M.tick(g, 1440)
    g.report = null
  }
  M.tick(g, 245)
  assert.equal(g.rooms[1].stay, null)
  assert.ok(g.rooms[1].dirt.every(Boolean))
  assert.equal(g.money, end)
})
test('reject malformed imports and duplicate jobs', () => {
  const g = M.createGame()
  g.actors[0].queue.push(g.actors[0].current!)
  assert.throws(() => copy(g))
  for (const input of ['{', '{}', 'null', JSON.stringify({ ...pack(M.createGame()), version: 2 })])
    assert.throws(() => parseFile(input))
})
for (const path of [0, 1, 2, 3]) {
  test('play through seven daily reports, first investment ' + path, () => {
    let g = M.createGame(),
      invested = false
    for (let i = 0; i < 1700 && !g.week; i++) {
      if (g.report) {
        assert.equal(g.report.opening + g.report.earn - g.report.spend, g.report.last)
        g.report = null
      }
      if (g.issue) M.answer(g, true)
      if (!invested && g.money >= M.costs[path]) {
        const room = g.rooms.find((r) => M.status(g, r) === 'ว่าง')
        if (path !== 1 || room) {
          pay(g, path, room?.no)
          invested = true
        }
      }
      if (g.dirty > 0 && g.linen < 3) M.buy(g, 5)
      if (g.kits < 3) M.buy(g, 4)
      for (const v of [...g.guests]) {
        const r = M.allowed(g, v).find((r) => r.rate <= v.budget)
        if (r && !M.guestJob(g, v)) {
          if (v.online && !v.booked) M.book(g, v, r.no)
          else if (!g.autoDesk) M.serve(g, v, r.no, false)
        }
      }
      if (!g.autoClean) for (const r of g.rooms) if (r.dirt.some(Boolean)) M.clean(g, r.no)
      if (!g.actors[0].current && g.actors[0].energy < 50) M.rest(g, 0)
      M.tick(g, 12)
      if (i % 13 === 0) g = copy(g)
      assert.ok(g.linen >= 0 && g.kits >= 0)
      assert.equal(g.money, g.all.opening + g.all.earn - g.all.spend)
      assert.equal(new Set(g.history.map((h) => h.guest)).size, g.history.length)
    }
    assert.ok(invested)
    assert.equal(g.week?.day, 7)
    assert.ok(g.all.guests > 4)
    console.log('route', path, 'money', g.money, 'guests', g.all.guests, 'work', Math.floor(g.all.work))
  })
}

test('fatigue slows work, rest recovers energy, interruptions retain the same progress', () => {
  const a = M.createGame(),
    b = copy(a)
  b.actors[0].energy = 0
  M.tick(a, 16)
  M.tick(b, 16)
  const partial = b.actors[0].current!.done
  assert.ok(partial > 90 && partial < a.actors[0].current!.done)
  assert.equal(M.rest(b, 302), '')
  for (let t = 0; t < 200 && M.isWalking(b.actors[0]); t++) M.tick(b, 1)
  assert.equal(M.isWalking(b.actors[0]), false)
  assert.equal(b.actors[0].energy, 0)
  M.tick(b, 200)
  assert.equal(M.status(b, b.rooms[2]), 'เจ้าของพัก')
  assert.ok(b.actors[0].energy > 80)
  assert.equal(b.actors[0].held[0].done, partial)
  M.tick(b, 110)
  assert.equal(M.status(b, b.rooms[2]), 'ว่าง')
})
test('unaffordable wages stop the clock and are settled once after reload', () => {
  let g = M.createGame()
  g.money = M.costs[2]
  pay(g, 2)
  M.tick(g, 1440)
  g = copy(g)
  assert.equal(g.issue?.type, 'wage')
  M.answer(g, false)
  assert.equal(g.money, -M.wages[1])
  assert.equal(g.actors.length, 1)
  assert.equal(g.report?.day, 1)
  assert.equal(g.log[0].day, 1)
  M.answer(g, true)
  assert.equal(g.money, -M.wages[1])
})

test('sleep and lighting follow the hotel clock, including the 06:00 day boundary', () => {
  let g = M.createGame()
  assert.equal(M.serve(g, g.guests[0], 301), '')
  M.tick(g, 160)
  const room = () => M.getRoom(g, 301)
  const outing = M.trip(g, room())!
  M.tick(g, outing.arrive - g.time + 75)
  const scene = () => M.roomScene(g, room())
  assert.equal(scene().pose, 'read')
  g.time = 944
  assert.equal(scene().lit, true)
  g.time = 950
  assert.equal(scene().pose, 'walk')
  assert.ok(scene().position > 0 && scene().position < 1)
  g.time = 960
  assert.equal(scene().pose, 'sleep')
  assert.equal(scene().lit, false)
  assert.equal(M.roomScene(g, g.rooms[2]).lit, false)
  room().light = 'on'
  g = copy(g)
  assert.equal(scene().lit, false)
  assert.equal(room().light, 'on')
  assert.equal(scene().pose, 'sleep')
  assert.equal(M.roomScene(g, g.rooms[2]).lit, false)
  room().light = 'auto'
  M.tick(g, 480)
  assert.equal(M.day(g), 2)
  assert.equal(scene().pose, 'sleep')
  assert.equal(scene().lit, false)
  g.report = null
  M.tick(g, 60)
  assert.equal(scene().pose, 'walk')
  assert.equal(scene().lit, true)
  room().light = 'off'
  M.tick(g, 190)
  assert.equal(scene().pose, 'empty')
  assert.equal(scene().lit, false)
  assert.equal(M.roomScene(g, g.rooms[2]).lit, false)
})
test('late arrivals walk to bed, manual modes survive reload and older saves default to auto', () => {
  const g = M.createGame()
  const r = g.rooms[1]
  g.time = 1160
  g.guests[0].expires = 1500
  M.serve(g, g.guests[0], 301)
  while (!r.stay && g.time < 1400) M.tick(g, 1)
  const entry = M.trip(g, r)!
  assert.equal(entry.stage, 'checkin')
  assert.equal(M.roomScene(g, r).pose, 'empty')
  M.tick(g, entry.arrive - g.time + 1)
  assert.equal(M.roomScene(g, r).pose, 'walk')
  M.tick(g, 16)
  assert.equal(M.roomScene(g, r).pose, 'sleep')
  const file = JSON.parse(JSON.stringify(pack(g)))
  delete file.state.rooms[1].light
  delete file.state.rooms[1].stay.checkedInAt
  delete file.state.rooms[1].stay.entryX
  const legacy = parseFile(JSON.stringify(file))
  assert.equal(legacy.rooms[1].light, 'auto')
  assert.equal(M.roomScene(legacy, legacy.rooms[1]).lit, false)
  file.state.rooms[1].light = 'bad-value'
  assert.throws(() => parseFile(JSON.stringify(file)))
})

test('idle workers leave the room and can be redirected while returning to the lobby', () => {
  const g = M.createGame()
  M.tick(g, 35)
  assert.equal(g.actors[0].current, null)
  assert.ok(M.isWalking(g.actors[0]))
  const resumed = copy(g)
  M.tick(resumed, 90)
  assert.deepEqual(resumed.actors[0].xy, M.desks[0])
  assert.equal(M.serve(g, g.guests[0], 301), '')
  M.tick(g, 100)
  assert.equal(g.history.length, 1)
  assert.equal(M.allJobs(g).length, 0)
})

test('sightseeing follows the stairs, keeps the room and its rate, restores the same position', () => {
  let g = M.createGame()
  M.serve(g, g.guests[0], 301)
  M.tick(g, 140)
  const r = () => g.rooms[1]
  const plan = M.trip(g, r())!
  assert.equal(plan.stage, 'planned')
  const cash = g.money
  g.time = plan.leave + 19
  const journey = M.trip(g, r())!
  assert.equal(journey.stage, 'outbound')
  assert.ok(journey.point![1] > 205 && journey.point![1] < 333)
  assert.equal(M.roomScene(g, r()).lit, false)
  g = copy(g)
  assert.deepEqual(M.trip(g, r()), journey)
  g.time = (plan.leave + plan.arrive) / 2
  assert.equal(M.trip(g, r())!.stage, 'away')
  assert.equal(M.roomScene(g, r()).pose, 'empty')
  assert.ok(M.clean(g, 301))
  assert.ok(M.rest(g, 301))
  r().light = 'on'
  assert.equal(M.roomScene(g, r()).lit, true)
  r().light = 'auto'
  g.time = plan.arrive - 19
  assert.equal(M.trip(g, r())!.stage, 'returning')
  assert.deepEqual(M.trip(g, r())!.point, journey.point)
  M.tick(g, 20)
  assert.equal(M.roomScene(g, r()).lit, true)
  assert.equal(g.money, cash)
  assert.equal(g.history.length, 1)
  g.time = 1441
  assert.equal(M.trip(g, r()), null)
})
test('lobby breaks never interrupt queued work and regenerate only at the desk', () => {
  const g = M.createGame()
  const owner = g.actors[0]
  owner.energy = 42
  g.rooms[1].dirt[0] = 24
  M.clean(g, 301)
  M.tick(g, 40)
  assert.equal(owner.current?.room, 301)
  assert.ok(!M.restingAtDesk(owner))
  M.tick(g, 180)
  assert.ok(M.restingAtDesk(owner))
  const energy = owner.energy,
    worked = g.all.work
  M.tick(g, 52)
  assert.ok(owner.energy > energy)
  assert.equal(g.all.work, worked)
  M.serve(g, g.guests[0], 302)
  assert.ok(!M.restingAtDesk(owner))
  assert.equal(owner.current?.kind, 'serve')
  assert.deepEqual(owner.held, [])
})
function allDirty() {
  const g = M.createGame()
  g.nextWalk = 1500
  g.actors[0].current = null
  g.actors[0].xy = [196, 461]
  for (const r of g.rooms) r.dirt.fill(24)
  return g
}
test('full sign, separate lounge holds, no charge until check-in, cancellation releases a clean room', () => {
  let g = allDirty()
  assert.deepEqual(M.availability(g), { full: false, canWait: true })
  g.guests.push({ ...g.guests[0], id: ++g.seq, face: 2 })
  M.tick(g, 1)
  const [a, b] = M.loungeGuests(g)
  assert.notEqual(a.room, b.room)
  const rate = a.rate
  const no = a.room
  M.getRoom(g, no).rate = 1300
  assert.ok(M.serve(g, a, no))
  assert.equal(g.money, 1450)
  M.clean(g, no)
  M.tick(g, 75)
  g = copy(g)
  assert.ok(!M.availability(g).full)
  assert.equal(g.guests[0].lounge?.readyAt, undefined)
  M.tick(g, 120)
  const v = g.guests[0]
  assert.ok(v.lounge?.readyAt)
  assert.ok(!M.availability(g).full)
  assert.ok(!M.free(g, M.getRoom(g, no), g.guests[1]))
  assert.ok(M.rest(g, no))
  assert.equal(M.serve(g, v, no), '')
  M.tick(g, 150)
  assert.equal(g.money, 1450 + rate)
  assert.equal(M.getRoom(g, no).stay?.lounge, undefined)
  assert.equal(M.loungeGuests(g).length, 0)
  assert.equal(M.waitingForRoom(g, b.room), undefined)
  M.clean(g, b.room)
  M.tick(g, 210)
  assert.equal(M.availability(g).full, false)
})
test('booked guests wait for their own room, ready rooms prevent an unnecessary walk-in hold', () => {
  const g = allDirty()
  g.rooms[2].dirt.fill(0)
  M.tick(g, 1)
  assert.equal(M.loungeGuests(g).length, 0)
  assert.equal(M.availability(g).full, false)
  const v = g.guests[0]
  Object.assign(v, { room: 201, online: true, booked: true, rate: 724 })
  M.tick(g, 1)
  assert.equal(M.loungeGuests(g)[0].room, 201)
  M.clean(g, 201, 0)
  M.tick(g, 70)
  assert.equal(v.lounge?.readyAt, undefined)
  M.clean(g, 201)
  while (g.time < 300 && v.lounge?.readyAt === undefined) M.tick(g, 1)
  assert.ok(v.lounge?.readyAt)
  assert.deepEqual(
    M.allowed(g, v).map((r) => r.no),
    [201],
  )
  M.serve(g, v, 201)
  M.tick(g, 130)
  assert.equal(g.money, 1450 + 724)
})
function occupiedHotel() {
  const g = allDirty()
  const [guest] = g.guests.splice(0)
  g.rooms.forEach((r) => {
    r.dirt.fill(0)
    r.stay = { ...guest, id: ++g.seq, room: r.no, rate: 650, checkedInAt: 0 }
  })
  return g
}
test('guests on a trip keep their rooms, dirty and cleaning rooms are available to wait for', () => {
  const g = occupiedHotel()
  g.time = 350
  assert.ok(g.rooms.every((r) => M.trip(g, r)?.away))
  assert.deepEqual(M.availability(g), { full: true, canWait: false })
  g.rooms[1].stay = null
  g.rooms[1].dirt[1] = 24
  assert.ok(!M.availability(g).full)
  M.clean(g, 301)
  M.tick(g, 15)
  assert.deepEqual(M.availability(g), { full: false, canWait: true })
  M.tick(g, 100)
  assert.deepEqual(M.availability(g), { full: false, canWait: false })
})

test('maid goes behind the building, reloads there and returns for manual or automatic work', () => {
  let g = M.createGame()
  g.money = 5000
  pay(g, 2)
  g.autoClean = false
  M.tick(g, 6)
  assert.ok(M.isWalking(M.staff(g, 1)!))
  M.tick(g, 45)
  assert.ok(M.behindBuilding(M.staff(g, 1)!))
  g = copy(g)
  const maid = M.staff(g, 1)!
  assert.ok(M.behindBuilding(maid))
  g.rooms[1].dirt[0] = 24
  assert.equal(M.clean(g, 301, 0, false, 1), '')
  assert.ok(!M.behindBuilding(maid))
  assert.ok(M.isWalking(maid))
  M.tick(g, 190)
  assert.ok(M.behindBuilding(maid))
  g.rooms[2].dirt[2] = 24
  g.autoClean = true
  M.tick(g, 4)
  assert.equal(maid.current?.room, 302)
  assert.ok(!M.behindBuilding(maid))
  M.tick(g, 180)
  assert.ok(M.behindBuilding(maid))
  assert.equal(g.rooms[2].dirt[2], 0)
})

test('check-in to each room starts at reception, climbs one or two flights and resumes from saved coordinates', () => {
  for (const n of M.numbers) {
    let g = M.createGame()
    g.actors[0].current = null
    g.actors[0].xy = [196, 461]
    g.rooms[0].dirt.fill(0)
    const guest = g.guests[0]
    assert.equal(M.serve(g, guest, n), '')
    M.tick(g, 30)
    const r = () => M.getRoom(g, n)
    const step = () => M.trip(g, r())!
    const receipt = g.money
    assert.equal(step().stage, 'checkin')
    assert.ok(Math.abs(step().point![0] - 144) < 0.001)
    assert.equal(step().point![1], 461)
    assert.ok(M.clean(g, n))
    assert.ok(M.rest(g, n))
    M.tick(g, 19)
    assert.equal(M.roomScene(g, r()).lit, false)
    assert.ok(step().point![1] < 461 && step().point![1] > 333)
    const mid = step().point
    g = copy(g)
    assert.deepEqual(step().point, mid)
    if (n !== 201) {
      M.tick(g, 17)
      assert.ok(step().point![1] < 333 && step().point![1] > 205)
    }
    M.tick(g, step().arrive - g.time + 1)
    assert.equal(M.roomScene(g, r()).lit, true)
    assert.equal(M.roomScene(g, r()).pose, 'window')
    assert.equal(g.money, receipt)
    assert.equal(g.history.length, 1)
  }
})

test('owner walks behind the hotel only when fully rested and full, then returns when a room opens', () => {
  let g = occupiedHotel()
  g.actors[0].energy = 99
  M.tick(g, 7)
  assert.ok(M.restingAtDesk(g.actors[0]))
  M.tick(g, 6)
  assert.equal(g.actors[0].energy, 100)
  assert.ok(M.isWalking(g.actors[0]))
  assert.ok(g.actors[0].xy[0] > M.desks[0][0] && g.actors[0].xy[0] < M.staffExit[0])
  const mid = g.actors[0].xy
  const interrupted = copy(g)
  interrupted.rooms[0].stay = null
  interrupted.rooms[0].dirt.fill(24)
  M.tick(interrupted, 1)
  assert.ok(interrupted.actors[0].xy[0] < mid[0])
  M.tick(g, 25)
  g = copy(g)
  const owner = g.actors[0]
  assert.ok(M.behindBuilding(owner))
  assert.equal(M.allJobs(g).length, 0)
  assert.equal(g.all.work, 0)
  g.rooms[1].stay = null
  g.rooms[1].dirt.fill(24)
  M.tick(g, 3)
  assert.ok(!M.behindBuilding(owner) && M.isWalking(owner))
  M.tick(g, 35)
  assert.ok(M.restingAtDesk(owner))
  assert.equal(owner.energy, 100)
})
test('the owner can leave the back of the hotel for work even while all rooms remain unavailable', () => {
  const g = allDirty()
  for (let i = 1; i < 3; i++) g.guests.push({ ...g.guests[0], id: ++g.seq, face: i })
  const owner = g.actors[0]
  owner.energy = 100
  M.tick(g, 25)
  assert.ok(M.behindBuilding(owner))
  const room = g.guests[0].room
  assert.equal(M.clean(g, room), '')
  assert.ok(!M.behindBuilding(owner) && M.isWalking(owner))
  assert.ok(M.availability(g).full)
  M.tick(g, 200)
  assert.ok(!M.getRoom(g, room).dirt.some(Boolean))
  assert.ok(M.isWalking(owner))
  M.tick(g, 35)
  assert.ok(M.restingAtDesk(owner))
  assert.ok(owner.energy < 100)
})
test('walk-ins turn around at the door of a full hotel without waiting or affecting service or sales', () => {
  let g = occupiedHotel()
  g.nextWalk = 1
  g.actors[0].energy = 100
  const { money, noteId } = g
  M.tick(g, 5)
  assert.equal(g.turnaways.length, 1)
  const pose = () => M.turnawayPosition(g, g.turnaways[0])!
  assert.equal(pose().dir, 1)
  assert.ok(pose().point[0] > 0 && pose().point[0] < 67)
  assert.equal(g.guests.length, 0)
  assert.equal(M.loungeGuests(g).length, 0)
  M.tick(g, 6)
  assert.equal(pose().point[1], 461)
  const before = pose()
  g = copy(g)
  assert.deepEqual(pose(), before)
  M.tick(g, 5)
  assert.equal(pose().dir, -1)
  M.tick(g, 12)
  assert.deepEqual(g.turnaways, [])
  assert.equal(g.guests.length, 0)
  assert.equal(g.money, money)
  assert.equal(g.noteId, noteId)
  assert.equal(g.history.length, 0)
  assert.ok(M.behindBuilding(g.actors[0]))
  assert.equal(M.allJobs(g).length, 0)
})

test('checkout clears the full sign before cleaning, allows one lounge hold and turns away the next walk-in', () => {
  const g = occupiedHotel()
  g.time = 1440 + 239
  g.nextWalk = g.time + 4
  for (const r of g.rooms.slice(1)) r.stay!.nights = 2
  assert.ok(M.availability(g).full)
  M.tick(g, 1)
  assert.equal(g.rooms[0].stay, null)
  assert.deepEqual(M.availability(g), { full: false, canWait: true })
  assert.equal(M.clean(g, 201), '')
  M.tick(g, 2)
  assert.ok(!M.availability(g).full)
  M.tick(g, 1)
  assert.equal(M.loungeGuests(g)[0].room, 201)
  assert.equal(g.turnaways.length, 0)
  assert.ok(M.availability(g).full)
  g.nextWalk = g.time + 1
  M.tick(g, 1)
  assert.equal(g.turnaways.length, 1)
  assert.equal(g.guests.length, 1)
  M.tick(g, 180)
  assert.ok(g.guests[0].lounge?.readyAt)
  assert.equal(M.serve(g, g.guests[0], 201), '')
})

test('an unassigned guest at the desk leaves if the last room is taken, booked and online guests stay', () => {
  const g = occupiedHotel()
  const v = g.rooms[0].stay!
  g.rooms[0].stay = null
  const first = { ...v, room: 0, rate: 0 }
  const second = { ...first, id: ++g.seq }
  const remote = { ...first, id: ++g.seq, online: true, due: 2 }
  g.guests.push(first, second, remote)
  M.tick(g, 1)
  assert.equal(g.guests.length, 3)
  assert.equal(M.serve(g, first, 201), '')
  M.tick(g, 1)
  assert.deepEqual(g.guests, [first, remote])
  assert.equal(g.turnaways[0].fromX, 144)
  assert.equal(M.turnawayPosition(g, g.turnaways[0])!.dir, -1)
  assert.equal(M.guestJob(g, first)?.room, 201)
  const confirmed = occupiedHotel()
  const arrival = confirmed.rooms[0].stay!
  confirmed.rooms[0].stay = null
  confirmed.rooms[0].dirt.fill(24)
  confirmed.guests.push({ ...arrival, online: true, booked: true })
  M.tick(confirmed, 5)
  assert.ok(M.availability(confirmed).full)
  assert.equal(confirmed.turnaways.length, 0)
  assert.ok(confirmed.guests[0].lounge)
})

test('earlier saves default to no departing visitors and invalid animations are rejected', () => {
  const file = JSON.parse(JSON.stringify(pack(M.createGame())))
  delete file.state.turnaways
  assert.deepEqual(parseFile(JSON.stringify(file)).turnaways, [])
  file.state.turnaways = [{ face: 1, since: 500 }]
  assert.throws(() => parseFile(JSON.stringify(file)))
})

function housekeeping() {
  const g = M.createGame()
  g.actors[0].current = null
  g.actors[0].xy = [196, 461]
  g.rooms[0].dirt.fill(24)
  g.guests = []
  g.nextWalk = 1500
  g.money = 12000
  return g
}

test('reception coverage allows an idle owner to clean, respects the setting and existing jobs', () => {
  const g = housekeeping()
  M.tick(g, 5)
  assert.ok(!g.actors[0].current)
  pay(g, 3)
  g.autoHelp = false
  M.tick(g, 10)
  assert.equal(g.actors[0].current, null)
  g.autoHelp = true
  assert.equal(M.rest(g, 0), '')
  M.tick(g, 120)
  assert.equal(g.actors[0].current?.kind, 'rest')
  M.tick(g, 121)
  assert.equal(g.actors[0].current?.kind, 'clean')
  assert.equal(g.actors[0].current?.room, 201)
  M.tick(g, 180)
  assert.ok(g.rooms[0].dirt.every((n) => n === 0))
  assert.equal(g.linen, 4)
  assert.equal(g.kits, 5)
})
test('automatic teamwork walks to two spots, saves and reloads one job, and uses one set of supplies', () => {
  let g = housekeeping()
  pay(g, 2)
  pay(g, 3)
  const solo = copy(g)
  solo.autoHelp = false
  M.tick(g, 16)
  assert.equal(
    g.rooms[0].dirt.reduce((a, b) => a + b, 0),
    120,
  )
  M.tick(g, 34)
  assert.equal(M.allJobs(g).length, 1)
  assert.ok(g.actors[0].current && g.actors[0].current === M.staff(g, 1)!.current)
  assert.notDeepEqual(g.actors[0].xy, M.staff(g, 1)!.xy)
  const job = g.actors[0].current!
  const before = job.done
  M.tick(g, 5)
  assert.equal(job.done - before, 10)
  const invalid = JSON.parse(JSON.stringify(pack(g)))
  invalid.state.actors[1].current.done += 1
  assert.throws(() => parseFile(JSON.stringify(invalid)))
  g = copy(g)
  assert.equal(g.actors[0].current, M.staff(g, 1)!.current)
  M.tick(g, 60)
  M.tick(solo, 115)
  assert.ok(solo.rooms[0].dirt.some(Boolean))
  assert.ok(g.rooms[0].dirt.every((n) => n === 0))
  assert.equal(M.allJobs(g).length, 0)
  assert.equal(g.linen, 4)
  assert.equal(g.kits, 5)
})
test('manual help shares work in either direction and the maid can finish an interrupted room', () => {
  for (const first of [0, 1]) {
    let g = housekeeping()
    pay(g, 2)
    g.autoClean = false
    assert.equal(M.clean(g, 201, -1, false, first), '')
    M.tick(g, 50)
    const done = M.roomTask(g, 201)!.done
    assert.equal(M.clean(g, 201, -1, false, 1 - first), '')
    assert.equal(M.allJobs(g).length, 1)
    assert.equal(M.roomTask(g, 201)!.done, done)
    assert.equal(M.rest(g, 0), '')
    g = copy(g)
    assert.equal(g.actors[0].held[0], M.staff(g, 1)!.current)
    M.tick(g, 180)
    assert.equal(g.actors[0].current?.kind, 'rest')
    assert.equal(g.actors[0].held.length, 0)
    assert.equal(M.roomTask(g, 201), undefined)
    assert.deepEqual(g.rooms[0].dirt, [0, 0, 0, 0, 0])
    assert.equal(g.linen, 4)
    assert.equal(g.kits, 5)
    assert.doesNotThrow(() => copy(g))
  }
})
test('shared cleaning reserves stock once and only completes the selected chore', () => {
  const g = housekeeping()
  pay(g, 2)
  g.autoClean = false
  g.linen = 0
  assert.ok(M.cleanTogether(g, 201, -1))
  assert.equal(M.allJobs(g).length, 0)
  g.linen = 1
  assert.equal(M.cleanTogether(g, 201, 1), '')
  g.rooms[1].dirt[1] = 24
  assert.ok(M.clean(g, 301, 1))
  M.tick(g, 100)
  assert.equal(g.linen, 0)
  assert.deepEqual(g.rooms[0].dirt, [24, 0, 24, 24, 24])
  assert.equal(g.kits, 6)
  assert.equal(M.allJobs(g).length, 0)
})
test('solo travelers, pairs and families share one room and one bill, companions follow the stair route', () => {
  const sizes = new Set<number>()
  const demo = M.createGame()
  for (let n = 0; n < 20; n++) {
    demo.nextWalk = demo.time + 1
    M.tick(demo, 1)
    for (const visitor of demo.guests) sizes.add(visitor.people)
    demo.guests = []
  }
  assert.deepEqual([...sizes].sort(), [1, 2, 3])
  for (const people of [1, 2, 3]) {
    let g = M.createGame()
    g.actors[0].current = null
    g.actors[0].xy = [196, 461]
    g.guests[0].people = people
    g.nextWalk = 1500
    assert.equal(M.serve(g, g.guests[0], 301), '')
    M.tick(g, 54)
    g = copy(g)
    const room = g.rooms[1]
    const points = Array.from({ length: people }, (_, i) => M.trip(g, room, i)!.point!)
    assert.equal(new Set(points.map((p) => p[1])).size, people)
    assert.equal(g.money, 2100)
    assert.equal(g.history[0].people, people)
    assert.equal(g.all.guests, 1)
    assert.equal(g.guests.length, 0)
    M.tick(g, 106)
    assert.equal(M.trip(g, room)?.stage, 'planned')
    M.tick(g, 100)
    assert.ok(M.trip(g, room)!.away)
    M.tick(g, 400)
    assert.ok(!M.trip(g, room)!.away)
    assert.equal(room.stay?.people, people)
    assert.equal(g.money, 2100)
  }
})

test('families start walking from their actual seats even with a full sofa and after reload', () => {
  let g = allDirty()
  const lead = g.guests[0]
  lead.people = 3
  for (let i = 1; i < 3; i++) g.guests.push({ ...lead, face: i, id: ++g.seq })
  M.tick(g, 1)
  const r = M.getRoom(g, lead.room)
  r.dirt.fill(0)
  lead.lounge!.readyAt = g.time
  const start = M.lobbyX(g, lead)
  assert.equal(M.serve(g, lead, r.no), '')
  M.tick(g, 30)
  g = copy(g)
  assert.equal(M.loungeGuests(g).length, 2)
  for (let i = 0; i < 3; i++) {
    const x = M.trip(g, M.getRoom(g, r.no), i)!.point![0]
    assert.ok(Math.abs(x - (start - i * M.seatSpacing(9))) < 0.001)
  }
})

test('couples and families can split up each day, with stable people, lighting, and room holds', () => {
  for (const people of [2, 3]) {
    const g = occupiedHotel()
    const v = g.rooms[1].stay!
    v.people = people
    v.face = 0
    v.nights = 8
    const groups = new Set()
    for (let day = 1; day <= 6; day++) {
      g.time = (day - 1) * 1440 + 120
      const room = g.rooms[1]
      const plan = M.trip(g, room)!
      const departing = plan.members
      groups.add(departing.length)
      if (people === 3) {
        assert.ok(!departing.includes(2) || departing.some((i) => i !== 2))
        assert.ok(departing.includes(2) || departing.length === 1)
      }
      const everyone = Array.from({ length: people }, (_, i) => i)
      const remaining = everyone.filter((i) => !departing.includes(i))
      assert.deepEqual(M.roomScene(g, room).present, everyone)
      for (const time of [plan.leave + 20, (plan.leave + plan.arrive) / 2, plan.arrive - 20]) {
        g.time = time
        const restored = copy(g)
        const r = restored.rooms[1]
        const scene = M.roomScene(restored, r)
        assert.deepEqual(scene.present, remaining)
        assert.equal(scene.lit, remaining.length > 0)
        assert.ok(M.availability(restored).full)
        assert.deepEqual(M.trip(restored, r)!.members, departing)
        for (const i of remaining) assert.equal(M.trip(restored, r, i), null)
        for (const i of departing) assert.ok(M.trip(restored, r, i)!.away)
        r.light = remaining.length ? 'off' : 'on'
        assert.equal(M.roomScene(restored, r).lit, remaining.length === 0)
      }
      g.time = plan.arrive + 1
      assert.deepEqual(M.roomScene(g, room).present, everyone)
      assert.ok(M.roomScene(g, room).lit)
      assert.equal(room.stay, v)
    }
    assert.deepEqual([...groups].sort(), people === 2 ? [1, 2] : [1, 2, 3])
  }
})

test('automatic cleaners divide available rooms first, then share the last room and its supplies', () => {
  let g = housekeeping()
  pay(g, 2)
  pay(g, 3)
  g.rooms[0].dirt = [0, 0, 0, 0, 8]
  g.rooms[1].dirt.fill(24)
  M.tick(g, 1)
  assert.equal(M.staff(g, 1)!.current!.room, 201)
  assert.equal(g.actors[0].current!.room, 301)
  assert.equal(M.allJobs(g).length, 2)
  M.tick(g, 85)
  assert.deepEqual(g.rooms[0].dirt, [0, 0, 0, 0, 0])
  assert.ok(g.actors[0].current && g.actors[0].current === M.staff(g, 1)!.current)
  assert.equal(g.actors[0].current!.room, 301)
  g = copy(g)
  M.tick(g, 92)
  assert.ok(!g.rooms[1].dirt.some(Boolean))
  assert.equal(g.linen, 4)
  assert.equal(g.kits, 4)
  assert.equal(M.allJobs(g).length, 0)
})
test('another dirty room splits automatic helpers mid-job without losing progress or a manual assignment', () => {
  let g = housekeeping()
  pay(g, 2)
  pay(g, 3)
  M.tick(g, 55)
  g = copy(g)
  const job = M.roomTask(g, 201)!
  assert.equal(M.cleaners(g, job).length, 2)
  const before = job.done
  g.rooms[1].dirt.fill(24)
  M.tick(g, 2)
  assert.equal(M.cleaners(g, job).length, 1)
  assert.ok(job.done > before)
  assert.ok(M.roomTask(g, 301))
  M.tick(g, 275)
  assert.equal(M.allJobs(g).length, 0)
  assert.equal(g.kits, 4)
  assert.equal(g.linen, 3)
  const manual = housekeeping()
  pay(manual, 2)
  pay(manual, 3)
  manual.rooms[1].dirt.fill(24)
  assert.equal(M.cleanTogether(manual, 201, -1), '')
  M.tick(manual, 12)
  assert.equal(M.cleaners(manual, M.roomTask(manual, 201)!).length, 2)
})
test('occupied upgrades wait for real checkout even on an outing, and a paid crew walks in before work', () => {
  let g = occupiedHotel()
  g.time = 350
  g.nextWalk = 4000
  g.money = 9000
  const r = () => M.getRoom(g, 301)
  assert.ok(M.trip(g, r())?.away)
  const price = r().rate
  pay(g, 1, 301)
  const paid = g.money
  assert.equal(paid, 9000 - M.costs[1])
  assert.ok(M.buy(g, 1, 301))
  assert.equal(g.money, paid)
  M.tick(g, 5)
  assert.equal(g.crew, null)
  assert.ok(!r().upgraded)
  assert.equal(M.renovation(g, 301)?.label, 'รอแขกเช็กเอาต์')
  g = copy(g)
  g.time = 1440 + 239
  M.tick(g, 1)
  assert.equal(r().stay, null)
  assert.equal(g.crew?.to, 301)
  assert.ok(M.clean(g, 301))
  assert.ok(M.rest(g, 301))
  assert.ok(M.cancelRenovation(g, 301))
  M.tick(g, 45)
  assert.ok(M.crewPositions(g).some((c) => c.walking && c.point[1] < 461))
  const positions = M.crewPositions(g)
  g = copy(g)
  assert.deepEqual(M.crewPositions(g), positions)
  assert.equal(M.estimate(r()), 650)
  M.tick(g, 95)
  assert.equal(M.crewPositions(g).filter((v) => v.working).length, 2)
  assert.equal(M.roomScene(g, r()).lit, true)
  const job = M.renovation(g, 301)!
  assert.ok(job.percent > 0 && job.percent < 100)
  g = copy(g)
  assert.deepEqual(M.renovation(g, 301), job)
  M.tick(g, 160)
  assert.ok(r().upgraded)
  assert.equal(M.estimate(r()), 950)
  assert.equal(r().rate, price)
  assert.equal(g.money, paid)
  assert.equal(g.renovations.length, 0)
  assert.equal(g.crew?.to, 0)
  assert.ok(r().dirt.some(Boolean))
  M.tick(g, 120)
  assert.equal(g.crew, null)
  assert.equal(M.clean(g, 301), '')
  assert.ok(M.buy(g, 1, 301))
  assert.equal(g.money, paid)
})
test('one crew visits ready rooms sequentially, skips occupied rooms and resumes the oldest when free', () => {
  let g = occupiedHotel()
  g.time = 1540
  g.nextWalk = 4000
  g.money = 12000
  g.rooms[0].stay = null
  g.rooms[2].stay = null
  for (const n of [301, 201, 302]) pay(g, 1, n)
  assert.ok(M.availability(g).full)
  assert.equal(g.crew, null)
  assert.ok(g.rooms.every((r) => !r.upgraded))
  const order = []
  for (let i = 0; i < 1000; i++) {
    M.tick(g, 1)
    if (g.crew?.to && g.crew.to !== order.at(-1)) order.push(g.crew.to)
    if (i % 51 === 0) g = copy(g)
    assert.ok(g.rooms.filter((r) => M.renovation(g, r.no)?.working).length <= 1)
  }
  assert.deepEqual(order, [201, 301, 302])
  assert.ok(g.rooms.every((r) => r.upgraded))
  assert.equal(g.money, 12000 - 3 * M.costs[1])
  assert.equal(g.crew, null)
  assert.equal(g.log.length, 3)
})
test('queued rooms cannot be resold, cancellation refunds once and existing reservations are honored', () => {
  const g = housekeeping()
  g.rooms[0].dirt.fill(0)
  const v = M.createGame().guests[0]
  v.id = ++g.seq
  g.guests.push(v)
  const cash = g.money
  pay(g, 1, 201)
  assert.ok(!M.free(g, g.rooms[0], v))
  assert.ok(!M.free(g, g.rooms[0], { ...v, online: true, due: 3 }))
  assert.equal(M.cancelRenovation(g, 201), '')
  assert.equal(g.money, cash)
  assert.ok(M.cancelRenovation(g, 201))
  assert.equal(g.money, cash)
  assert.ok(M.free(g, g.rooms[0], v))
  Object.assign(v, { online: true, booked: true, room: 201, rate: 800 })
  pay(g, 1, 201)
  M.tick(g, 4)
  assert.equal(g.crew, null)
  assert.equal(M.serve(g, v, 201), '')
  M.tick(g, 31)
  assert.equal(g.rooms[0].stay?.id, v.id)
  assert.equal(g.crew, null)
  assert.equal(g.money, cash + 800 - M.costs[1])
})
test('older saves need no crew data, duplicate queue entries and invalid crew destinations are rejected', () => {
  const file = JSON.parse(JSON.stringify(pack(M.createGame())))
  delete file.state.renovations
  delete file.state.crew
  const restored = parseFile(JSON.stringify(file))
  assert.equal(restored.crew, null)
  assert.deepEqual(restored.renovations, [])
  file.state.renovations = [201, 201]
  assert.throws(() => parseFile(JSON.stringify(file)))
  file.state.renovations = [301]
  file.state.crew = { from: 0, to: 302, started: 0 }
  assert.throws(() => parseFile(JSON.stringify(file)))
})

function bookedOut(kind: number, automatic: boolean) {
  const g = housekeeping()
  pay(g, 0)
  pay(g, 3)
  g.autoBook = automatic
  g.nextNet = 9000
  const request = {
    ...M.createGame().guests[0],
    id: ++g.seq,
    kind,
    online: true,
    nights: 2,
    due: 2,
    eta: 630,
    expires: 400,
    requestedAt: 0,
  }
  g.guests.push(request)
  for (const room of M.numbers) {
    g.reservations.push({ ...request, id: ++g.seq, booked: true, room, rate: 650, bookedAt: 0 })
  }
  return g
}
test('a clerk declines a full request or reschedules the entire stay with approval policy intact', () => {
  const fixed = bookedOut(2, false)
  M.tick(fixed, 1)
  assert.equal(fixed.guests.length, 0)
  assert.equal(fixed.reservations.length, 3)
  assert.equal(fixed.bookingUpdates[0].next, 0)
  let manual = bookedOut(1, false)
  M.tick(manual, 1)
  manual = copy(manual)
  const shifted = manual.guests[0]
  assert.equal(shifted.due, 4)
  assert.equal(shifted.originalDue, 2)
  assert.equal(shifted.booked, false)
  assert.equal(M.bookingDay(manual, 4).length, 0)
  assert.equal(M.book(manual, shifted, 302), '')
  assert.equal(M.bookingDay(manual, 4)[0].eta, 630)
  const auto = bookedOut(0, true)
  const before = auto.money
  M.tick(auto, 8)
  assert.equal(auto.guests.length, 0)
  assert.equal(auto.reservations.length, 4)
  assert.equal(M.bookingDay(auto, 2).length, 3)
  assert.equal(M.bookingDay(auto, 4).length, 1)
  assert.equal(auto.money, before)
  assert.doesNotThrow(() => copy(auto))
})
test('arrival calendar uses individual confirmed times, even after a reload and actual check-in', () => {
  let g = housekeeping()
  pay(g, 0)
  g.nextNet = 5000
  g.nextWalk = 5000
  for (const [i, room] of [301, 302].entries()) {
    const v = {
      ...M.createGame().guests[0],
      id: ++g.seq,
      online: true,
      due: 2,
      eta: i ? 390 : 660,
      expires: 330,
    }
    g.guests.push(v)
    assert.equal(M.book(g, v, room), '')
  }
  g = copy(g)
  assert.deepEqual(
    M.bookingDay(g, 2).map((v) => v.room),
    [302, 301],
  )
  g.time = 1440 + 389
  assert.equal(g.guests.length, 0)
  M.tick(g, 1)
  assert.equal(g.guests[0].room, 302)
  assert.ok(M.bookingDay(g, 2)[0].waiting)
  assert.equal(M.waitLeft(g, g.guests[0]), 300)
  assert.equal(M.serve(g, g.guests[0], 302), '')
  M.tick(g, 40)
  const rows = M.bookingDay(copy(g), 2)
  assert.equal(rows[0].actual, 1440 + 420)
  assert.equal(rows[0].bookedAt, 0)
  assert.equal(rows.length, 2)
  assert.equal(g.reservations.length, 1)
  M.tick(g, 230)
  assert.equal(g.guests[0].room, 301)
  assert.equal(M.timeText(rows[1].eta), '17:00')
})
test('walk-ins and confirmed arrivals release unclean rooms and walk out when their wait limit expires', () => {
  for (const confirmed of [false, true]) {
    let g = allDirty()
    if (confirmed)
      Object.assign(g.guests[0], { booked: true, room: 301, rate: 650, online: true, arrivedAt: undefined })
    g.linen = 0
    M.tick(g, 2)
    assert.equal(M.loungeGuests(g).length, 1)
    const no = g.guests[0].room
    assert.ok(M.clean(g, no))
    const limit = g.guests[0].expires
    g = copy(g)
    M.tick(g, limit - g.time - 1)
    assert.equal(M.waitLeft(g, g.guests[0]), 1)
    M.tick(g, 1)
    assert.equal(g.guests.length, 0)
    assert.ok(!M.waitingForRoom(g, no))
    assert.equal(g.turnaways.length, 1)
    assert.equal(g.history.length, 0)
    assert.equal(g.money, 1450)
    assert.doesNotThrow(() => copy(g))
  }
})
test('stock warnings include reserved supplies once and clear on laundry and replenishment', () => {
  let g = housekeeping()
  pay(g, 2)
  g.autoClean = false
  g.linen = 3
  g.kits = 3
  g.dirty = 4
  assert.equal(M.stock(g).alerts.length, 0)
  assert.equal(M.cleanTogether(g, 201, -1), '')
  assert.equal(M.stock(g).alerts.length, 2)
  assert.equal(M.stock(g).linen, 2)
  M.tick(g, 120)
  g = copy(g)
  assert.equal(M.stock(g).kits, 2)
  pay(g, 5)
  pay(g, 4)
  assert.equal(M.stock(g).alerts.length, 0)
})
test('individual routines differ within a family and retain actions, positions and hours on reload', () => {
  const g = occupiedHotel()
  const room = g.rooms[1]
  room.stay!.people = 3
  const actions = new Set()
  let separate = 0
  for (let time = 80; time < 920; time += 8) {
    g.time = time
    const state = M.roomScene(g, room)
    const loaded = copy(g)
    assert.deepEqual(M.roomScene(loaded, loaded.rooms[1]).routines, state.routines)
    if (new Set(state.routines.map((v) => v.activity)).size > 1) separate++
    for (const p of state.routines) actions.add(p.activity)
  }
  assert.ok(separate > 20)
  for (const name of ['read', 'tea', 'phone', 'photo', 'stretch', 'play', 'walk'])
    assert.ok(actions.has(name), name)
})
