import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'

// Poll resolved browser values. A Promise itself is truthy even while the
// service worker is still transitioning from waiting to active.
async function waitForWorker(page, predicate, arg) {
  const deadline = Date.now() + 12000
  while (!(await page.evaluate(predicate, arg))) {
    if (Date.now() >= deadline) throw Error('Service worker did not reach expected state')
    await page.waitForTimeout(50)
  }
}

const path = '/hotel-tycoon/'
const dist = resolve('dist')
const types = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}
let revision = 1
// Serve under the same subdirectory as GitHub Pages. Never serve the source tree.
const server = createServer((req, res) => {
  const route = new URL(req.url, 'http://localhost').pathname
  if (route === '/observer.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>Update monitor</title>')
    return
  }
  const file = resolve(dist, route.slice(path.length) || 'index.html')
  if (
    !route.startsWith(path) ||
    !file.startsWith(dist + sep) ||
    !existsSync(file) ||
    file.endsWith(sep + 'assets')
  ) {
    res.writeHead(404).end()
    return
  }
  const data = readFileSync(file)
  res.setHeader('Content-Type', types[extname(file)] || 'text/plain')
  res.end(
    revision === 2 && route === path + 'sw.js'
      ? data.toString().replace('prefix + ', "prefix + 'update-' + ")
      : data,
  )
})

// An ephemeral persistent profile permits installation checks without touching any real player data.
const context = await chromium.launchPersistentContext('', {
  channel: process.env.CHROME_CHANNEL || 'chrome',
  viewport: { width: 360, height: 780 },
  isMobile: true,
  hasTouch: true,
})
try {
  if (!process.env.GAME_URL) await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const url = process.env.GAME_URL || 'http://127.0.0.1:' + server.address().port + path
  context.setDefaultTimeout(12000)
  const errors = []
  context.on('weberror', (e) => errors.push(e.error().message))
  let page = await context.newPage()
  const tap = async (...keys) => {
    for (const key of keys)
      await page
        .locator('[data-act="' + key + '"]:visible:not([inert] *)')
        .first()
        .click()
  }
  const offlineReady = async () => {
    try {
      await page.getByRole('heading', { name: 'พร้อมเล่นออฟไลน์', exact: true }).waitFor()
    } catch (e) {
      console.error(
        'PWA state',
        await page.evaluate(() => ({
          panel: document.querySelector('#title')?.textContent,
          message: document.querySelector('#content h3')?.textContent,
          controller: navigator.serviceWorker.controller?.scriptURL,
          offline: !navigator.onLine,
        })),
        errors,
      )
      throw e
    }
  }
  await page.goto(url)
  await page.locator('#companyName').fill('บริษัทริมเล')
  await tap('market:name', 'market:level:1', 'market:first:1', 'market:confirm:1')
  await page.waitForSelector('#campus:visible')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  assert.equal(scope, url)
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]').href
    const data = await (await fetch(link)).json()
    for (const item of [
      ...data.icons,
      { src: document.querySelector('link[rel="apple-touch-icon"]').href, sizes: '180x180' },
    ]) {
      const icon = new Image()
      icon.src = new URL(item.src, link)
      await icon.decode()
      if (icon.naturalWidth + 'x' + icon.naturalHeight !== item.sizes) throw Error('Icon size mismatch')
    }
    return {
      start: new URL(data.start_url, link).href,
      scope: new URL(data.scope, link).href,
      mode: data.display,
    }
  })
  assert.deepEqual(manifest, { start: url, scope: url, mode: 'standalone' })
  const cdp = await context.newCDPSession(page)
  const result = await cdp.send('Page.getInstallabilityErrors')
  assert.deepEqual(result.installabilityErrors, [])
  await tap('pause', 'pwa')
  await offlineReady()
  assert.match(await page.locator('#content').innerText(), /Safari/)
  await page.screenshot({ path: 'test-results/pwa.png', animations: 'disabled' })
  await tap('back', 'slots', 'slot:0', 'rename:0')
  await page.locator('#name').fill('ริมเลออฟไลน์')
  await tap('setname:0')
  await page.locator('#name').waitFor({ state: 'hidden' })
  if (!process.env.GAME_URL) {
    await page.evaluate(() => caches.open('another-game').then(() => true))
    revision = 2
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update()
    })
    await waitForWorker(page, async () => !!(await navigator.serviceWorker.ready).waiting)
  }
  await page.close()
  if (!process.env.GAME_URL) {
    // Observe from outside the app scope so the waiting worker can activate without clients.
    const monitor = await context.newPage()
    await monitor.goto(new URL('/observer.html', url).href)
    await waitForWorker(
      monitor,
      async (scope) => {
        const registration = await navigator.serviceWorker.getRegistration(scope)
        // Chrome can expose the old active registration briefly while promoting the waiting worker.
        const keys = (await caches.keys()).filter((key) => key.startsWith('hotel-tycoon:' + scope + ':'))
        return (
          keys.length === 1 &&
          keys[0].includes(':update-') &&
          !registration?.waiting &&
          registration?.active?.state === 'activated'
        )
      },
      url,
    )
    await monitor.close()
  }
  await context.setOffline(true)
  page = await context.newPage()
  const response = await page.goto(url)
  assert.ok(response.fromServiceWorker())
  await tap('pause')
  assert.match(await page.locator('#content').innerText(), /ริมเลออฟไลน์/)
  await tap('pwa')
  await offlineReady()
  if (!process.env.GAME_URL) {
    const keys = await page.evaluate(() => caches.keys())
    assert.ok(keys.includes('another-game'))
    assert.equal(keys.filter((key) => key.startsWith('hotel-tycoon:')).length, 1)
    assert.ok(keys.some((key) => key.includes(':update-')))
  }
  assert.ok((await page.goto(url + 'index.html?launch=home')).fromServiceWorker())
  await tap('pause')
  assert.match(await page.locator('#content').innerText(), /ริมเลออฟไลน์/)
  assert.deepEqual(errors, [])
  console.log('PASS installability, icons, scope, offline cold launch, gameplay save and reload', url)
} finally {
  await context.close()
  server.close()
}
