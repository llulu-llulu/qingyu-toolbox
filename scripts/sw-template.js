// Keep separate caches when multiple apps share one host, as on GitHub Pages.
const root = new URL(self.registration.scope)
const prefix = 'qingyu:' + root.pathname + ':'
const cacheName = prefix + '__VERSION__'
const files = __ASSETS__.map((path) => new URL(path.slice(1), root).href)
const assetSet = new Set(files)
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      // Limit concurrent requests for the PDF character maps.
      try {
        for (let i = 0; i < files.length; i += 18) {
          await cache.addAll(files.slice(i, i + 18).map((path) => new Request(path, { cache: 'reload' })))
        }
      } catch (error) {
        await caches.delete(cacheName)
        throw error
      }
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        const legacy = root.pathname === '/' && /^qingyu-[a-f0-9]{14}$/.test(key)
        if (legacy || (key.startsWith(prefix) && key !== cacheName)) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== root.origin) return
  url.hash = ''
  url.search = ''
  const key = url.href === root.href ? new URL('index.html', root).href : url.href
  if (!assetSet.has(key)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      return (await cache.match(key)) || fetch(event.request)
    })(),
  )
})
