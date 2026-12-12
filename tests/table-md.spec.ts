import { expect, test } from '@playwright/test'

test('Excel 粘贴、表头设置、列对齐及完整 Markdown 下载', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/tool/table-md')
  const source = page.getByRole('textbox', { name: '表格数据' })
  const output = page.getByRole('textbox', { name: 'Markdown 结果' })
  await source.fill('商品\t数量\n苹果, 香蕉\t5\n梨\t10\n')
  await expect(page.getByRole('columnheader', { name: '商品' })).toBeVisible()
  await page.getByLabel('第 1 列对齐').selectOption('center')
  await page.getByLabel('第 2 列对齐').selectOption('right')
  await expect(page.getByRole('cell', { name: '10' })).toHaveCSS('text-align', 'right')
  const expected = '| 商品 | 数量 |\n| :---: | ---: |\n| 苹果, 香蕉 | 5 |\n| 梨 | 10 |'
  await expect(output).toHaveValue(expected)
  await page.getByRole('button', { name: '复制', exact: true }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载 .md' }).click()
  const stream = await (await downloaded).createReadStream()
  expect(Buffer.concat(await stream.toArray()).toString()).toBe(expected)
  await page.getByLabel('首行作为表头').uncheck()
  await expect(page.getByRole('columnheader', { name: '列 1' })).toBeVisible()
  await expect(page.getByRole('cell', { name: '商品' })).toBeVisible()
  await page.getByRole('button', { name: '重置对齐' }).click()
  await expect(output).toHaveValue(/^\| 列 1 \| 列 2 \|\n\| --- \| --- \|\n\| 商品 \| 数量 \|/)
})

test('CSV 引号、换行、缺列和 HTML 安全转义', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/#/tool/table-md')
  const source = page.getByRole('textbox', { name: '表格数据' })
  const output = page.getByRole('textbox', { name: 'Markdown 结果' })
  await source.fill(
    '名称,备注,标签\n"苹果, 梨","第一行\n第二行",a|b\n<img src=x onerror=alert(1)>,**重点**',
  )
  await expect(page.getByRole('cell', { name: '苹果, 梨' })).toBeVisible()
  await expect(page.getByRole('table').locator('img, script')).toHaveCount(0)
  await expect(output).toHaveValue(
    [
      '| 名称 | 备注 | 标签 |',
      '| --- | --- | --- |',
      '| 苹果, 梨 | 第一行<br>第二行 | a\\|b |',
      '| &lt;img src=x onerror=alert(1)&gt; | \\*\\*重点\\*\\* |  |',
    ].join('\n'),
  )
  await expect(page.getByText(/缺失单元格已补空/)).toBeVisible()
  expect(
    await page.locator('dialog .tool-body').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
  await page.getByRole('combobox', { name: '分隔符' }).selectOption('semicolon')
  await source.fill('甲;乙\n3,14;5')
  await expect(output).toHaveValue('| 甲 | 乙 |\n| --- | --- |\n| 3,14 | 5 |')
})

test('无效、空白及超限表格阻止导出，预览限制不截断导出的内容', async ({ page }) => {
  await page.goto('/#/tool/table-md')
  const source = page.getByRole('textbox', { name: '表格数据' })
  const download = page.getByRole('button', { name: '下载 .md' })
  await expect(download).toBeDisabled()
  await source.fill(' , \n,')
  await expect(page.getByRole('alert')).toContainText('内容为空')
  await source.fill('a,b\n"未闭合,abc')
  await expect(page.getByRole('alert')).toContainText('双引号')
  await source.fill('a,'.repeat(64) + 'b')
  await expect(page.getByRole('alert')).toContainText('64 列')
  await source.fill('a,b\n'.repeat(2001))
  await expect(page.getByRole('alert')).toContainText('2,000 行')
  await expect(download).toBeDisabled()
  await source.fill('列名,序号\n' + Array.from({ length: 25 }, (_, i) => '条目,' + (i + 1)).join('\n'))
  await expect(page.getByRole('table').locator('tbody tr')).toHaveCount(20)
  await expect(page.getByRole('textbox', { name: 'Markdown 结果' })).toHaveValue(/\| 条目 \| 25 \|$/)
  await expect(download).toBeEnabled()
  await page.getByRole('button', { name: '清空', exact: true }).click()
  await expect(download).toBeDisabled()
})
