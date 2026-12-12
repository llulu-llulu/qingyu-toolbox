import { expect, test } from '@playwright/test'
import { evaluate, formatNumber } from '../src/tools/daily/arithmetic'

test('表达式解析遵循幂运算结合顺序、支持常量并拒绝非法表达式', () => {
  const cases: [string, number][] = [
    ['2(3+4)', 14],
    ['sin(30)+cos(60)', 1],
    ['tan(π/4)', 1],
    ['2^3^2', 512],
    ['-2^2', -4],
    ['2^-3', 0.125],
    ['200*10%', 20],
    ['√(81)+3', 12],
    ['ln(e)', 1],
    ['1e+3*2', 2000],
    ['Ans*π', 2 * Math.PI],
    ['(2+3)!', 120],
  ]
  for (const [expr, value] of cases) {
    expect(evaluate(expr, !expr.includes('tan'), 2)).toBeCloseTo(value, 12)
  }
  for (const expr of [
    '2/0',
    '(-1)!',
    '√(−4)',
    '9+',
    '1;2',
    '1000000!',
    'abc(1)',
    'tan(90)',
    '2.3.4',
    '1e999',
  ]) {
    expect(() => evaluate(expr, true, 0)).toThrow()
  }
  expect(formatNumber(Number.MAX_VALUE)).toBe(Number.MAX_VALUE.toString())
})

test('密码生成保证所选字符集，支持隐藏且不写入浏览器存储', async ({ page }) => {
  await page.goto('/#/tool/password')
  const result = page.getByLabel('生成的密码')
  const value = (await result.innerText()).trim()
  expect(value).toHaveLength(20)
  expect(value).toMatch(/[A-Z]/)
  expect(value).toMatch(/[a-z]/)
  expect(value).toMatch(/[2-9]/)
  expect(value).toMatch(/[^A-Za-z0-9]/)
  expect(value).not.toMatch(/[01OIl]/)
  await page.getByRole('button', { name: '隐藏密码' }).click()
  await expect(result).toHaveText('•'.repeat(20))
  await page.getByRole('button', { name: '显示密码' }).click()
  await expect(result).toHaveText(value)
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  expect(stored).not.toContain(value)
  for (const name of ['大写字母', '小写字母', '特殊符号'])
    await page.getByRole('checkbox', { name }).uncheck()
  await expect(result).toHaveText(/^[2-9]{20}$/)
  await expect(page.getByRole('checkbox', { name: '数字' })).toBeDisabled()
})

test('批量 UUID v4 版本及变体正确，支持格式转换和导出', async ({ page }) => {
  await page.goto('/#/tool/uuid')
  const button = page.getByRole('button', { name: '生成 UUID', exact: true })
  const count = page.getByLabel('生成数量')
  await count.fill('1001')
  await expect(button).toBeDisabled()
  await count.fill('16')
  await button.click()
  const list = page.getByLabel('UUID 列表')
  const ids = (await list.inputValue()).split('\n')
  expect(new Set(ids).size).toBe(16)
  for (const value of ids)
    expect(value).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
  await page.getByLabel('保留连字符').uncheck()
  await page.getByLabel('大写字母').check()
  await expect(list).toHaveValue(ids.join('\n').toUpperCase().replaceAll('-', ''))
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载 TXT' }).click()
  expect((await download).suggestedFilename()).toBe('uuid.txt')
})

test('温度仿射换算、互换单位与二进制存储', async ({ page }) => {
  await page.goto('/#/tool/units')
  const input = page.getByLabel('待换算数值')
  const result = page.getByLabel('换算结果')
  await page.getByRole('button', { name: '温度', exact: true }).click()
  await input.fill('100')
  await expect(result).toHaveValue('212')
  await page.getByRole('button', { name: '交换单位' }).click()
  await expect(input).toHaveValue('212')
  await expect(result).toHaveValue('100')
  await page.getByRole('button', { name: '存储', exact: true }).click()
  await input.fill('1024')
  await page.getByLabel('目标单位').selectOption({ label: 'KiB' })
  await expect(result).toHaveValue('1')
})

test('日期间隔包含闰日，推算至月底自动截断', async ({ page }) => {
  await page.goto('/#/tool/date')
  await page.getByLabel('起始日期').fill('2024-01-31')
  await page.getByLabel('结束日期').fill('2024-03-01')
  await expect(page.locator('.daily-result')).toHaveText('30 天')
  await page.getByLabel('首尾两天均计入').check()
  await expect(page.locator('.daily-result')).toHaveText('31 天')
  await page.getByRole('button', { name: '日期推算' }).click()
  await page.getByLabel('推算数值').fill('1')
  await page.getByLabel('推算单位').selectOption({ label: '月' })
  await expect(page.locator('.daily-result')).toHaveText('2024-02-29')
  await page.getByLabel('推算数值').fill('-3')
  await expect(page.getByRole('alert')).toHaveText('请输入非负整数')
})

test('多计时模式独立运行，支持倒计时到期及秒表计次', async ({ page }) => {
  await page.goto('/#/tool/timer')
  const digits = page.getByRole('timer')
  await expect(digits).toHaveText('25:00')
  await page.getByRole('button', { name: '短休息 5 分' }).click()
  await expect(digits).toHaveText('05:00')
  await page.getByRole('button', { name: '倒计时', exact: true }).click()
  await page.getByLabel('分钟', { exact: true }).fill('0')
  const start = page.getByRole('button', { name: '开始', exact: true })
  await expect(start).toBeDisabled()
  await page.getByLabel('秒', { exact: true }).fill('1')
  await start.click()
  await expect(page.getByText('时间到', { exact: true })).toBeVisible()
  await expect(digits).toHaveText('00:00')
  await page.getByRole('button', { name: '秒表', exact: true }).click()
  await start.click()
  await expect(digits).not.toHaveText('00:00.00')
  await page.getByRole('button', { name: '计次' }).click()
  await page.getByRole('button', { name: '暂停' }).click()
  await expect(page.getByText('第 1 次', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: '继续' })).toBeVisible()
  await page.getByRole('button', { name: '重置' }).click()
  await expect(digits).toHaveText('00:00.00')
})

test('科学计算器支持键盘、函数、运算优先级及错误处理', async ({ page }) => {
  await page.goto('/#/tool/calculator')
  const formula = page.getByLabel('计算表达式')
  await formula.fill('sin(30)+2^3^2-3!')
  await formula.press('Enter')
  await expect(formula).toHaveValue('506.5')
  await formula.fill('√(81) / 0')
  await formula.press('Enter')
  await expect(page.getByText('除数不能为 0', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '弧度 RAD' }).click()
  await formula.fill('2cos(π)+abs(-4)+log(100)')
  await formula.press('Enter')
  await expect(formula).toHaveValue('4')
  for (const name of ['×', '3', '=']) await page.getByRole('button', { name, exact: true }).click()
  await expect(formula).toHaveValue('12')
})
