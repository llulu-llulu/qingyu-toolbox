import { useMemo, useState } from 'react'
import { Download, Eraser, FileText } from 'lucide-react'
import { CopyButton, download } from '../../ui'
import { alignments, parseTable, toMarkdown, type Align, type Format } from './table'
import './table.css'

const sample = '项目\t负责人\t进度\n首页设计\t小林\t100%\n交互原型\t阿南\t75%\n可用性测试\t小周\t30%'
const formats = { auto: '自动识别', tsv: 'Excel / TSV', csv: 'CSV（逗号）', semicolon: 'CSV（分号）' }
const previewRows = 20

export default function TableMarkdown() {
  const [source, setSource] = useState('')
  const [format, setFormat] = useState<Format>('auto')
  const [firstRow, setFirstRow] = useState(true)
  const [overrides, setOverrides] = useState<Record<number, Align>>({})
  const table = useMemo(() => parseTable(source, format), [source, format])
  const view = useMemo(() => {
    if (table.error !== null) return null
    const header = firstRow ? table.rows[0] : table.rows[0].map((_, index) => '列 ' + (index + 1))
    const data = firstRow ? table.rows.slice(1) : table.rows
    const columns = header.map((_, index) => overrides[index] ?? 'default')
    return { header, data, columns, markdown: toMarkdown(header, data, columns) }
  }, [table, firstRow, overrides])

  function handleSource(text: string) {
    setSource(text)
    if (!text) setOverrides({})
  }

  return (
    <div className="stack">
      <div className="row txt-table-controls">
        <label className="check">
          分隔符
          <select value={format} onChange={(e) => setFormat(e.target.value as Format)}>
            {Object.entries(formats).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={firstRow} onChange={(e) => setFirstRow(e.target.checked)} />
          首行作为表头
        </label>
        <span className="grow" />
        {source ? (
          <button onClick={() => handleSource('')}>
            <Eraser size={16} />
            清空
          </button>
        ) : (
          <button
            onClick={() => {
              setFormat('auto')
              handleSource(sample)
            }}
          >
            <FileText size={16} />
            填入示例
          </button>
        )}
      </div>

      <div className="grid2 txt-pair">
        <label>
          表格数据
          <textarea
            className="mono"
            rows={6}
            spellCheck={false}
            value={source}
            onChange={(e) => handleSource(e.target.value)}
            placeholder="从 Excel 复制单元格，或粘贴 CSV、TSV 文本…"
          />
        </label>
        <label>
          Markdown 结果
          <textarea
            className="mono"
            rows={6}
            readOnly
            spellCheck={false}
            value={view?.markdown ?? ''}
            placeholder="转换后的 Markdown 表格会在这里显示"
          />
        </label>
      </div>
      {table.error && (
        <p role="alert" className="error">
          {table.error}
        </p>
      )}
      <div className="row">
        <span className="muted grow txt-caption" role="status">
          {view && !table.error && table.type
            ? [
                formats[table.type],
                view.data.length + ' 行数据 × ' + table.width + ' 列',
                table.padded && '缺失单元格已补空',
              ]
                .filter(Boolean)
                .join(' · ')
            : '支持最多 2,000 行、64 列和 20,000 个单元格。'}
        </span>
        <CopyButton text={view?.markdown ?? ''} />
        <button
          className="primary"
          disabled={!view}
          onClick={() => {
            if (view) download(view.markdown, '表格.md', 'text/markdown;charset=utf-8')
          }}
        >
          <Download size={16} />
          下载 .md
        </button>
      </div>
      {view && (
        <div className="txt-table-result">
          <div className="row">
            <h3>表格预览</h3>
            <span className="muted">在表头设置各列的对齐方式</span>
            {view.columns.some((value) => value !== 'default') && (
              <button className="ghost" onClick={() => setOverrides({})}>
                重置对齐
              </button>
            )}
          </div>
          <div className="txt-table-scroll">
            <table aria-label="表格预览">
              <thead>
                <tr>
                  {view.header.map((title, i) => (
                    <th
                      key={i}
                      scope="col"
                      aria-label={title || '空白表头'}
                      style={{ textAlign: view.columns[i] === 'default' ? 'left' : view.columns[i] }}
                    >
                      <span title={title}>{title}</span>
                      <select
                        aria-label={'第 ' + (i + 1) + ' 列对齐'}
                        value={view.columns[i]}
                        onChange={(e) => setOverrides({ ...overrides, [i]: e.target.value as Align })}
                      >
                        {Object.entries(alignments).map(([key, [label]]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.data.slice(0, previewRows).map((row, index) => (
                  <tr key={index}>
                    {row.map((value, col) => (
                      <td
                        key={col}
                        style={{ textAlign: view.columns[col] === 'default' ? 'left' : view.columns[col] }}
                      >
                        <span title={value}>{value}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {view.data.length > previewRows && (
            <span className="muted">仅预览前 {previewRows} 行数据，复制与下载会包含全部行。</span>
          )}
        </div>
      )}
    </div>
  )
}
