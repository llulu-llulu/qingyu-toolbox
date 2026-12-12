import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function source(page: Page, name: string, color: string, width = 60, height = 40) {
  const data = await page.evaluate(
    ({ color, width, height }) => {
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const context = c.getContext('2d')!
      context.fillStyle = color
      context.fillRect(0, 0, width, height)
      return c.toDataURL().split(',')[1]
    },
    { color, width, height },
  )
  return { name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }
}

async function exportPng(page: Page) {
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载 PNG' }).click()
  const file = await wait
  expect(file.suggestedFilename()).toBe('stitched.png')
  const data = await readFile(await file.path())
  return page.evaluate(async (png) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + png
    await image.decode()
    const c = document.createElement('canvas')
    c.width = image.width
    c.height = image.height
    const context = c.getContext('2d')!
    context.drawImage(image, 0, 0)
    function sample(ratio: number) {
      return [...context.getImageData(c.width * ratio, c.height * ratio, 1, 1).data]
    }
    return {
      width: c.width,
      height: c.height,
      first: sample(0.25),
      center: sample(0.5),
      last: sample(0.75),
    }
  }, data.toString('base64'))
}

test('图片拼接可调整顺序和方向，PNG 保留间距与透明度', async ({ page }) => {
  await page.goto('/#/tool/image-stitch')
  const files = page.locator('.tool-body input[type=file]')
  await files.setInputFiles([
    await source(page, 'red.png', '#ff0000'),
    await source(page, 'blue.png', '#0000ff'),
  ])
  await expect(page.getByRole('img', { name: '拼接预览' })).toBeVisible()
  await page.getByLabel('图片间距').fill('10')
  await page.getByLabel('背景色').fill('#00ff00')
  const red = [255, 0, 0, 255]
  const blue = [0, 0, 255, 255]
  expect(await exportPng(page)).toEqual({
    width: 60,
    height: 90,
    first: red,
    center: [0, 255, 0, 255],
    last: blue,
  })
  await page.getByRole('button', { name: '上移 blue.png' }).click()
  await page.getByRole('button', { name: '横向拼接' }).click()
  await page.getByLabel('透明背景').check()
  expect(await exportPng(page)).toEqual({
    width: 130,
    height: 40,
    first: blue,
    center: [0, 0, 0, 0],
    last: red,
  })
  await page.getByRole('button', { name: '移除 red.png' }).click()
  await expect(page.getByRole('button', { name: '下载 PNG' })).toHaveCount(0)
  await files.setInputFiles(await source(page, 'small.png', '#ffffff', 20, 20))
  await page.getByLabel('等比缩放至相同高度').check()
  await expect(page.locator('.tool-body')).toContainText('60 × 20 px')
})

test('拼接超长图片自动缩放，窄屏不溢出', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await page.goto('/#/tool/image-stitch')
  const strip = await source(page, 'an-unusually-long-name-for-a-picture.png', '#999999', 30, 9300)
  await page.locator('.tool-body input[type=file]').setInputFiles([strip, strip])
  const content = page.locator('.tool-body')
  await expect(content).toContainText('已等比缩小图片')
  await expect(content).toContainText('26 × 16384 px')
  expect(await content.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.getByRole('button', { name: '清空' }).click()
  await expect(content).toContainText('选择或拖入')
})
