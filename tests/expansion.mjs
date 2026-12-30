import { openLegacy } from './legacy.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { createGame, tick, buy } from '../src/game.ts'
import { showcase } from '../src/world.ts'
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
  const install = async (state) => {
    await openSlots()
    await act('slot:1')
    await upload(1, pack(state))
    await act('install:1')
    await p.waitForTimeout(300)
  }
  const g = createGame('เรือนทะเล')
  g.money = 60000
  g.nextWalk = 99999
  g.guests = []
  g.time = 125
  g.actors[0].current = null
  g.rooms[0].dirt.fill(0)
  await install(g)
  const chain = async (...cmds) => {
    for (const a of cmds) {
      try {
        await act(a)
      } catch (err) {
        console.error(a, await p.locator('#sheet').innerText())
        throw err
      }
    }
  }
  await chain('manage')
  await snap('phase-menu')
  await chain('x:plan')
  await snap('phase-plan')
  await chain('x:choose:401', 'x:edit:401:2')
  await snap('phase-room')
  const start = await p.locator('[data-item="6"]').boundingBox(),
    end = await p.locator('[data-cell="4"]').boundingBox()
  await p.mouse.move(start.x + 15, start.y + 13)
  await p.mouse.down()
  await p.mouse.move(end.x + 16, end.y + 10, { steps: 6 })
  await p.mouse.up()
  await p.waitForTimeout(400)
  assert.equal(await p.locator('[data-cell="4"] svg').count(), 1)
  await chain('x:savePlan', 'x:preview:401')
  await snap('phase-quote')
  await chain('x:order:401')
  await p.waitForTimeout(1400)
  await snap('phase-construction')
  await chain('clock', 'speed:8')
  await p.waitForTimeout(7300)
  await snap('phase-tower')
  await chain('room:401', 'x:rates:401', 'x:bulk:401:1', 'close', 'manage', 'x:ops')
  await snap('phase-ops')
  await chain('x:research:0', 'x:research:1', 'close', 'team')
  await snap('phase-team')
  await chain('close', 'manage', 'x:network', 'x:new', 'x:newBranch')
  await snap('phase-company')
  await chain('x:branch:2', 'x:trip:2', 'x:go:2')
  await p.waitForTimeout(1500)
  await chain('manage', 'x:network', 'x:branch:2', 'x:view:2')
  await snap('phase-branch')
  await p.reload()
  await p.waitForTimeout(500)
  assert.match(await p.locator('#branchStrip').innerText(), /สาขา 2/)
  await chain('pause', 'slots', 'slot:2')
  await upload(2, pack(showcase('ริมทะเล')))
  await act('install:2')
  await p.waitForTimeout(420)
  assert.equal(await p.locator('#chip402').count(), 1)
  await chain('floors:1')
  await snap('phase-sample')
  await chain('team', 'team:hire', 'team:offer:3')
  await chain('team:resumes:3:0', 'team:interview:0', 'team:quick', 'team:negotiate', 'team:submit')
  if (await p.locator('#sheet [data-act="team:contracts"]').count())
    await chain('team:contracts', 'team:activate')
  await chain('team:sign')
  await snap('phase-staff')
  await p.locator('[data-act^="team:week:"]').first().click()
  await snap('phase-schedule')
  await chain('close', 'manage', 'x:rules', 'x:cycle:night')
  await snap('phase-rules')
  await chain('close', 'manage', 'x:network', 'x:goals')
  await snap('phase-goals')
  await chain('close')
  await p.reload()
  await p.waitForSelector('#chip401')
  assert.deepEqual(errors, [])
  console.log('PASS mobile expansion, drag, quote, crew, floor, rates, team, finance, travel and reload')
} finally {
  await browser.close()
}
