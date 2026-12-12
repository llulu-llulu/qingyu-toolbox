import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'

async function setup(page: Page, slug: string, count = 1) {
  await page.goto('/#/tool/' + slug)
  const raw = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 360
    canvas.height = 240
    const c = canvas.getContext('2d')!
    c.fillStyle = '#035897'
    c.fillRect(0, 0, 360, 240)
    return canvas.toDataURL('image/png')
  })
  const buffer = Buffer.from(raw.split(',')[1], 'base64')
  await page
    .locator('.tool-body input[type=file]')
    .first()
    .setInputFiles(
      Array.from({ length: count }, () => ({ name: 'photo.png', mimeType: 'image/png', buffer })),
    )
  return raw
}

async function exported(page: Page, name = /下载图片/) {
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name }).click()
  const file = await wait
  return { name: file.suggestedFilename(), data: await readFile(await file.path()) }
}

async function pixels(page: Page, data: Buffer) {
  return page.evaluate(async (raw) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + raw
    await image.decode()
    const c = document.createElement('canvas')
    c.width = image.width
    c.height = image.height
    const ctx = c.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const samples = ctx.getImageData(0, 0, c.width, c.height)
    return { width: c.width, height: c.height, changed: samples.data.some((v, i) => i % 4 === 0 && v > 20) }
  }, data.toString('base64'))
}

test('图片压缩生成 WebP，批量同名文件可独立解压', async ({ page }) => {
  await setup(page, 'image-compress', 2)
  await page.getByLabel('图片质量').fill('60')
  const { data } = await exported(page, /下载全部 ZIP/)
  const entries = Object.values(unzipSync(data))
  expect(entries).toHaveLength(2)
  for (const entry of entries) expect(Buffer.from(entry).toString('ascii', 8, 12)).toBe('WEBP')
})

test('图片格式转换生成 JPEG', async ({ page }) => {
  await setup(page, 'image-convert')
  await page.getByLabel('输出格式').selectOption('jpeg')
  const { data, name } = await exported(page)
  expect(name).toBe('photo.jpg')
  expect(data.readUInt16BE()).toBe(0xffd8)
})

test('等比缩放能生成新尺寸，超大图片禁止导出', async ({ page }) => {
  await setup(page, 'image-resize')
  const width = page.getByLabel('宽度（px）')
  await width.fill('20000')
  await expect(page.getByRole('button', { name: '下载图片' })).toBeDisabled()
  await width.fill('90')
  await expect(page.getByLabel('高度（px）')).toHaveValue('60')
  const { data } = await exported(page)
  expect(await pixels(page, data)).toMatchObject({ width: 90, height: 60 })
})

test('裁剪预设可随鼠标移动并导出', async ({ page }) => {
  await setup(page, 'image-crop')
  await page.getByRole('button', { name: '1:1', exact: true }).click()
  const selection = page.locator('.im-selection')
  await expect(selection).toBeVisible()
  const before = (await selection.boundingBox())!
  const x = before.x + before.width / 2,
    y = before.y + before.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 32, y, { steps: 4 })
  await page.mouse.up()
  expect((await selection.boundingBox())!.x).toBeGreaterThan(before.x)
  const { data } = await exported(page)
  expect(await pixels(page, data)).toMatchObject({ width: 240, height: 240 })
})

test('水印写入导出像素', async ({ page }) => {
  await setup(page, 'watermark')
  await page.getByLabel('水印文字').fill('HELLO')
  await page.locator('.im-water-input select').selectOption({ label: '平铺' })
  const { data } = await exported(page)
  expect(await pixels(page, data)).toMatchObject({ width: 360, height: 240, changed: true })
})

test('图片和 Base64 双向无损，拒绝伪造内容', async ({ page }) => {
  const raw = await setup(page, 'image-base64')
  await expect(page.getByLabel('Base64 结果')).toHaveValue(raw)
  await page.getByRole('button', { name: 'Base64 转图片', exact: true }).click()
  const text = page.getByLabel('Base64 内容')
  const parse = page.getByRole('button', { name: '解析图片' })
  await text.fill('data:image/png;base64,AAAA')
  await parse.click()
  await expect(page.locator('.tool-body [role=alert]')).toContainText('无法识别图片')
  await text.fill(raw.split(',')[1])
  await parse.click()
  const { data } = await exported(page)
  expect(data.toString('base64')).toBe(raw.split(',')[1])
})

test('初次与追加粘贴截图均可处理，输入框内粘贴不会触发加图', async ({ page }) => {
  await page.goto('/#/tool/image-convert')
  await expect(page.locator('.dropzone')).toBeVisible()
  async function paste(name: string, editing = false) {
    return page.evaluate(
      async ({ name, editing }) => {
        const canvas = document.createElement('canvas')
        canvas.width = 4
        canvas.height = 6
        const blob = await new Promise<Blob>((resolve) => canvas.toBlob((value) => resolve(value!)))
        const data = new DataTransfer()
        data.items.add(new File([blob], name, { type: 'image/png' }))
        const target = editing ? document.querySelector('input')! : document.body
        return target.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: data, cancelable: true, bubbles: true }),
        )
      },
      { name, editing },
    )
  }
  expect(await paste('ignore.png', true)).toBe(true)
  await expect(page.locator('.dropzone')).toBeVisible()
  expect(await paste('screen1.png')).toBe(false)
  await expect(page.getByRole('button', { name: '添加图片' })).toBeVisible()
  expect(await paste('screen2.png')).toBe(false)
  const { data } = await exported(page, /下载全部 ZIP/)
  // Batch output always prefixes each input with its sequence so duplicate names remain distinct.
  const entries = unzipSync(data)
  expect(Object.keys(entries)).toEqual(['1-screen1.png', '2-screen2.png'])
  for (const bytes of Object.values(entries)) {
    const png = Buffer.from(bytes)
    expect(png.toString('ascii', 1, 4)).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([4, 6])
  }
})
