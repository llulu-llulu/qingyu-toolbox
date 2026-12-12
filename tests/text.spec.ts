import { test, expect } from '@playwright/test'

test('Markdown 安全预览、导出和草稿开关', async ({ page }) => {
  await page.goto('/#/tool/markdown')
  const source = page.getByRole('textbox', { name: 'Markdown 源码' })
  const preview = page.getByRole('article', { name: '实时预览' })
  await source.waitFor()
  await page.locator('.tool-body input[type=file]').setInputFiles({
    name: '文稿.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('清单'),
  })
  await expect(source).toHaveValue('清单')
  await source.selectText()
  await page.getByRole('button', { name: '加粗' }).click()
  await expect(source).toHaveValue('**清单**')
  await expect(preview.locator('strong')).toHaveText('清单')
  const requests: string[] = []
  await page.route('https://track.invalid/**', (route) => {
    requests.push(route.request().url())
    return route.abort()
  })
  const doc = [
    '# 文稿',
    '',
    '- [x] 已完成',
    '',
    '| 一 | 二 |',
    '| --- | --- |',
    '| 甲 | 乙 |',
    '',
    '![图片](https://track.invalid/img)',
    '[危险](javascript:alert(1))',
    '',
    '<img src="https://track.invalid/x" onerror="alert(1)">',
  ].join('\n')
  await source.fill(doc)
  await expect(preview.getByRole('heading', { name: '文稿' })).toBeVisible()
  await expect(preview.getByRole('checkbox')).toBeChecked()
  await expect(preview.getByRole('cell', { name: '甲' })).toBeVisible()
  await expect(preview.locator('img, script, a')).toHaveCount(0)
  expect(requests).toEqual([])
  expect(await page.evaluate(() => localStorage.getItem('qingyu:markdown-draft'))).toBeNull()
  await page.getByLabel('自动保存到本机').check()
  await page.reload()
  await expect(source).toHaveValue(doc)
  await page.getByLabel('自动保存到本机').uncheck()
  expect(await page.evaluate(() => localStorage.getItem('qingyu:markdown-draft'))).toBeNull()
  for (const name of ['下载 .md', '导出 HTML']) {
    const downloaded = page.waitForEvent('download')
    await page.getByRole('button', { name }).click()
    const output = await downloaded
    const body = await (await output.createReadStream()).toArray()
    const text = Buffer.concat(body).toString()
    if (name === '下载 .md') expect(text).toBe(doc)
    else {
      expect(text).toContain('<h1>文稿</h1>')
      expect(text).not.toContain('<img')
      expect(text).not.toContain('javascript:')
    }
  }
})

test('中英文和 emoji 按用户可见字符统计', async ({ page }) => {
  await page.goto('/#/tool/word-count')
  await page.getByLabel('统计文本').fill('你好吗？\nIt’s fun! 👨‍👩‍👦')
  await expect(page.getByText('共 5 字')).toBeVisible()
  const stats = page.locator('.txt-stats .panel')
  await expect(stats.filter({ hasText: '总字符' }).locator('strong')).toHaveText('16')
  await expect(stats.filter({ hasText: '汉字' }).locator('strong')).toHaveText('3')
  await expect(stats.filter({ hasText: '英文单词' }).locator('strong')).toHaveText('2')
  await expect(stats.filter({ hasText: 'UTF-8' }).locator('strong')).toHaveText('43')
})

test('文本对比标记修改、忽略首尾空白与交换列', async ({ page }) => {
  await page.goto('/#/tool/text-diff')
  await page.getByLabel('原始文本').fill('甲\n乙\n丙')
  await page.getByLabel('修改后文本').fill('甲 \n己\n丙\n丁')
  await page.getByLabel('忽略首尾空白').check()
  await expect(page.getByText('修改 1 行')).toBeVisible()
  await expect(page.getByText('新增 1 行')).toBeVisible()
  await page.getByLabel('仅显示差异').check()
  await expect(page.locator('.txt-diff-row')).toHaveCount(2)
  await expect(page.locator('.txt-diff-row mark')).toHaveText(['乙', '己'])
  await page.getByRole('button', { name: '交换', exact: true }).click()
  await expect(page.getByText('删除 1 行')).toBeVisible()
})

test('命名转换识别缩写与多行内容', async ({ page }) => {
  await page.goto('/#/tool/case')
  await page.getByLabel('原始文本').fill('XMLHttpRequest\nHello WORLD')
  await page.getByRole('button', { name: 'camelCase' }).click()
  await expect(page.getByLabel('转换结果')).toHaveValue('xmlHttpRequest\nhelloWorld')
  await page.getByRole('button', { name: 'snake_case' }).click()
  await expect(page.getByLabel('转换结果')).toHaveValue('xml_http_request\nhello_world')
})

test('按行去重并进行自然排序', async ({ page }) => {
  await page.goto('/#/tool/lines')
  await page.getByLabel('原始文本').fill('  a10\nA10\n   \na2\na2\n')
  await expect(page.getByLabel('整理结果')).toHaveValue('a10\nA10\na2')
  await page.getByLabel('去重时忽略大小写').check()
  await page.getByRole('dialog').getByRole('combobox', { name: '排序' }).selectOption('asc')
  await expect(page.getByLabel('整理结果')).toHaveValue('a2\na10')
})

test('批量替换规则按字面量匹配且不会重复应用', async ({ page }) => {
  await page.goto('/#/tool/replace')
  await page.getByLabel('原始文本').fill('a.* A.* .')
  await page.getByLabel('查找内容 1').fill('a.*')
  await page.getByLabel('替换为 1').fill('.')
  await page.getByRole('button', { name: '添加规则' }).click()
  await page.getByLabel('查找内容 2').fill('.')
  await page.getByLabel('替换为 2').fill('$&')
  await page.getByLabel('忽略大小写').check()
  await expect(page.getByLabel('替换结果')).toHaveValue('. . $&')
  await expect(page.getByText('已替换 3 处')).toBeVisible()
})
