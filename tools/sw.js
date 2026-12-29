// The build replaces the version and file list. Keep other apps on this origin intact.
const prefix = 'hotel-tycoon:' + self.registration.scope + ':'
const cacheName = prefix + '__VERSION__'
const assets = __ASSETS__.map((file) => new URL(file, self.registration.scope).href)
const routes = new Set(assets)

self.addEventListener('install', (event) => {
  // Only activate a complete build. A failed download leaves the previous worker in charge.
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(assets.map((url) => new Request(url, { cache: 'reload' })))),
  )
})

// Wait for old tabs to close before switching versions. Never interrupt a game to refresh.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== cacheName)
      await Promise.all(old.map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate') url.search = ''
  const path = url.href === self.registration.scope ? new URL('index.html', url).href : url.href
  if (!routes.has(path)) return
  event.respondWith(caches.open(cacheName).then(async (cache) => (await cache.match(path)) || fetch(request)))
})
