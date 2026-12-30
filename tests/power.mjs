import { openLegacy } from './legacy.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { rules } from '../src/data.ts'
import { mkdir } from 'node:fs/promises'

const url = process.env.GAME_URL || new URL('../dist/Hotel-Tycoon.html', import.meta.url).href
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 428, height: 926 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  // Inspect actual repeating timers. Do not replace the game's clock.
  await page.addInitScript(() => {
    const start = window.setInterval.bind(window)
    const stop = window.clearInterval.bind(window)
    window.timers = new Map()
    window.setInterval = (callback, ms, ...args) => {
      const id = start(callback, ms, ...args)
      window.timers.set(id, ms)
      return id
    }
    window.clearInterval = (id) => {
      window.timers.delete(id)
      stop(id)
    }
  })
  const timers = () => page.evaluate(() => [...window.timers.values()])
  const eco = () => page.evaluate(() => document.body.classList.contains('eco'))
  const running = () =>
    page.evaluate(
      () =>
        document
          .getElementById('game')
          .getAnimations({ subtree: true })
          .filter((a) => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length,
    )
  const tap = async (...commands) => {
    for (const key of commands)
      await page
        .locator('[data-act="' + key + '"]:visible:not([inert] *)')
        .first()
        .click()
  }
  await page.goto(url)
  await openLegacy(page)
  assert.ok(await eco())
  assert.deepEqual(await timers(), [])
  assert.equal(await running(), 0)
  await tap('pause')
  await mkdir('test-results', { recursive: true })
  await page.screenshot({ path: 'test-results/power.png', scale: 'css', animations: 'disabled' })
  await tap('power')
  assert.equal(await eco(), false)
  assert.equal(await running(), 0)
  await page.reload()
  await page.waitForSelector('#scene:visible')
  assert.equal(await eco(), false)
  await tap('pause', 'close')
  assert.deepEqual(await timers(), [rules.display.normalIntervalMs])
  await tap('pause', 'power', 'close')
  assert.ok(await eco())
  assert.deepEqual(await timers(), [rules.display.saverIntervalMs])
  await tap('service', 'guest:1', 'offer:1:301', 'serve:1:301:1')
  await page.waitForSelector('#actor0 .walking')
  const staticPose = () =>
    page
      .locator('#actor0 .walking')
      .first()
      .evaluate((el) =>
        ['.leg0', '.leg1', '.torso'].every((selector) => {
          const style = getComputedStyle(el.querySelector(selector))
          return style.animationName === 'none' && style.transform === 'none'
        }),
      )
  assert.ok(await staticPose())
  const actor = page.locator('#actor0')
  const position = await actor.getAttribute('transform')
  await page.waitForFunction(
    (previous) => document.querySelector('#actor0').getAttribute('transform') !== previous,
    position,
  )
  assert.ok(await staticPose())
  assert.equal(await running(), 0)
  await tap('pause')
  assert.deepEqual(await timers(), [])
  await tap('close')
  for (const hidden of [true, false]) {
    await page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new PageTransitionEvent(hidden ? 'pagehide' : 'pageshow', { persisted: true }))
    }, hidden)
    assert.deepEqual(await timers(), hidden ? [] : [rules.display.saverIntervalMs])
    if (hidden) {
      const frozen = await actor.getAttribute('transform')
      await page.waitForTimeout(400)
      assert.equal(await actor.getAttribute('transform'), frozen)
    }
  }
  const prev = await page.locator('#clock').textContent()
  await page.waitForFunction((time) => document.querySelector('#clock').textContent !== time, prev)
  await page.reload()
  await page.waitForSelector('#scene:visible')
  assert.ok(await eco())
  const desk = await browser.newPage()
  await desk.goto(url)
  await desk.waitForSelector('#companyName:visible')
  assert.equal(await desk.evaluate(() => document.body.classList.contains('eco')), false)
  assert.deepEqual(errors, [])
  console.log(
    'PASS phone battery default, desktop graphics, mode persistence, walking, pause and lifecycle timers',
  )
} finally {
  await browser.close()
}
