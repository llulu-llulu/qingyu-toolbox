import { expect, test } from '@playwright/test'

test('JSON 格式化保留长整数、重复键及字符串，语法错误可定位', async ({ page }) => {
  await page.goto('/#/tool/json')
  const source = page.getByLabel('JSON输入', { exact: true })
  const output = page.getByLabel('JSON输出', { exact: true })
  const json = '{"id":9007199254740993,"a":"a b","a":2}'
  await source.fill(json)
  await expect(output).toHaveValue('{\n  "id": 9007199254740993,\n  "a": "a b",\n  "a": 2\n}')
  await page.getByRole('button', { name: '压缩', exact: true }).click()
  await expect(output).toHaveValue(json)
  await source.fill('{\n"x":1,\n}')
  await expect(page.getByRole('alert')).toContainText('第 3 行，第 1 列')
  await expect(output).toHaveValue('')
  await page.getByRole('button', { name: '定位错误' }).click()
  expect(await source.evaluate((e: HTMLTextAreaElement) => e.selectionStart)).toBe(9)
})

test('正则 Worker 返回命名分组，在语法错误后可继续测零宽匹配', async ({ page }) => {
  await page.goto('/#/tool/regex')
  const pattern = page.getByRole('textbox', { name: '正则表达式', exact: true })
  await pattern.fill('(?<year>\\d{4})')
  await page.getByLabel('测试文本').fill('2024 - 2025')
  await expect(page.locator('.dev-highlight mark')).toHaveText(['2024', '2025'])
  await expect(page.locator('.dev-groups').first()).toContainText('year 2024')
  await page.getByLabel('g 全局').uncheck()
  await expect(page.locator('.dev-highlight mark')).toHaveCount(1)
  await pattern.fill('(')
  await expect(page.getByRole('alert')).toContainText('正则表达式无效')
  await pattern.fill('(?=2)')
  await page.getByLabel('g 全局').check()
  await expect(page.locator('.dev-highlight mark')).toHaveCount(4)
})

test('Base64 UTF-8 URL 安全模式往返转换及无效文本处理', async ({ page }) => {
  await page.goto('/#/tool/base64')
  const original = '你好🚀/?+'
  await page.getByLabel('文本输入').fill(original)
  await expect(page.getByLabel('Base64输出')).toHaveValue(Buffer.from(original).toString('base64'))
  await page.getByLabel('URL 安全模式').check()
  await expect(page.getByLabel('Base64输出')).toHaveValue(Buffer.from(original).toString('base64url'))
  await page.getByRole('button', { name: '反向转换' }).click()
  await expect(page.getByLabel('文本输出')).toHaveValue(original)
  await page.getByLabel('Base64输入').fill('!!invalid!!')
  await expect(page.getByRole('alert')).toContainText('Base64 内容无效')
})

test('URL 参数编码、表单转换和错误字符提示', async ({ page }) => {
  await page.goto('/#/tool/url')
  const original = 'A B+中文?'
  await page.getByLabel('文本输入').fill(original)
  await expect(page.getByLabel('URL 编码输出')).toHaveValue(encodeURIComponent(original))
  await page.getByLabel('编码范围').selectOption('form')
  await expect(page.getByLabel('URL 编码输出')).toHaveValue('A+B%2B%E4%B8%AD%E6%96%87%3F')
  await page.getByRole('button', { name: '反向转换' }).click()
  await expect(page.getByLabel('文本输出')).toHaveValue(original)
  await page.getByLabel('URL 编码输入').fill('%FF')
  await expect(page.getByRole('alert')).toContainText('无效的 URL 编码')
})

test('时间戳支持负值、毫秒精度和 UTC 日期输入', async ({ page }) => {
  await page.goto('/#/tool/timestamp')
  const source = page.getByLabel('Unix 时间戳')
  await source.fill('-0.125')
  await expect(page.getByText('1969-12-31T23:59:59.875Z', { exact: true })).toBeVisible()
  await source.fill('1704067200123')
  await expect(page.getByText('2024-01-01T00:00:00.123Z', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '日期转时间戳' }).click()
  await page.getByLabel('时区').selectOption('utc')
  await page.getByLabel('日期时间').fill('2000-01-01T00:00:01')
  await expect(page.getByText('946684801000', { exact: true })).toBeVisible()
})

test('CSV 和 JSON 双向转换保留前导零和带逗号字段，拒绝重复列名', async ({ page }) => {
  await page.goto('/#/tool/csv-json')
  const original = '学号,姓名\n001,"Lee, Cloud"'
  await page.getByLabel('CSV输入').fill(original)
  await expect(page.getByLabel('JSON输出')).toHaveValue(
    JSON.stringify([{ 学号: '001', 姓名: 'Lee, Cloud' }], null, 2),
  )
  await page.getByRole('button', { name: '反向转换' }).click()
  await expect(page.getByLabel('CSV输出')).toHaveValue(original)
  await page.getByRole('button', { name: '反向转换' }).click()
  await page.getByLabel('CSV输入').fill('列,列\n1,2')
  await expect(page.getByRole('alert')).toContainText('重复的列名')
})
