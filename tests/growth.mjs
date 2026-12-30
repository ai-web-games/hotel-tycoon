import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { pack, parseFile } from '../src/storage.ts'
import { newGame } from '../src/market.ts'
import * as X from '../src/world.ts'
import { openLegacy } from './legacy.mjs'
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
  assert.equal(await p.locator('#shortcuts button:visible').count(), 4)
  for (const action of ['x:plan', 'stock', 'jobs', 'grounds:home']) {
    await p.locator('#shortcuts [data-act="' + action + '"]').tap()
    await p.waitForSelector('#sheet:visible')
    await tap('close')
  }
  await p.locator('#foldShortcuts').tap()
  assert.ok(await p.locator('#shortcuts').isHidden())
  await p.waitForTimeout(280)
  await p.reload()
  await p.waitForSelector('#campus:visible')
  assert.ok(await p.locator('#shortcuts').isHidden())
  await p.locator('#foldShortcuts').tap()
  assert.equal(await p.locator('#shortcuts button:visible').count(), 4)
  await snap('hotel')
  await p.locator('[data-pan="1"]').tap()
  await snap('right')
  await tap('grounds:plot:right:0', 'grounds:build:0:right:0', 'grounds:confirm:0:right:0', 'close')
  await p.locator('[data-pan="0"]').tap()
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
  await preview(2)
  const g = newGame('สิบสองชั้น', 0, 71)
  g.money = 100000
  g.guests = []
  for (let f = 4; f <= 12; f++) {
    const n = f * 100 + 1
    assert.equal(X.order(g, n, { ...X.preset(0, true), span: 3, slot: 1 }), '')
    X.finishBuild(g, M.getRoom(g, n))
    g.renovations = []
  }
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
  await p.locator('[data-pan="+"]').tap()
  assert.equal(await p.locator('#zoomValue').innerText(), '125%')
  const box = await p.locator('#campus').boundingBox()
  await p.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5)
  await p.mouse.wheel(0, -3400)
  await p.waitForTimeout(250)
  await snap('top')
  await tap('room:1201', 'space:decorate:1201', 'space:add:3', 'space:confirm')
  await p.waitForSelector('#veil', { state: 'hidden' })
  await p.waitForTimeout(300)
  await p.reload()
  await p.waitForSelector('#hold:visible')
  await p.setViewportSize({ width: 320, height: 568 })
  await snap('fold')
  await tap('hotel')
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
