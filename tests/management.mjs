import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import * as M from '../src/game.ts'
import * as X from '../src/world.ts'
import { pack } from '../src/storage.ts'

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(3200)
  await mkdir('test-results', { recursive: true })
  const snap = async (file) => {
    await page.waitForTimeout(140)
    await page.screenshot({ path: 'test-results/' + file + '.png' })
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('#content').scrollWidth <=
            document.querySelector('#content').clientWidth + 1,
      ),
      file,
    )
  }
  const tap = async (...actions) => {
    for (const key of actions) {
      try {
        await page
          .locator('[data-act="' + key + '"]:visible:not([inert] *)')
          .first()
          .click()
      } catch (e) {
        console.error(
          key,
          await page.locator('#sheet').innerText(),
          await page.locator('#notice').innerText(),
          errors,
        )
        throw e
      }
    }
  }
  await page.goto(process.env.GAME_URL || new URL('../dist/Hotel-Tycoon.html', import.meta.url).href)
  await page.waitForSelector('#hint:visible')
  assert.equal(await page.locator('nav button').count(), 4)
  await tap('team', 'team:hire', 'team:offer:2', 'team:resumes:2:2')
  await snap('night-resumes')
  await tap('team:interview:0')
  await snap('night-interview')
  await tap('team:quick', 'team:negotiate', 'team:submit')
  await snap('night-offer')
  await tap('team:sign', 'close', 'pause', 'slots', 'slot:1', 'import:1')
  const g = M.createGame('รีสอร์ตทะเล')
  delete g.calendar
  g.time = 9 * 1440 + 60
  g.nextWalk = g.nextNet = 1e7
  g.money = 100
  g.guests = []
  g.actors[0].current = null
  g.actors[0].xy = [196, 461]
  g.rooms[0].dirt.fill(0)
  g.rooms[2].layout = X.preset(4, false)
  await page
    .locator('#file')
    .setInputFiles({
      name: 'legacy.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(pack(g))),
    })
  await tap('install:1')
  await page.waitForSelector('#opening')
  await page.locator('#opening').fill('2026-12-21')
  await snap('migration')
  await tap('do:migrate', 'manage', 'biz:facilities')
  await snap('facilities')
  await tap('do:reuse:302:1', 'close', 'manage', 'biz:pricing')
  await snap('seasonal')
  await tap(
    'do:auto',
    'do:discount:30',
    'do:checkout:14',
    'close',
    'ledger',
    'biz:reports:0:0',
    'biz:reports:2:0',
  )
  await snap('reports')
  await tap(
    'close',
    'manage',
    'biz:close',
    'do:prepare:0',
    'do:pause',
    'do:resume',
    'do:prepare:1',
    'biz:sale',
  )
  await snap('sale')
  await tap('do:sell', 'close')
  await snap('office')
  await page.reload()
  await page.waitForSelector('#officeView:visible')
  await tap('biz:assets')
  await snap('finance')
  if (await page.locator('[data-act="do:borrow"]').count()) await tap('do:borrow')
  await tap('x:new')
  await page.locator('#branchName').fill('โรงแรมใหม่')
  await page.locator('#location').selectOption('2')
  await tap('x:newBranch', 'close', 'manage')
  assert.match(await page.locator('#sheet').innerText(), /โรงแรมใหม่/)
  assert.match(await page.locator('#sheet').innerText(), /ย่านธุรกิจ/)
  assert.equal(await page.locator('#day').innerText(), '30/12/2026')
  await page.reload()
  await page.waitForSelector('#scene:visible')
  await tap('manage')
  assert.match(await page.locator('#sheet').innerText(), /โรงแรมใหม่/)
  assert.deepEqual(errors, [])
  console.log(
    'PASS mobile night interview, migration, hidden facilities, pricing, reports, pause, sale, reload and new investment',
  )
} finally {
  await browser.close()
}
