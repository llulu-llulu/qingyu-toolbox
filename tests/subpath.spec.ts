import { test, expect } from '@playwright/test'
import { createServer } from 'node:http'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import type { AddressInfo } from 'node:net'

test.use({ serviceWorkers: 'allow' })
test('静态子目录能离线重开、使用 YAML Worker 且不删除其他应用缓存', async ({ page, context }) => {
  test.setTimeout(60_000)
  const folder = '/qingyu-toolbox/'
  const files = await readdir('dist', { recursive: true, withFileTypes: true })
  const known = new Map(
    files
      .filter((f) => f.isFile())
      .map((f) => {
        const file = join(f.parentPath, f.name)
        return [folder + file.slice(5).replaceAll('\\', '/'), file] as const
      }),
  )
  const mime: Record<string, string> = {
    '.html': 'text/html;charset=utf-8',
    '.js': 'text/javascript',
    '.mjs': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.webmanifest': 'application/manifest+json',
    '.wasm': 'application/wasm',
    '.png': 'image/png',
    '.webp': 'image/webp',
  }
  const unexpected: string[] = []
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, 'http://127.0.0.1').pathname
    const src = known.get(path === folder ? folder + 'index.html' : path)
    if (!src) {
      unexpected.push(path)
      res.writeHead(404).end()
      return
    }
    res.setHeader('Content-Type', mime[extname(src)] ?? 'application/octet-stream')
    res.end(await readFile(src))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  try {
    await page.addInitScript(() => {
      if (navigator.onLine) void caches.open('qingyu:/other/:12345')
    })
    await page.goto(origin + folder)
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await expect(page.locator('.art img')).toBeVisible()
    expect(
      await page.locator('.art img').evaluate((node) => (node as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0)
    expect(await page.evaluate(() => caches.keys())).toContain('qingyu:/other/:12345')
    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('.launch')).toHaveCount(42)
    await page.getByRole('button', { name: 'YAML 与 JSON 互转', exact: true }).click()
    await page.getByLabel('YAML输入', { exact: true }).fill('name: 轻屿')
    await expect(page.getByLabel('JSON输出', { exact: true })).toHaveValue(/"name": "轻屿"/)
    expect(unexpected.filter((s) => s !== '/favicon.ico')).toEqual([])
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
