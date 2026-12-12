import { expect, test } from '@playwright/test'
import QRCode from 'qrcode'

test('二维码图片识别保留原文，不跳转到链接，并能复制和清空', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/tool/qr-scan')
  const text = 'https://example.org/?id=12&from=轻屿'
  const input = page.locator('.tool-body input[type=file]')
  const png = await QRCode.toBuffer(text, { width: 512 })
  await input.setInputFiles({ name: 'code.png', mimeType: 'image/png', buffer: png })
  const output = page.getByLabel('识别结果')
  await expect(output).toHaveValue(text)
  await expect(page.locator('.tool-body a')).toHaveCount(0)
  await expect(page).toHaveURL(/#\/tool\/qr-scan$/)
  await page.getByRole('button', { name: '复制', exact: true }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(text)
  await page.getByRole('button', { name: '清空' }).click()
  await expect(output).toHaveCount(0)
  await expect(input).toBeAttached()
})

test('二维码识别处理损坏图片和无二维码图片，可粘贴新截图恢复', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 })
  await page.goto('/#/tool/qr-scan')
  const input = page.locator('.tool-body input[type=file]')
  await input.setInputFiles({ name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from('broken') })
  await expect(page.getByRole('alert')).toContainText('无法读取')
  await page.getByRole('button', { name: '更换图片' }).click()
  const empty = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    return canvas.toDataURL().split(',')[1]
  })
  await input.setInputFiles({
    name: 'empty.png',
    mimeType: 'image/png',
    buffer: Buffer.from(empty, 'base64'),
  })
  await expect(page.getByRole('alert')).toContainText('未识别到二维码')
  await page.getByRole('button', { name: '重试' }).click()
  await expect(page.getByRole('alert')).toContainText('未识别到二维码')
  const text = '粘贴截图\n<svg onload=alert(1)>'
  const png = await QRCode.toBuffer(text, { width: 320 })
  await page.evaluate((base64) => {
    const buffer = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const data = new DataTransfer()
    data.items.add(new File([buffer], 'screenshot.png', { type: 'image/png' }))
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data }))
  }, png.toString('base64'))
  await expect(page.getByLabel('识别结果')).toHaveValue(text)
  expect(
    await page.locator('.tool-body').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
})
