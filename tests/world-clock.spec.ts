import { test, expect } from '@playwright/test'
import { localTime, resolveTime } from '../src/tools/daily/zones'

test('同一时刻按季节使用正确的 UTC 偏移，支持半小时和 45 分钟时区', () => {
  const summer = Date.parse('2026-07-01T00:00:00Z')
  const winter = Date.parse('2026-01-01T00:00:00Z')
  expect(localTime('纽约', summer).offset).toBe(-240)
  expect(localTime('纽约', winter).offset).toBe(-300)
  expect(localTime('悉尼', summer).offset).toBe(600)
  expect(localTime('悉尼', winter).offset).toBe(660)
  expect(localTime('新德里', summer).time).toBe('05:30')
  expect(localTime('加德满都', summer).time).toBe('05:45')
  expect(resolveTime('纽约', '2026-03-08', '02:30')).toEqual([])
  expect(resolveTime('纽约', '2026-11-01', '01:30')).toEqual([
    Date.parse('2026-11-01T05:30:00Z'),
    Date.parse('2026-11-01T06:30:00Z'),
  ])
})

test('世界时钟按城市英文名添加、保存并移除城市，窄屏无溢出', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/#/tool/world-clock')
  await page.getByRole('button', { name: '添加城市', exact: true }).click()
  await page.getByRole('searchbox', { name: '搜索城市' }).fill('kathmandu')
  await page.getByRole('button', { name: '添加加德满都', exact: true }).click()
  const city = page.getByRole('region', { name: '加德满都时间' })
  await expect(city).toContainText('UTC+05:45')
  await page.reload()
  await expect(city).toBeVisible()
  const panel = page.locator('.tool-body')
  expect(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBeTruthy()
  await page.getByRole('button', { name: '移除加德满都' }).click()
  await expect(city).toHaveCount(0)
})

test('跨日换算，夏令时跳时提示和重复时段选择', async ({ page }) => {
  await page.goto('/#/tool/world-clock')
  await page.getByRole('button', { name: '时区换算', exact: true }).click()
  const date = page.getByLabel('当地日期', { exact: true })
  const time = page.getByLabel('当地时间', { exact: true })
  await date.fill('2026-07-01')
  await time.fill('08:00')
  const ny = page.getByRole('region', { name: '纽约时间' })
  await expect(ny).toContainText('前一天')
  await expect(ny).toContainText('夏令')
  await expect(ny.locator('time')).toHaveText('20:00')
  await page.getByLabel('基准城市').selectOption({ label: '纽约' })
  await expect(date).toHaveValue('2026-06-30')
  await expect(time).toHaveValue('20:00')
  await date.fill('2026-03-08')
  await time.fill('02:30')
  await expect(page.getByRole('alert')).toContainText('时间不存在')
  await date.fill('2026-11-01')
  await time.fill('01:30')
  const bj = page.getByRole('region', { name: '北京时间' }).locator('time')
  await expect(bj).toHaveText('13:30')
  await page.getByRole('radio', { name: /第二次/ }).check()
  await expect(bj).toHaveText('14:30')
})
