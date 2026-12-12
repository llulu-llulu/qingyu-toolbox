import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { degrees, PDFDocument, rgb } from 'pdf-lib'
import { unzipSync } from 'fflate'

async function pdf(name: string, widths = [80, 100, 120], rotated = -1) {
  const document = await PDFDocument.create()
  for (const [i, width] of widths.entries()) {
    const page = document.addPage([width, 60])
    page.drawRectangle({ x: 0, y: 0, width, height: 60, color: rgb(1, 0, 0) })
    if (i === rotated) page.setRotation(degrees(90))
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await document.save()) }
}

async function open(page: Page, slug: string) {
  await page.goto('/#/tool/' + slug)
  const tool = page.locator('.files-tool')
  await expect(tool).toBeVisible()
  return tool
}

async function getFile(page: Page, caption: string) {
  const [result] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: caption, exact: true }).click(),
  ])
  return { name: result.suggestedFilename(), buffer: await readFile(await result.path()) }
}

test('合并 PDF 会拒绝损坏的文档，并按调整后的次序合并', async ({ page }) => {
  const tool = await open(page, 'pdf-merge')
  const input = tool.locator('input[type=file]')
  await input.setInputFiles({ name: '损坏.pdf', mimeType: 'application/pdf', buffer: Buffer.from('abc') })
  await expect(tool.getByRole('alert')).toContainText('无法读取')
  await input.setInputFiles([await pdf('甲.pdf', [80, 100]), await pdf('乙.pdf', [120])])
  await tool.getByRole('button', { name: '上移 乙.pdf' }).click()
  await tool.getByPlaceholder('合并文档').fill('顺序合并')
  const result = await getFile(page, '合并并下载')
  expect(result.name).toBe('顺序合并.pdf')
  const output = await PDFDocument.load(result.buffer)
  expect(output.getPages().map((p) => p.getWidth())).toEqual([120, 80, 100])
})

test('PDF 拆分支持提取指定顺序、中文标点、逐页打包及页码校验', async ({ page }) => {
  const tool = await open(page, 'pdf-split')
  await tool.locator('input[type=file]').setInputFiles(await pdf('pages.pdf'))
  const range = tool.getByPlaceholder(/全部页面/)
  await range.fill('1-4')
  await expect(tool.getByRole('alert')).toContainText('超出范围')
  await expect(tool.getByRole('button', { name: '提取并下载' })).toBeDisabled()
  await range.fill('3，1-2，1')
  const { buffer } = await getFile(page, '提取并下载')
  const output = await PDFDocument.load(buffer)
  expect(output.getPages().map((p) => p.getWidth())).toEqual([120, 80, 100])
  await tool.getByLabel('拆分方式').selectOption('separate')
  await range.fill('2-3')
  const zip = unzipSync((await getFile(page, '拆分并下载')).buffer)
  expect(Object.keys(zip)).toEqual(['第02页.pdf', '第03页.pdf'])
  const second = await PDFDocument.load(zip['第02页.pdf'])
  expect(second.getPageCount()).toBe(1)
  expect(second.getPage(0).getWidth()).toBe(100)
})

test('PDF 旋转保持未选页面并叠加原角度', async ({ page }) => {
  const tool = await open(page, 'pdf-rotate')
  await tool.locator('input[type=file]').setInputFiles(await pdf('p.pdf', [80, 100, 120], 1))
  await tool.getByPlaceholder(/全部页面/).fill('2-3')
  await tool.getByLabel('旋转角度').selectOption('-90')
  await tool.getByRole('button', { name: '预览页面' }).click()
  await expect(tool.getByLabel('预览第 2 页')).toBeVisible()
  await tool.getByRole('button', { name: '下一页' }).click()
  await expect(tool.getByLabel('预览第 3 页')).toBeVisible()
  await expect(tool.getByLabel('预览第 3 页')).toHaveAttribute('height', '480')
  await tool.getByRole('button', { name: '收起预览' }).click()
  const pdfData = await getFile(page, '旋转并下载')
  const out = await PDFDocument.load(pdfData.buffer)
  expect(out.getPages().map((p) => p.getRotation().angle)).toEqual([0, 0, 270])
})

test('图片转 PDF 能按顺序处理混合格式并保留原始宽高比', async ({ page }) => {
  const tool = await open(page, 'images-pdf')
  const images = await page.evaluate(() =>
    ['image/png', 'image/jpeg'].map((mimeType, i) => {
      const canvas = document.createElement('canvas')
      canvas.width = i ? 40 : 80
      canvas.height = i ? 80 : 40
      canvas.getContext('2d')!.fillRect(0, 0, 10, 10)
      return { name: i ? '高.jpg' : '宽.png', mimeType, data: canvas.toDataURL(mimeType).split(',')[1] }
    }),
  )
  await tool.locator('input[type=file]').setInputFiles(
    images.map(({ name, mimeType, data }) => ({
      name,
      mimeType,
      buffer: Buffer.from(data, 'base64'),
    })),
  )
  await tool.getByRole('button', { name: '上移 高.jpg' }).click()
  await tool.getByLabel('纸张尺寸').selectOption('original')
  const out = await PDFDocument.load((await getFile(page, '生成并下载')).buffer)
  expect(out.getPages().map((p) => [p.getWidth(), p.getHeight()])).toEqual([
    [30, 60],
    [60, 30],
  ])
})

test('PDF 转图片能渲染实际像素，单页输出 PNG，多页打包 JPEG', async ({ page }) => {
  const tool = await open(page, 'pdf-images')
  await tool.locator('input[type=file]').setInputFiles(await pdf('red.pdf'))
  const range = tool.getByPlaceholder(/全部页面/)
  await range.fill('2')
  const out = await getFile(page, '转换并下载')
  expect(out.name).toMatch(/\.png$/)
  const decoded = await page.evaluate(async (src) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + src
    await img.decode()
    const context = document.createElement('canvas').getContext('2d')!
    context.drawImage(img, 0, 0)
    return [img.naturalWidth, img.naturalHeight, ...context.getImageData(10, 10, 1, 1).data]
  }, out.buffer.toString('base64'))
  expect(decoded).toEqual([200, 120, 255, 0, 0, 255])
  await range.fill('1,3')
  await tool.getByLabel('图片格式').selectOption('jpg')
  const zip = unzipSync((await getFile(page, '转换并下载')).buffer)
  expect(Object.keys(zip)).toEqual(['第01页.jpg', '第03页.jpg'])
  expect(Array.from(zip['第03页.jpg'].slice(0, 2))).toEqual([255, 216])
})

test('ZIP 打包能完整保留重名文件、空文件和多块数据', async ({ page }) => {
  const tool = await open(page, 'zip')
  const files = [
    { name: 'report.txt', mimeType: 'text/plain', buffer: Buffer.from('数据') },
    { name: 'report.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) },
    { name: '大文件.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(1_100_000, 128) },
  ]
  await tool.locator('input[type=file]').setInputFiles(files)
  const zip = unzipSync((await getFile(page, '打包并下载')).buffer)
  expect(Object.keys(zip)).toEqual(['report.txt', 'report (2).txt', '大文件.bin'])
  expect(Buffer.from(zip['report.txt']).toString()).toBe('数据')
  expect(zip['report (2).txt']).toHaveLength(0)
  expect(Buffer.from(zip['大文件.bin']).equals(files[2].buffer)).toBe(true)
})
