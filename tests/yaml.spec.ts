import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('YAML 与 JSON 的往返转换、锚点、引号和导出', async ({ page }) => {
  await page.goto('/#/tool/yaml-json')
  const input = page.getByLabel('YAML输入', { exact: true })
  const output = page.getByLabel('JSON输出', { exact: true })
  await page.getByRole('button', { name: '示例', exact: true }).click()
  await expect(output).toHaveValue(/"project": "海岸"/)
  const data = { code: '007', tags: ['中文', true, 3.5, null] }
  const json = JSON.stringify({ original: data, copy: data }, null, 2)
  await input.fill('original: &item\n  code: "007"\n  tags: [中文, true, 3.5, null]\ncopy: *item')
  await expect(output).toHaveValue(json)
  const swap = page.getByRole('button', { name: '反向转换' })
  await swap.click()
  const yaml = page.getByLabel('YAML输出', { exact: true })
  await expect(yaml).toHaveValue(/original:/)
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载结果' }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toBe('data.yaml')
  expect(await readFile(await file.path(), 'utf8')).toBe(await yaml.inputValue())
  await swap.click()
  await expect(output).toHaveValue(json)
})

test('YAML 拒绝显式标签、循环引用、过多别名和有损转换，并可恢复', async ({ page }) => {
  await page.goto('/#/tool/yaml-json')
  const input = page.getByLabel('YAML输入', { exact: true })
  const invalid = [
    ['x: !unknown value', '标签'],
    ['items: &list [*list]', '循环引用'],
    ['a: &item 1\nb: [' + Array(33).fill('*item').join(', ') + ']', '别名超过'],
    ['a: 1\na: 2', '重复键名'],
    ['id: 9007199254740993', '丢失精度'],
    ['x: .nan', '无穷大'],
    ['a: 1\n---\nb: 2', '一份 YAML 文档'],
  ]
  for (const [value, message] of invalid) {
    await input.fill(value)
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(page.getByRole('button', { name: '下载结果' })).toBeDisabled()
  }
  await input.fill('ok: true')
  await expect(page.getByLabel('JSON输出')).toHaveValue('{\n  "ok": true\n}')
})

test('JSON 转 YAML 仅接受严格 JSON 并拒绝重复键', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  await page.goto('/#/tool/yaml-json')
  await page.getByRole('button', { name: 'JSON → YAML' }).click()
  const input = page.getByLabel('JSON输入', { exact: true })
  await input.fill('{"x": 1, "x": 2}')
  await expect(page.getByRole('alert')).toContainText('重复键名')
  await input.fill('{"x": [1,]}')
  await expect(page.getByRole('alert')).toContainText('最后一项')
  await input.fill('{"x": [1, 2]}')
  await expect(page.getByLabel('YAML输出')).toHaveValue(/- 2/)
  expect(await page.locator('.dev-workbench').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(
    true,
  )
})
