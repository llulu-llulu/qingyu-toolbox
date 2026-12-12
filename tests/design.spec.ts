import { expect, test, type Locator, type Page } from '@playwright/test'
import { unzipSync, strFromU8 } from 'fflate'

async function capture(page: Page, button: Locator) {
  const [request] = await Promise.all([page.waitForEvent('download'), button.click()])
  const stream = await request.createReadStream()
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

async function uploadTwoColors(page: Page) {
  const content = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 48
    canvas.height = 24
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#FF0000'
    ctx.fillRect(0, 0, 36, 24)
    ctx.fillStyle = '#0000FF'
    ctx.fillRect(36, 0, 12, 24)
    return canvas.toDataURL().split(',')[1]
  })
  await page.locator('.tool-body input[type=file]').setInputFiles({
    name: 'two.png',
    mimeType: 'image/png',
    buffer: Buffer.from(content, 'base64'),
  })
}

test('二维码支持中英文、前景色、纠错等级和实际图片尺寸', async ({ page }) => {
  await page.goto('/#/tool/qrcode')
  const png = page.getByRole('button', { name: '下载 PNG' })
  await expect(png).toBeDisabled()
  await page.getByLabel('文本或网址').fill('你好 https://example.com/100')
  await page.getByLabel('前景色 HEX').fill('#112244')
  await page.getByLabel('纠错等级').selectOption('H')
  await page.getByLabel('输出尺寸').selectOption('1024')
  await expect(page.getByAltText('二维码预览')).toBeVisible()
  const svg = await capture(page, page.getByRole('button', { name: '下载 SVG' }))
  expect(svg.toString()).toContain('stroke="#112244"')
  expect(svg.toString()).toContain('width="1024"')
  const image = await capture(page, png)
  expect(image.readUInt32BE(16)).toBe(1024)
  expect(image.readUInt32BE(20)).toBe(1024)
  await page.getByLabel('文本或网址').fill('中'.repeat(1200))
  await expect(page.getByRole('alert')).toContainText('缩短内容')
  await expect(png).toBeDisabled()
})

test('HEX、RGB 和 HSL 双向转换并拒绝越界值', async ({ page }) => {
  await page.goto('/#/tool/color')
  const hex = page.getByLabel('HEX', { exact: true })
  const rgb = page.getByLabel('RGB', { exact: true })
  const hsl = page.getByLabel('HSL', { exact: true })
  await hex.fill('#f00')
  await expect(rgb).toHaveValue('rgb(255, 0, 0)')
  await expect(hsl).toHaveValue('hsl(0, 100%, 50%)')
  await rgb.fill('0, 255, 0')
  await expect(hex).toHaveValue('#00FF00')
  await hsl.fill('hsl(240deg 100% 50%)')
  await expect(hex).toHaveValue('#0000FF')
  await rgb.fill('256, 0, 0')
  await expect(page.getByRole('alert')).toContainText('0 至 255')
  await expect(hex).toHaveValue('#0000FF')
})

test('WCAG 使用原始对比度，支持交换与自动改善', async ({ page }) => {
  await page.goto('/#/tool/contrast')
  const fg = page.getByLabel('文字颜色 HEX')
  const bg = page.getByLabel('背景颜色 HEX')
  const score = page.locator('.tool-body output')
  await fg.fill('#000000')
  await bg.fill('#FFFFFF')
  await expect(score).toHaveText('21.00 : 1')
  await page.getByLabel('交换颜色').click()
  await expect(fg).toHaveValue('#FFFFFF')
  await bg.fill('#FFFFFF')
  await expect(score).toHaveText('1.00 : 1')
  await expect(page.getByText('未通过', { exact: true })).toHaveCount(4)
  await page.getByRole('button', { name: '应用建议' }).click()
  await expect(page.getByText('通过', { exact: true })).toHaveCount(3)
})

test('移动端渐变编辑支持预设、添加、移动和删除色标', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#/tool/gradient')
  const code = page.locator('.tool-body code')
  await page.getByLabel('应用星云配色').click()
  await expect(code).toContainText('#5C34DB')
  await page.getByLabel('渐变类型').selectOption('radial')
  await expect(code).toContainText('radial-gradient(circle')
  await page.getByRole('button', { name: '添加色标' }).click()
  await expect(page.getByLabel('删除色标 4')).toBeVisible()
  await page.getByLabel('位置 1').press('ArrowRight')
  await expect(code).toContainText('#5C34DB 1%')
  await page.getByLabel('删除色标 1').click()
  await expect(code).not.toContainText('#5C34DB')
  expect(
    await page.locator('.tool-body').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
})

test('图片提取主色按占比排序，纯色不足上限时不虚构颜色', async ({ page }) => {
  await page.goto('/#/tool/palette')
  await uploadTwoColors(page)
  await expect(page.getByLabel('复制色值 #FF0000')).toContainText('75.0%')
  await expect(page.getByLabel('复制色值 #0000FF')).toContainText('25.0%')
  await expect(page.locator('.ds-color-list button')).toHaveCount(2)
  await page.getByAltText('原图预览').click()
  await expect(page.locator('.ds-field [aria-live]')).toContainText('#FF0000')
  await page.getByRole('button', { name: '更换图片' }).click()
  await expect(page.locator('.ds-color-list')).toHaveCount(0)
})

test('图标打包包含六种尺寸、清单和引用片段', async ({ page }) => {
  await page.goto('/#/tool/favicon')
  await uploadTwoColors(page)
  await page.getByLabel('图片适配').selectOption('cover')
  await page.getByLabel('透明背景').uncheck()
  await page.getByLabel('背景色 HEX').fill('#FFCD00')
  const archive = await capture(page, page.getByRole('button', { name: '打包下载 ZIP' }))
  const extracted = unzipSync(archive)
  const sizes = Object.keys(extracted)
    .filter((name) => name.endsWith('.png'))
    .map((name) => Buffer.from(extracted[name]).readUInt32BE(16))
    .sort((a, b) => a - b)
  expect(sizes).toEqual([16, 32, 48, 180, 192, 512])
  expect(strFromU8(extracted['links.html'])).toContain('apple-touch-icon.png')
  expect(JSON.parse(strFromU8(extracted['site.webmanifest'])).icons).toHaveLength(2)
})
