import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { degrees, PDFDocument, rgb } from 'pdf-lib'

async function openOrganizer(page: Page, count: number) {
  const doc = await PDFDocument.create()
  for (let i = 0; i < count; i++) {
    const sheet = doc.addPage([80 + i * 20, 60])
    sheet.drawRectangle({ x: 5, y: 15, width: 10, height: 20, color: rgb(0, 0, 1) })
    if (i === 1) sheet.setRotation(degrees(90))
  }
  await page.goto('/#/tool/pdf-organize')
  const tool = page.locator('.files-tool')
  await tool.locator('input[type=file]').setInputFiles({
    name: '文档.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  })
  await expect(tool.locator('.files-organize')).toBeVisible()
  return (name: string) => tool.getByRole('button', { name, exact: true })
}

test('PDF 页面整理可预览、调整顺序、恢复、叠加旋转并输出真实文档', async ({ page }) => {
  const button = await openOrganizer(page, 3)
  await button('上移第 2 页').click()
  await button('旋转第 2 页').click()
  await expect(page.getByLabel('预览第 2 页')).toBeVisible()
  await button('移除第 3 页').click()
  await button('恢复第 3 页').click()
  await button('移除第 1 页').click()
  await button('查看原文第 3 页').click()
  await page.getByLabel('目标页码').fill('1')
  await button('移动').click()
  await expect(page.getByText('保留 2 / 3 页')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), button('整理并下载').click()])
  const result = await PDFDocument.load(await readFile(await download.path()))
  expect(result.getPages().map((sheet) => [sheet.getWidth(), sheet.getRotation().angle])).toEqual([
    [120, 0],
    [100, 180],
  ])
})

test('PDF 页面整理避免空文档并允许重置', async ({ page }) => {
  const button = await openOrganizer(page, 1)
  await button('移除第 1 页').click()
  await expect(page.getByRole('alert')).toContainText('请至少保留一页')
  await expect(button('整理并下载')).toBeDisabled()
  await button('全部重置').click()
  await expect(button('整理并下载')).toBeEnabled()
})

test('PDF 页面整理在窄屏可跨组调整页序并支持逆序', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  const button = await openOrganizer(page, 10)
  await button('下一组').click()
  await button('上移第 9 页').click()
  await expect(button('查看原文第 9 页')).toHaveAttribute('aria-pressed', 'true')
  await button('逆序').click()
  await expect(button('查看原文第 10 页')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('上移第 10 页')).toBeDisabled()
  expect(await page.locator('.files-organize').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
    true,
  )
})
