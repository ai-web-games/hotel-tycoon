import { openLegacy } from './legacy.mjs'
import { ensureNames } from '../src/identity.ts'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { createGame, tick, buy } from '../src/game.ts'
import { pack } from '../src/storage.ts'
const url = process.env.GAME_URL || new URL('../dist/Hotel-Tycoon.html', import.meta.url).href
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const errors = []
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    acceptDownloads: true,
  })
  const p = await context.newPage()
  p.on('pageerror', (e) => {
    errors.push(e)
    console.log(e.message)
  })
  p.setDefaultTimeout(3500)
  await mkdir('test-results', { recursive: true })
  const act = async (s) => {
    await p
      .locator('[data-act="' + s + '"]:visible:not([inert] *)')
      .first()
      .click()
    if (/^(new|load|recover|install):/.test(s))
      await p.locator('[data-act="' + s + '"]').waitFor({ state: 'hidden' })
    if (s.startsWith('setname:')) await p.locator('#name').waitFor({ state: 'hidden' })
  }
  const snap = async (name) => {
    await p.waitForTimeout(230)
    await p.screenshot({ path: 'test-results/' + name + '.png' })
  }
  const money = () => p.locator('#money').innerText()
  const upload = async (slot, data) => {
    await act('import:' + slot)
    await p.locator('#file').setInputFiles({
      name: 'test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    })
  }
  const openSlots = async () => {
    await act('pause')
    await act('slots')
  }
  await p.goto(url)
  await openLegacy(p)
  await p.waitForTimeout(350)
  await snap('hotel')
  assert.equal(await p.evaluate(() => innerWidth), 390)
  assert.equal(await p.locator('#waiting .person').count(), 2)
  await p.locator('#bell').click()
  await act('guest:1')
  assert.match(await p.locator('#content').innerText(), /มาคู่ 2 คน|กลุ่มเพื่อน 2 คน/)
  await snap('guest')
  assert.equal(await p.locator('#clock').textContent(), '06:00')
  await act('offer:1:301')
  await act('serve:1:301:1')
  await p.waitForTimeout(2200)
  await act('queue')
  assert.match(await p.locator('#content').textContent(), /75%/)
  await snap('queue')
  await p.waitForTimeout(300)
  await p.reload()
  await p.waitForTimeout(420)
  await act('clock')
  await act('speed:8')
  await p.locator('#traveler301 .walking').first().waitFor({ timeout: 5000 })
  await act('clock')
  await act('speed:1')
  await p.waitForFunction(() => {
    const node = document.querySelector('#traveler301 > g')
    if (!node) return false
    const y = node.transform.baseVal.getItem(0).matrix.f
    return y > 350 && y < 439
  })
  await snap('stairs')
  assert.equal(await p.locator('#traveler301 .walking').count(), 2)
  await act('pause')
  assert.equal(await money(), '฿2,100')
  const [download] = await Promise.all([p.waitForEvent('download'), act('download')])
  const data = JSON.parse(await readFile(await download.path(), 'utf8'))
  assert.equal(data.state.history.length, 1)
  await act('slots')
  await act('slot:1')
  await upload(1, pack(createGame()))
  await act('install:1')
  assert.equal(await money(), '฿1,450')
  await openSlots()
  await act('slot:2')
  await upload(2, { bad: true })
  await p.waitForSelector('#notice:visible')
  assert.match(await p.locator('#notice').textContent(), /ไฟล์/)
  await upload(2, data)
  await act('install:2')
  await openSlots()
  assert.equal(await money(), '฿2,100')
  await snap('slots')
  await act('slot:1')
  await act('rename:1')
  await p.locator('#name').fill('ริมฟ้า')
  await act('setname:1')
  await act('back')
  assert.ok((await p.locator('#content').innerText()).includes('ริมฟ้า'))
  await act('slot:1')
  await act('delete:1')
  await act('back')
  const game = createGame('เกือบครบสัปดาห์')
  for (let i = 0; i < 6; i++) {
    tick(game, 1440)
    game.report = null
  }
  tick(game, 1439)
  await upload(1, pack(game))
  await act('install:1')
  await p.waitForTimeout(600)
  assert.ok(await p.locator('#veil').isHidden())
  await act('ledger')
  await act('week')
  await snap('summary')
  await p.reload()
  await p.waitForTimeout(500)
  assert.ok(await p.locator('#veil').isHidden())
  await act('clock')
  assert.match(await p.locator('#content').innerText(), /วันที่ 8/)
  await act('close')
  await openSlots()
  await act('slot:1')
  await act('restore:1:1')
  await act('recover:1:1')
  await act('pause')
  assert.match(await p.locator('#content').textContent(), /ริมฟ้า/)
  await act('slots')
  await act('slot:0')
  await act('load:0')
  assert.equal(await money(), '฿2,100')
  await act('clock')
  await act('speed:1')
  await snap('occupied')
  await p.setViewportSize({ width: 320, height: 568 })
  await p.waitForTimeout(100)
  assert.equal(await p.evaluate(() => innerWidth), 320)
  await snap('compact')
  await act('manage')
  await act('invest')
  await snap('invest')
  assert.ok(
    await p.evaluate(
      () => document.querySelector('#content').scrollWidth <= document.querySelector('#content').clientWidth,
    ),
  )
  // Leave an older tab paused while another tab updates the same hotel.
  await act('close')
  await act('pause')
  await p.waitForTimeout(200)
  const newer = await context.newPage()
  newer.setDefaultTimeout(3500)
  await newer.goto(url)
  await newer.waitForTimeout(320)
  await newer.locator('.r201').click()
  await newer.locator('#price').fill('815')
  await newer.locator('[data-act="rate:201"]').click()
  await newer.waitForTimeout(300)
  await newer.locator('[data-act="pause"]').click()
  await newer.waitForTimeout(200)
  await p.bringToFront()
  await act('close')
  await p.waitForTimeout(240)
  await act('pause')
  await p.locator('#title').filter({ hasText: 'บันทึกไม่สำเร็จ' }).waitFor()
  await p.reload()
  await p.waitForTimeout(360)
  await p.locator('.r201').click()
  assert.equal(await p.locator('#price').inputValue(), '815')
  await newer.close()
  // Load the same hotel at dusk with three travelers. Keep one lamp on by hand.
  await p.setViewportSize({ width: 390, height: 844 })
  await act('close')
  await openSlots()
  await act('slot:2')
  const night = createGame('ใต้แสงจันทร์')
  night.time = 940
  night.nextWalk = 1500
  night.actors[0].current = null
  night.actors[0].xy = [186, 461]
  const [guest] = night.guests.splice(0)
  night.rooms.forEach((room, i) => {
    room.dirt.fill(0)
    room.stay = {
      ...guest,
      id: ++night.seq,
      face: [4, 0, 1][i],
      people: [2, 3, 1][i],
      rate: room.rate,
      room: room.no,
      checkedInAt: 100,
    }
  })
  night.rooms[2].light = 'on'
  await upload(2, pack(night))
  await act('install:2')
  await p.locator('#suite301[data-pose="walk"]').waitFor()
  await p.locator('#suite301.unlit[data-pose="sleep"]').waitFor()
  await p.waitForTimeout(520)
  await snap('night')
  assert.equal(await p.locator('.suite.unlit').count(), 2)
  assert.equal(await p.locator('.suite .breathing').count(), 3)
  await act('room:302')
  await snap('lights')
  await act('light:302:2')
  assert.equal(await p.locator('.suite.unlit').count(), 3)
  await act('light:302:0')
  assert.equal(await p.locator('.suite.unlit').count(), 3)
  await act('close')
  await act('room:301')
  await act('light:301:1')
  await act('close')
  await p.waitForTimeout(320)
  await p.reload()
  await p.locator('#suite301[data-pose="sleep"]:not(.unlit)').waitFor()
  assert.equal(await p.locator('#suite302.unlit').count(), 1)
  await act('room:301')
  assert.equal(await p.getAttribute('[data-act="light:301:1"]', 'aria-pressed'), 'true')
  await act('light:301:0')
  await act('close')
  await p.waitForTimeout(600)
  await snap('sleep')
  const install = async (state) => {
    await openSlots()
    await act('slot:1')
    await upload(1, pack(state))
    await act('install:1')
    await p.waitForTimeout(300)
  }
  const deskBookings = createGame('ปฏิทินริมทะเล')
  deskBookings.time = 81
  deskBookings.money = 10000
  deskBookings.actors[0].current = null
  deskBookings.actors[0].xy = [196, 461]
  deskBookings.rooms[0].dirt.fill(0)
  deskBookings.nextWalk = 2000
  deskBookings.linen = 1
  deskBookings.kits = 1
  deskBookings.dirty = 4
  buy(deskBookings, 0)
  deskBookings.nextNet = 2200
  const request = deskBookings.guests[0]
  Object.assign(request, { online: true, due: 3, requestedAt: 72, eta: 630, expires: 375, budget: 1000 })
  for (const [i, n] of [201, 301].entries()) {
    deskBookings.reservations.push({
      ...request,
      id: ++deskBookings.seq,
      room: n,
      booked: true,
      face: i + 1,
      people: i + 2,
      bookedAt: 76 + i,
      rate: 800,
      eta: 390 + i * 120,
      due: 2,
    })
  }
  await install(deskBookings)
  assert.equal(await p.locator('#supplyDot').innerText(), '2')
  assert.equal(await p.locator('#dot').innerText(), '3')
  await p.locator('#bookingTap').click()
  await snap('booking')
  assert.match(await p.locator('#content').innerText(), /12:30/)
  assert.match(await p.locator('#content').innerText(), /14:30/)
  await act('bookDay:3')
  await act('guest:1')
  await act('book:1:302')
  assert.match(await p.locator('#content').innerText(), /16:30/)
  await act('close')
  await act('service')
  await snap('alerts')
  await act('stock')
  await act('buy:5')
  await act('buy:4')
  await act('close')
  assert.equal(await p.locator('#supplyDot').textContent(), '')
  assert.equal(await p.locator('#dot').textContent(), '')
  await p.reload()
  await p.locator('#bookingTap').click()
  await act('bookDay:3')
  assert.match(await p.locator('#content').innerText(), /ห้อง 302/)
  await act('close')
  const life = structuredClone(night)
  life.time = 180
  life.speed = 1
  await install(life)
  await snap('routines')
  const activities = await p
    .locator('[data-activity]')
    .evaluateAll((els) => els.map((el) => el.dataset.activity))
  assert.ok(new Set(activities).size >= 3)
  const tour = structuredClone(night)
  tour.time = 226
  tour.actors[0].xy = [196, 461]
  tour.actors[0].energy = 58
  await install(tour)
  await p.locator('#traveler301 .walking').first().waitFor()
  assert.ok(await p.locator('#task').isHidden())
  assert.ok(await p.locator('#full').isVisible())
  assert.equal(await p.locator('#traveler301 .person').count(), 2)
  assert.equal(await p.locator('#traveler301 .kid').count(), 1)
  assert.equal(await p.locator('#tenant301 .person').count(), 1)
  assert.equal(await p.locator('#suite301.unlit').count(), 0)
  await snap('trip')
  await act('room:301')
  assert.match(await p.locator('#content').innerText(), /กลับถึงห้อง/)
  assert.match(await p.locator('#content').innerText(), /ในห้อง 1 คน · ข้างนอก 2 คน/)
  await snap('outing-info')
  await act('close')
  const rested = structuredClone(tour)
  rested.actors[0].energy = 99.5
  rested.speed = 1
  await install(rested)
  await p.locator('#actor0 .walking').waitFor({ timeout: 3500 })
  await p.locator('#actor0[data-draw="behind"]').waitFor({ state: 'attached', timeout: 4000 })
  assert.ok(await p.locator('#ownerRest').isHidden())
  assert.equal(await p.locator('#actor0 .person').count(), 0)
  assert.ok(await p.locator('#full').isVisible())
  await snap('behind')
  const soldOut = structuredClone(rested)
  soldOut.actors[0].energy = 100
  soldOut.actors[0].xy = [360, 461]
  soldOut.time = 155
  soldOut.nextWalk = 160
  await install(soldOut)
  await p.locator('#turnaways .walking').first().waitFor()
  const direction = async (dir) =>
    p.waitForFunction(
      (dir) => {
        const m = document.querySelector('#turnaways > g')?.transform.baseVal.consolidate()?.matrix
        return m && Math.sign(m.a) === dir && m.e > 42
      },
      dir,
      { timeout: 4000 },
    )
  await direction(1)
  await snap('full')
  await direction(-1)
  assert.ok(await p.locator('#full').isVisible())
  assert.ok(await p.locator('#bell').isHidden())
  assert.equal(await p.locator('#seatCount').textContent(), '')
  assert.equal(await p.locator('#dot').textContent(), '')
  assert.equal(await p.locator('#waiting .person').count(), 0)
  await p.locator('#turnaways .walking').first().waitFor({ state: 'detached' })
  assert.ok(await p.locator('#bell').isHidden())
  const waiting = createGame('ลานพักใจ')
  waiting.actors[0].xy = [196, 461]
  waiting.actors[0].current = null
  waiting.actors[0].energy = 56
  waiting.rooms.forEach((r) => r.dirt.fill(24))
  waiting.guests[0].people = 3
  waiting.guests.push({ ...waiting.guests[0], id: ++waiting.seq, face: 1, people: 2 })
  await install(waiting)
  await p.locator('#seatCount').filter({ hasText: 'รอ 2' }).waitFor()
  assert.ok(await p.locator('#full').isHidden())
  await snap('waiting')
  await p.locator('#lounge').click()
  await snap('lounge')
  await act('room:301')
  await act('clean:301:-1')
  await act('doClean:301:-1:1')
  await p.locator('#task:visible').waitFor()
  assert.ok(await p.locator('#full').isHidden())
  await p.waitForTimeout(400)
  await p.reload()
  await p.locator('#task:visible').waitFor()
  await p.locator('#lounge').click()
  assert.ok((await p.locator('#content').innerText()).includes(waiting.guests[0].names[0].first))
  await act('close')
  await act('clock')
  await act('speed:8')
  await p.locator('#lounge.ready').waitFor({ timeout: 7000 })
  await p.locator('#lounge').click()
  await act('guest:1')
  await act('offer:1:301')
  await act('serve:1:301:1')
  await p.locator('#task').waitFor({ state: 'hidden', timeout: 6000 })
  assert.equal(await money(), '฿2,100')
  await p.locator('#traveler301 .walking').first().waitFor()
  assert.equal(await p.locator('#tenant301 .person').count(), 0)
  await p.locator('#ownerRest').click()
  assert.match(await p.locator('#content').innerText(), /พักหลังเคาน์เตอร์/)
  await act('close')
  const staffed = createGame('ริมอ่าว')
  staffed.actors[0].current = null
  staffed.actors[0].xy = [196, 461]
  staffed.rooms[0].dirt.fill(0)
  staffed.money = 5000
  staffed.speed = 2
  staffed.guests = []
  staffed.nextWalk = 1441
  await install(staffed)
  await act('manage')
  await act('invest')
  for (const key of ['team:hire', 'team:offer:1', 'team:agency:1', 'team:agencyNow:1', 'close'])
    await act(key)
  const hired = '#actor' + (staffed.seq + 101)
  await p.locator(hired + ' .walking').waitFor()
  await p.locator(hired + '[data-draw="behind"]').waitFor({ state: 'attached' })
  assert.equal(await p.locator(hired + ' .person').count(), 0)
  assert.ok(await p.locator('#task').isHidden())
  await snap('idle')
  await act('manage')
  await act('staff')
  assert.match(await p.locator('#content').innerText(), /พักหลังตึก/)
  await act('close')
  const team = createGame('บ้านครอบครัว')
  team.money = 12000
  team.actors[0].current = null
  team.actors[0].xy = [196, 461]
  team.guests[0].people = 3
  team.guests[0].relation = 'family'
  delete team.guests[0].names
  ensureNames(team.guests[0], 123, 0)
  team.rooms[0].dirt.fill(24)
  team.nextWalk = 1500
  buy(team, 2)
  buy(team, 3)
  team.autoDesk = false
  team.autoClean = false
  team.autoHelp = false
  team.speed = 2
  await install(team)
  const facingLeft = (role) =>
    p.locator('#actor' + role).evaluate((el) => el.transform.baseVal.consolidate().matrix.a < 0)
  assert.ok(await facingLeft(2))
  assert.ok(await facingLeft(0))
  assert.equal(await p.locator('#waiting .person').count(), 3)
  assert.equal(await p.locator('#waiting .kid').count(), 1)
  await snap('family')
  await p.locator('#bell').click()
  await act('guest:1')
  assert.match(await p.locator('#content').innerText(), /ผู้ใหญ่ 2 คน · เด็ก 1 คน/)
  await act('close')
  await act('room:201')
  await act('clean:201:-1')
  await act('doClean:201:-1:3')
  await p.locator('#actor1 .clean').waitFor({ timeout: 5000 })
  await p.locator('#actor0 .clean').waitFor({ timeout: 5000 })
  await snap('team')
  await act('room:201')
  assert.match(await p.locator('#content').innerText(), /เจ้าของและแม่บ้าน/)
  await act('close')
  await act('clock')
  await act('speed:8')
  await p.locator('#task').waitFor({ state: 'hidden', timeout: 5000 })
  await act('clock')
  await act('speed:1')
  await act('service')
  await act('guest:1')
  await act('offer:1:301')
  await act('serve:1:301:2')
  await p.locator('#traveler301 .kid').waitFor({ timeout: 6500 })
  await p.waitForFunction(
    () => document.querySelector('#traveler301 > g')?.transform.baseVal.getItem(0).matrix.f < 335,
    {},
    { timeout: 5500 },
  )
  await snap('family-stairs')
  await p.locator('#tenant301 .kid').waitFor({ timeout: 6000 })
  assert.equal(await p.locator('#tenant301 .person').count(), 3)
  await snap('family-room')
  const automatic = structuredClone(team)
  automatic.autoClean = true
  automatic.guests = []
  await install(automatic)
  await act('manage')
  await act('staff')
  await act('toggle:autoHelp')
  assert.match(await p.locator('[data-act="toggle:autoHelp"]').innerText(), /เปิด/)
  await act('close')
  await p.locator('#actor0 .clean').waitFor({ timeout: 5000 })
  await p.locator('#actor1 .clean').waitFor({ timeout: 5000 })
  assert.match(await p.locator('#job').innerText(), /ช่วยกันเก็บห้อง 201/)
  await p.reload()
  await p.locator('#actor0 .clean').waitFor()
  await p.locator('#actor1 .clean').waitFor()
  assert.equal(await p.locator('#count').innerText(), 'คิว 0')
  const site = createGame('ทะเลใส')
  site.money = 10000
  site.time = 1540
  site.nextWalk = 4000
  site.actors[0].xy = [196, 461]
  site.actors[0].current = null
  site.rooms[0].dirt.fill(0)
  site.rooms[1].stay = { ...site.guests.shift(), room: 301, rate: 650, checkedInAt: 320 }
  await install(site)
  await act('room:301')
  await act('upgrade:301')
  assert.match(await p.locator('#content').innerText(), /รอแขกเช็กเอาต์/)
  await snap('booking-crew')
  await act('buy:1:301')
  assert.equal(await money(), '฿7,850')
  assert.equal(await p.locator('#contractors .person').count(), 0)
  await act('room:201')
  await act('upgrade:201')
  await act('buy:1:201')
  await p.locator('#contractors .walking').first().waitFor()
  await act('queue')
  assert.match(await p.locator('#content').innerText(), /ทีมช่างภายนอก/)
  await snap('crew-queue')
  await act('close')
  await p.waitForFunction(
    () => document.querySelector('#contractors > g')?.transform.baseVal.getItem(0).matrix.f < 424,
    null,
    { timeout: 6500 },
  )
  await snap('crew-stairs')
  await p.locator('#contractors .repair').first().waitFor({ timeout: 4600 })
  assert.equal(await p.locator('#contractors .repair').count(), 2)
  await snap('renovation')
  await act('clock')
  await act('speed:8')
  await p.waitForTimeout(730)
  await p.reload()
  await p.locator('#contractors .repair').first().waitFor()
  assert.equal(await money(), '฿5,700')
  await p.locator('#chip201:not(.renovating)').waitFor({ timeout: 5000 })
  await p.locator('#contractors .repair').first().waitFor()
  assert.ok(await p.locator('#chip301.renovating').isVisible())
  await act('room:301')
  assert.match(await p.locator('#content').innerText(), /กำลังปรับปรุง/)
  await snap('crew-progress')
  await act('close')
  await p.locator('#chip301:not(.renovating)').waitFor({ timeout: 5000 })
  await p.locator('#contractors .person').first().waitFor({ state: 'detached', timeout: 3200 })
  await act('room:301')
  assert.match(await p.locator('#content').innerText(), /ปรับปรุงแล้ว/)
  assert.equal(await money(), '฿5,700')
  await act('close')
  const split = structuredClone(automatic)
  split.autoHelp = true
  split.rooms[1].dirt.fill(24)
  await install(split)
  await p.locator('#actor0 .clean').waitFor({ timeout: 6000 })
  await p.locator('#actor1 .clean').waitFor({ timeout: 6000 })
  const actorFloor = (role) =>
    p.locator('#actor' + role).evaluate((el) => el.transform.baseVal.getItem(0).matrix.f)
  assert.notEqual(await actorFloor(0), await actorFloor(1))
  await snap('split')
  assert.deepEqual(errors, [])
  console.log(
    'PASS mobile gameplay, interruption, reload, 3 slots, file transfer, recovery, weekly summary, day 8, compact layout, two-tab conflict, bedtime & individual light switches, trips, lounge, full sign and walk-ins turning away, owner retreats after full rest, auto-rest, maid and guest stairs, couples, families, desk direction, shared and split cleaning, contractor queue, renovation after checkout, Booking calendar, supplies, individual routines',
  )
} finally {
  await browser.close()
}
