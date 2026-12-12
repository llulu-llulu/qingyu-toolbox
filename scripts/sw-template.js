// Preload only the bundled, public application files. User data never enters Cache Storage.
const cacheName = 'qingyu-__VERSION__'
const files = __ASSETS__
const assetSet = new Set(files)
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      // Limit concurrent requests for the PDF character maps.
      for (let i = 0; i < files.length; i += 18) {
        await cache.addAll(files.slice(i, i + 18).map((path) => new Request(path, { cache: 'reload' })))
      }
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('qingyu-') && key !== cacheName) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.search) return
  const key = url.pathname === '/' ? '/index.html' : url.pathname
  if (!assetSet.has(key)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName)
      return (await cache.match(key)) || fetch(event.request)
    })(),
  )
})
