import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { pack, parseFile } from '../src/storage.ts'
import { newGame } from '../src/market.ts'
import { install } from '../src/grounds.ts'
import * as X from '../src/world.ts'
import { openLegacy } from './legacy.mjs'
import * as Deck from '../src/terrace.ts'
import * as Street from '../src/street.ts'
import * as M from '../src/game.ts'

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const context = await browser.newContext({
  viewport: { width: 428, height: 926 },
  isMobile: true,
  hasTouch: true,
  acceptDownloads: true,
})
const errors = []
context.on('weberror', (e) => errors.push(e.error().message))
const p = await context.newPage()
const url = process.env.GAME_URL || new URL('../dist/Hotel-Tycoon.html', import.meta.url).href
p.setDefaultTimeout(4000)
const tap = async (...acts) => {
  for (const act of acts)
    await p
      .locator('[data-act="' + act + '"]:visible:not([inert] *)')
      .first()
      .tap()
}
const snap = async (name) => {
  await p.waitForTimeout(190)
  await p.screenshot({ path: 'test-results/growth-' + name + '.png', animations: 'disabled' })
}
const preview = async (slot) => {
  await tap('pause', 'slots', 'slot:' + slot, 'import:' + slot)
}
const office = async () => {
  await p.fill('#companyName', 'มะลิ โฮเทล')
  await tap('market:name', 'market:level:0', 'market:first:1', 'market:confirm:1')
  await p.waitForSelector('#campus:visible')
}
const records = async () =>
  p.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hotel-tycoon')
        open.onsuccess = () => {
          const req = open.result.transaction('hotels').objectStore('hotels').getAll()
          req.onsuccess = () => {
            open.result.close()
            resolve(req.result)
          }
        }
      }),
  )
try {
  await mkdir('test-results', { recursive: true })
  await p.goto(url)
  await p.waitForSelector('#companyName')
  assert.match(await p.locator('#top .release').innerText(), /^v\d+\.\d+\.\d+$/)
  const suggested = await p.inputValue('#companyName')
  assert.ok(suggested)
  await tap('market:random')
  assert.notEqual(await p.inputValue('#companyName'), suggested)
  assert.equal((await records()).length, 0)
  await office()
  assert.equal(await p.locator('nav button').count(), 4)
  assert.ok(await p.locator('body.eco').count())
  const nav = async (name) => p.locator('nav [data-act="' + name + '"]').tap()
  assert.equal(await p.locator('#shortcuts, #foldShortcuts').count(), 0)
  assert.equal(await p.locator('.mapTools button').count(), 3)
  assert.equal(await p.locator('#structure .terrace').count(), 1)
  for (const [width, height] of [
    [320, 568],
    [1905, 942],
    [428, 926],
  ]) {
    await p.setViewportSize({ width, height })
    const rail = await p.locator('#structure .terrace').boundingBox()
    const picker = await p.locator('.mapTools').boundingBox()
    const clock = await p.locator('#clock').boundingBox()
    const day = await p.locator('#day').boundingBox()
    assert.ok(rail.y >= picker.y + picker.height, 'picker clears terrace')
    assert.ok(clock.y + clock.height <= day.y, 'date under clock')
    assert.ok(await p.locator('header').evaluate((el) => el.scrollWidth <= el.clientWidth))
    if (width === 320) await snap('small')
  }
  await snap('hotel')
  await tap('room:201', 'close')
  for (const [name, actions] of [
    ['hotel', ['x:plan', 'grounds:lift', 'rooms']],
    ['service', ['stock', 'jobs', 'grounds:home', 'service']],
    ['team', ['staff', 'team', 'queue']],
    ['manage', ['ledger', 'market:buy', 'x:network', 'pause']],
  ]) {
    await nav(name)
    await snap(name + '-menu')
    for (const action of actions) {
      await p.locator('#content [data-act="' + action + '"]').tap()
      await p.waitForSelector('#sheet:not(.simpleSheet)')
      await tap('back')
    }
    await tap('close')
  }
  await tap('zones', 'goZone:-1')
  assert.equal(await p.locator('#centreName').innerText(), 'บริการฝั่งซ้าย')
  await p.locator('[data-pan="1"]').tap()
  assert.equal(await p.locator('#centreName').innerText(), 'ตึกหลัก')
  const area = await p.locator('#campus').boundingBox()
  await p.mouse.move(area.x + 255, area.y + 180)
  await p.mouse.down()
  await p.mouse.move(area.x + 160, area.y + 181, { steps: 6 })
  await p.mouse.up()
  assert.equal(await p.locator('#centreName').innerText(), 'บริการฝั่งขวา')
  assert.ok(await p.locator('#veil').isHidden())
  await snap('right')
  await tap('grounds:plot:right:0')
  await snap('plots')
  assert.equal(await p.locator('#content .grounds-choice svg').count(), 7)
  assert.match(await p.locator('#title').innerText(), /สร้างบริการ/)
  assert.match(await p.locator('#title').innerText(), /แปลง 1/)
  assert.match(await p.locator('.grounds-choice').first().innerText(), /฿1,700/)
  await tap('grounds:build:0:right:0')
  assert.match(await p.locator('#content .perks').innerText(), /ครอบครัว/)
  await tap('grounds:confirm:0:right:0', 'close')
  await tap('clock', 'speed:4')
  await p.waitForFunction(() =>
    document.querySelector('#east [data-layer="status-0"]').textContent.includes('ก่อสร้าง'),
  )
  // A live construction countdown and visitors must not detach the pressed plot.
  const lot = p.locator('#east [data-act="grounds:plot:right:1"]')
  const plot = await lot.elementHandle()
  const bounds = await lot.boundingBox()
  const progress = p.locator('#east [data-layer="status-0"]')
  const remaining = await progress.textContent()
  await p.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await p.mouse.down()
  await p.waitForFunction(
    (t) => document.querySelector('#east [data-layer="status-0"]').textContent !== t,
    remaining,
  )
  await p.mouse.up()
  assert.ok(await plot.evaluate((el) => el.isConnected))
  await p.waitForSelector('#sheet:visible')
  assert.ok(await p.locator('#content [data-act$=":right:1"]').count())
  await tap('close')
  await p.waitForFunction(
    () => document.querySelector('#east [data-layer="status-0"]').textContent.includes('คน'),
    null,
    { timeout: 8500 },
  )
  await tap('grounds:service:0')
  await snap('overview')
  await tap('grounds:details:0')
  assert.ok(await p.locator('#content .perks').isVisible())
  await tap('back', 'grounds:team:0', 'grounds:post:0:0:0')
  assert.match(await p.locator('#content').innerText(), /06:00–19:00/)
  await tap('grounds:post:0:0:1')
  assert.match(await p.locator('#content').innerText(), /18:00–07:00/)
  await tap('close', 'grounds:service:0', 'grounds:upgrade:0')
  await snap('upgrade')
  await tap('grounds:authorize:0:upgrade:1', 'close')
  await p.waitForFunction(
    () => document.querySelector('#east [data-layer="status-0"]').textContent.includes('คน'),
    null,
    { timeout: 6000 },
  )
  await tap('grounds:service:0')
  assert.match(await p.locator('#title').innerText(), /ระดับ 2/)
  await tap('grounds:demolish:0')
  await snap('demolish')
  await tap('grounds:authorize:0:demolish:2', 'close')
  await p.waitForSelector('#east [data-act="grounds:plot:right:0"]')
  await tap('clock', 'speed:1')
  await p.locator('[data-pan="-1"]').tap()
  await nav('manage')
  await tap('manage')
  await snap('manage')
  const group = p.locator('details[data-section="build"]')
  await group.locator('summary').tap()
  await tap('x:plan', 'back')
  assert.ok(await group.evaluate((el) => el.open))
  await group.locator('summary').tap()
  assert.equal(await group.evaluate((el) => el.open), false)
  await tap('jobs', 'close')
  await tap('pause')
  const [file] = await Promise.all([p.waitForEvent('download'), tap('download')])
  const text = await readFile(await file.path(), 'utf8')
  const save = parseFile(text)
  assert.equal(save.company.companyName, 'มะลิ โฮเทล')
  assert.ok(save.grounds)
  await tap('close')
  await preview(1)
  await p
    .locator('#file')
    .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  await tap('install:1')
  await p.waitForSelector('#veil', { state: 'hidden' })
  const scene = newGame('โรงแรมริมทะเล', 0, 71)
  scene.nextWalk = 4000
  scene.ownerMode = 0
  install(scene, [], 1)
  const shotScene = async (name) => {
    await preview(2)
    await p
      .locator('#file')
      .setInputFiles({
        name: 'scene.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(pack({ ...scene, decisionHold: true }))),
      })
    await tap('install:2')
    if (scene.issue) await p.waitForSelector('[data-act="answer:1"]')
    else await p.waitForSelector('#veil', { state: 'hidden' })
    await snap(name)
  }
  scene.time = 10
  await shotScene('taxi')
  assert.equal(await p.locator('#traffic .taxi').count(), 1)
  assert.equal(await p.locator('#front [data-layer^="approach-"]').count(), M.partySize(scene.guests[0]))
  assert.equal(await p.locator('#structure .stair-door').count(), 4)
  assert.equal(await p.locator('#structure .lift-door').count(), 4)
  scene.time = Street.arrivalMinutes(scene.guests[0]) + 1
  await shotScene('speech')
  assert.equal(await p.locator('#front .speech').count(), 1)
  await tap('terrace', 'roofMode:2')
  assert.equal(await p.locator('.roofOptions .selected').textContent(), '✓ อ่านหนังสือ')
  await snap('roof-menu')
  await tap('close')
  const walk = scene.guests[0]
  Object.assign(walk, { kind: 3, budget: 600 })
  scene.rooms[0].rate = 1200
  assert.equal(M.serve(scene, walk, 201), '')
  M.tick(scene, 40)
  assert.equal(scene.issue?.type, 'offer')
  await shotScene('price')
  const deal = await p.locator('.dealPrices').innerText()
  assert.match(deal, /ห้อง 201/)
  assert.match(deal, /ราคาวันนี้/)
  assert.ok(deal.includes('฿' + M.price(walk.rate)))
  assert.ok(deal.includes('฿' + M.price(scene.issue.amount)))
  assert.equal(await p.locator('.foldBtn svg').count(), 1)
  const actions = await p.locator('.decisionActions button').all()
  assert.equal(actions.length, 2)
  assert.equal((await actions[0].boundingBox()).y, (await actions[1].boundingBox()).y)
  await tap('fold', 'decision', 'answer:0')
  M.answer(scene, true)
  const stay = scene.rooms[0].stay
  scene.time = 110
  Object.assign(stay, { people: 2, face: 2 })
  scene.deck = { mode: 1, next: 0 }
  assert.equal(Deck.invite(scene), '')
  while (scene.deck.visit?.stage === 'up') {
    scene.time++
    Deck.tick(scene)
  }
  assert.equal(scene.deck.visit.stage, 'stay')
  await shotScene('rooftop')
  assert.equal(await p.locator('#front .person.photo').count(), 2)
  assert.equal(await p.locator('#stay201 .person').count(), 0)
  assert.equal(await p.locator('#front .speech').count(), 1)
  await tap('terrace')
  assert.match(await p.locator('#content').innerText(), /ถ่ายรูปบนดาดฟ้า/)
  await tap('close')
  const rooms = newGame('โรงแรมกลางคืน', 0, 71)
  const guest = rooms.guests.shift()
  rooms.nextWalk = 4000
  rooms.decisionHold = true
  const showRooms = async (time) => {
    rooms.time = time
    await preview(2)
    await p.locator('#file').setInputFiles({
      name: 'rooms.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(pack(rooms))),
    })
    await tap('install:2')
    await p.waitForSelector('#veil', { state: 'hidden' })
  }
  for (const r of rooms.rooms) {
    r.dirt.fill(0)
    const kinds = r.no === 201 ? [1, 0, 2, 3, 4, 5, 6, 8, 9] : [1, 8, 9]
    r.layout.items = kinds.map((kind, pos) => ({ kind, pos, hp: 100 }))
  }
  rooms.rooms[1].dirt.fill(20)
  await showRooms(160)
  assert.match(await p.locator('#stay301').textContent(), /รอเก็บ/)
  assert.match(await p.locator('#stay201').textContent(), /ว่าง/)
  assert.equal(await p.locator('#structure .room-icons').count(), 1)
  await snap('decor')
  for (const r of rooms.rooms) {
    r.dirt.fill(0)
    r.stay = { ...guest, id: ++rooms.seq, room: r.no, nights: 2, people: 1, rate: r.rate, checkedInAt: 100 }
    r.light = 'on'
  }
  const beds = rooms.rooms.map((r) => M.sleepSchedule(rooms, r.no, r.stay).bed)
  await showRooms(Math.min(...beds) + 1)
  assert.equal(await p.locator('#structure [data-layer^="member-"]').count(), 1)
  await snap('bedtime')
  await showRooms(1100)
  assert.equal(await p.locator('#structure [data-layer^="member-"]').count(), 0)
  await snap('asleep')
  await preview(2)
  const g = newGame('สิบสองชั้น', 0, 71)
  g.money = 100000
  g.computer = true
  const request = g.guests[0]
  Object.assign(request, { online: true, due: 2, budget: 300, requestedAt: 0, eta: 420 })
  delete request.arrivedAt
  for (let f = 4; f <= 12; f++) {
    const n = f * 100 + 1
    assert.equal(X.order(g, n, { ...X.preset(0, true), span: 3, slot: 1 }), '')
    X.finishBuild(g, M.getRoom(g, n))
    g.renovations = []
  }
  install(g, [0], 1)
  g.grounds.venues[0].access = 1
  X.raise(g, 'wake:501', 'เรื่องแรก', 'ต้องการคำตอบ', 'ตกลง', 'พัก')
  X.raise(g, 'wake:502', 'เรื่องที่สอง', 'ต้องการคำตอบ', 'ตกลง', 'พัก')
  await p.locator('#file').setInputFiles({
    name: 'tower.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(pack(g))),
  })
  await tap('install:2', 'fold')
  await p.waitForSelector('#hold:visible')
  const time = await p.locator('#clock').innerText()
  await nav('service')
  await tap('booking', 'guest:1')
  assert.match(await p.locator('#content').innerText(), /เกินงบเฉลี่ย/)
  await tap('book:1:201')
  await snap('counter')
  assert.match(await p.locator('#content').innerText(), /ขอลดเป็น/)
  await tap('back', 'book:1:201', 'agree:1:201')
  assert.match(await p.locator('#content').innerText(), /ห้อง 201/)
  await tap('close')
  await tap('zones', 'camera:1')
  assert.equal(await p.locator('#zoomValue').innerText(), '125%')
  await tap('close')
  const box = await p.locator('#campus').boundingBox()
  await p.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5)
  await p.mouse.wheel(0, -3400)
  await p.waitForTimeout(250)
  await snap('top')
  assert.ok(await p.locator('#structure .terrace').isVisible())
  await tap('room:1201')
  assert.match(await p.locator('#content').innerText(), /รวมโบนัสสิ่งอำนวยความสะดวก/)
  await tap('space:decorate:1201', 'space:add:3', 'space:confirm')
  await p.waitForSelector('#veil', { state: 'hidden' })
  await p.waitForTimeout(300)
  await p.reload()
  await p.waitForSelector('#hold:visible')
  await p.setViewportSize({ width: 320, height: 568 })
  await snap('fold')
  await tap('hotel', 'rooms')
  await p.locator('.category[data-section$="-12"] summary').tap()
  await p.locator('#content [data-act="room:1201"]').tap()
  await tap('close')
  await tap('decision', 'remote:0', 'decision', 'remote:0')
  assert.match(await p.locator('#hold').innerText(), /เล่นต่อ/)
  await p.waitForTimeout(500)
  assert.equal(await p.locator('#clock').innerText(), time)
  await tap('decision')
  await p.waitForFunction((t) => document.querySelector('#clock').innerText !== t, time)
  await tap('pause', 'slots', 'resetAll', 'back')
  assert.equal((await records()).filter((s) => s.current).length, 3)
  const stale = await context.newPage()
  await stale.goto(url)
  await stale.waitForSelector('#campus:visible')
  await stale.locator('[data-act="pause"]').tap()
  await p.reload()
  await p.waitForSelector('#campus:visible')
  await tap('pause', 'slots', 'resetAll', 'wipe')
  await p.waitForSelector('#companyName')
  assert.ok((await records()).every((s) => !s.current && !s.previous && !s.backup))
  await stale.locator('[data-act="close"]:visible').first().tap()
  await stale.waitForTimeout(1000)
  assert.ok((await records()).every((s) => !s.current && !s.previous && !s.backup))
  await stale.close()
  await office()
  await p.reload()
  await p.waitForSelector('#campus:visible')
  assert.equal((await records()).filter((s) => s.current).length, 1)
  const older = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  older.setDefaultTimeout(4000)
  await older.goto(url)
  await openLegacy(older)
  await older.locator('#legacySwitch').tap()
  await older.locator('[data-act="found:1"]').tap()
  await older.waitForSelector('#companyName:visible')
  const randomName = await older.inputValue('#companyName')
  assert.ok(randomName)
  for (const key of ['market:name', 'market:level:0', 'market:first:1', 'market:confirm:1'])
    await older.locator('[data-act="' + key + '"]').tap()
  await older.waitForSelector('#campus:visible')
  await older.locator('[data-act="pause"]').tap()
  await older.locator('#content [data-act="slots"]').first().tap()
  assert.ok((await older.locator('[data-act="slot:1"]').innerText()).includes(randomName))
  assert.doesNotMatch(await older.locator('[data-act="slot:0"]').innerText(), /ช่องว่าง/)
  await older.close()
  assert.deepEqual(errors, [])
  console.log(
    'PASS company, side plot, export/import, 12 floors, zoom and pan, folded events, reset and stale tabs',
  )
} catch (e) {
  console.log(
    'errors',
    errors,
    await p.locator('#title').textContent(),
    await p.locator('#notice').textContent(),
  )
  await snap('error')
  throw e
} finally {
  await browser.close()
}
