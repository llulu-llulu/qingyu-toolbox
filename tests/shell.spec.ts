import { test, expect, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('工具目录无重复项，类别共 36 个工具，快捷键搜索后可返回之前的类别', async ({ page }) => {
  await page.goto('/')
  const cards = page.locator('.launch')
  await expect(cards).toHaveCount(36)
  const all = await cards.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))
  expect(new Set(all).size).toBe(36)
  const byGroup = []
  for (const name of ['开发工具', '图片工具', '文件工具', '文本工具', '设计工具', '日常工具']) {
    await button(page, name).click()
    await expect(cards).toHaveCount(6)
    byGroup.push(
      ...(await cards.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))),
    )
  }
  expect(byGroup.sort()).toEqual(all.sort())
  const search = page.getByRole('textbox', { name: '搜索工具' })
  await page.keyboard.press('Control+k')
  await expect(search).toBeFocused()
  await search.fill('不可能匹配的关键词')
  await expect(cards).toHaveCount(0)
  await search.fill('PDF   合并')
  await expect(cards.first()).toHaveText(/PDF 合并/)
  await search.press('Enter')
  await expect(page.getByRole('dialog', { name: 'PDF 合并' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, '清除搜索').click()
  await expect(cards).toHaveCount(6)
  await expect(button(page, '日常工具')).toHaveAttribute('aria-current', 'page')
})

test('收藏、视图和主题能持久保存，使用记录可清空和停用', async ({ page }) => {
  await page.goto('/')
  await button(page, '收藏图片压缩').click()
  await button(page, '我的收藏').click()
  await expect(page.locator('.launch')).toHaveCount(1)
  await button(page, '列表视图').click()
  await page.getByRole('switch', { name: '深色模式' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.list .launch')).toHaveCount(1)
  await button(page, '图片压缩').click()
  await page.getByRole('dialog').getByRole('button', { name: '取消收藏图片压缩' }).click()
  await button(page, '关闭').click()
  await expect(page.getByText('还没有收藏的工具')).toBeVisible()
  await button(page, '最近使用').click()
  await expect(page.locator('.launch')).toHaveCount(1)
  await button(page, '清空记录').click()
  await button(page, '确认清空').click()
  await expect(page.locator('.launch')).toHaveCount(0)
  await button(page, '偏好设置').click()
  await page.getByRole('switch', { name: '记录最近使用的工具' }).click()
  await button(page, '关闭').click()
  await button(page, '全部工具').click()
  await button(page, '密码生成器').click()
  await expect(page.getByLabel('生成的密码')).toBeVisible()
  await button(page, '关闭').click()
  await button(page, '最近使用').click()
  await expect(page.locator('.launch')).toHaveCount(0)
})

test('小屏导航栏不占正文宽度，菜单可以跳转到指定分类', async ({ page }) => {
  await page.goto('/')
  for (const width of [320, 360, 390, 430, 540, 690, 768, 800, 820, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(page.locator('.hero')).toBeVisible()
    const { content, scroll } = await page.evaluate(() => ({
      content: document.querySelector('main')!.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }))
    expect(scroll).toBeLessThanOrEqual(width)
    if (width <= 800) expect(content).toEqual(width)
  }
  await page.setViewportSize({ width: 375, height: 760 })
  await button(page, '打开导航').click()
  await button(page, '设计工具').click()
  await expect(page.locator('.launch')).toHaveCount(6)
  await button(page, '二维码生成').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await button(page, '关闭').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('36 项工具均能在窄屏加载，不存在横向溢出', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 320, height: 700 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const card of await page.locator('.launch').all()) {
    const name = await card.getAttribute('aria-label')
    await card.click()
    await expect(page.locator('.tool-body > :not(.loading)').first()).toBeVisible()
    await expect(page.locator('.tool-body')).not.toContainText('加载遇到问题')
    const scroll = await page.locator('.tool-body').evaluate((el) => el.scrollWidth - el.clientWidth)
    expect(scroll, name!).toBeLessThanOrEqual(1)
    await button(page, '关闭').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test.describe('生产构建离线验证', () => {
  test.use({ serviceWorkers: 'allow' })
  test('初次加载后在断网状态重开站点，验证正则 Worker 和 PDF 转图片', async ({ page, context }) => {
    test.setTimeout(60_000)
    await page.goto('/')
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('.launch')).toHaveCount(36)
    await button(page, '正则表达式').click()
    await page.getByRole('textbox', { name: '正则表达式' }).fill('a+')
    await page.getByLabel('测试文本').fill('abc aa')
    await expect(page.locator('.dev-highlight mark')).toHaveText(['a', 'aa'])
    await button(page, '关闭').click()
    await button(page, 'PDF 转图片').click()
    const pdf = await PDFDocument.create()
    pdf.addPage([88, 60])
    await page.locator('dialog input[type=file]').setInputFiles({
      name: 'offline.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    })
    const download = page.waitForEvent('download')
    await button(page, '转换并下载').click()
    expect((await download).suggestedFilename()).toMatch(/\.png$/)
  })
})
