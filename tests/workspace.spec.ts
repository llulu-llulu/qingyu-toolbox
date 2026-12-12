import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('拼音、首字母和键盘导航能选中正确的工具', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('textbox', { name: '搜索工具' })
  await search.fill('tpys')
  await expect(page.locator('.launch')).toHaveCount(1)
  await expect(page.locator('.launch')).toHaveAttribute('aria-label', '图片压缩')
  await search.fill('tupianpinjie')
  await expect(page.locator('.launch').first()).toHaveAttribute('aria-label', '图片拼接')
  await search.fill('pdfhb')
  await expect(page.locator('.launch').first()).toHaveAttribute('aria-label', 'PDF 合并')
  await search.fill('erweima')
  await expect(page.locator('.launch')).toHaveCount(2)
  await search.press('ArrowDown')
  await expect(button(page, '二维码生成')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(button(page, '二维码识别')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: '二维码识别' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, '二维码识别')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(search).toBeFocused()
})

test('工具分享链接不包含输入内容或网址中的查询参数', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto('/?context=private#/tool/json')
  await page.getByLabel('JSON输入', { exact: true }).fill('{"field":"sensitive"}')
  await button(page, '复制工具链接').click()
  const canonical = new URL('/#/tool/json', page.url()).href
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(canonical)
})

test('收藏可置顶、取消、导出和去重合并，错误文件不会污染收藏', async ({ page }) => {
  await page.goto('/')
  await button(page, '收藏图片拼接').click()
  await button(page, '收藏JSON 格式化').click()
  await button(page, '我的收藏').click()
  await button(page, '管理收藏').click()
  await button(page, '置顶图片拼接').click()
  const exportWait = page.waitForEvent('download')
  await button(page, '导出收藏').click()
  const file = await exportWait
  const buffer = await readFile(await file.path())
  expect(JSON.parse(buffer.toString())).toEqual({
    schema: 'qingyu.favorites.v1',
    tools: ['image-stitch', 'json'],
  })
  await button(page, '保存收藏').click()
  await expect(page.locator('.launch').first()).toHaveAttribute('aria-label', '图片拼接')
  await page.reload()
  await expect(page.locator('.launch').first()).toHaveAttribute('aria-label', '图片拼接')
  await button(page, '取消收藏图片拼接').click()
  await button(page, '管理收藏').click()
  const input = page.locator('dialog input[type=file]')
  const info = { name: 'test.json', mimeType: 'application/json' }
  await input.setInputFiles({
    ...info,
    buffer: Buffer.from('{"schema":"qingyu.favorites.v1","tools":["unknown"]}'),
  })
  await expect(page.getByRole('status')).toContainText('有效收藏文件')
  await expect(page.locator('dialog li')).toHaveCount(1)
  await input.setInputFiles({ ...info, buffer })
  await expect(page.locator('dialog li')).toHaveCount(2)
  await button(page, '移除图片拼接').click()
  await button(page, '取消').click()
  await expect(page.locator('.launch')).toHaveCount(1)
  await page.setViewportSize({ width: 320, height: 720 })
  await button(page, '管理收藏').click()
  await input.setInputFiles({ ...info, buffer })
  await expect(page.locator('dialog li')).toHaveCount(2)
  expect(await page.locator('.tool-body').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await button(page, '保存收藏').click()
  await expect(page.locator('.launch')).toHaveCount(2)
  await expect(page.locator('.launch').last()).toHaveAttribute('aria-label', '图片拼接')
})
