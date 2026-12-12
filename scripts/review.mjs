import { chromium } from '@playwright/test'
import { existsSync, mkdirSync } from 'node:fs'

const out = process.env.REVIEW_DIR || '/tmp/review'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const page = await browser.newPage({ locale: 'zh-CN', serviceWorkers: 'block' })
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message))
page.on('console', (c) => {
  if (c.type() === 'error') console.warn(c.text())
})
await page.emulateMedia({ reducedMotion: 'reduce' })
const baseURL = 'http://127.0.0.1:3000/'
await page.goto(baseURL)
const tools = await page.locator('.launch').allTextContents()
console.log('Tool cards', tools.length)
for (const [width, height] of [
  [1440, 960],
  [1280, 800],
  [1024, 768],
  [820, 820],
  [390, 844],
  [360, 740],
]) {
  await page.setViewportSize({ width, height })
  await page.screenshot({ path: out + '/home-' + width + '.png' })
}
await page.setViewportSize({ width: 1366, height: 840 })
await page.getByRole('switch', { name: '深色模式' }).click()
await page.screenshot({ path: out + '/dark.png' })
await page.getByRole('switch', { name: '深色模式' }).click()
for (const size of [1280, 375, 320]) {
  await page.setViewportSize({ width: size, height: 820 })
  const links = await page.locator('.launch').all()
  for (const [i, link] of links.entries()) {
    const name = await link.getAttribute('aria-label')
    await link.click()
    await page.locator('dialog .tool-body > :not(.loading)').first().waitFor()
    await page.waitForTimeout(45)
    const problem = await page.locator('dialog').evaluate((el) => {
      const body = el.querySelector('.tool-body')
      const rect = el.getBoundingClientRect()
      return {
        over: body.scrollWidth - body.clientWidth,
        off: rect.width - innerWidth,
        beyond: rect.bottom - innerHeight,
        placeholder: body.innerText.slice(0, 8),
      }
    })
    if (
      problem.over > 1 ||
      problem.off > 1 ||
      problem.beyond > 1 ||
      problem.placeholder.includes('加载遇到')
    )
      console.log('Layout issue', size, i, name, problem)
    if (size > 320) await page.screenshot({ path: out + '/' + size + '-' + i + '.png' })
    await page.locator('dialog .close').click()
    await page.locator('dialog').waitFor({ state: 'detached' })
  }
}
await browser.close()
