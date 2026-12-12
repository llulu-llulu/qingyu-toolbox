import Papa from 'papaparse'

export const delimiters = {
  tsv: '\t',
  csv: ',',
  semicolon: ';',
}
export type Format = 'auto' | keyof typeof delimiters
export const alignments = {
  default: ['默认', '---'],
  left: ['左对齐', ':---'],
  center: ['居中', ':---:'],
  right: ['右对齐', '---:'],
} as const
export type Align = keyof typeof alignments

// Excel uses tabs even when the cell values contain many unquoted commas.
function detect(source: string) {
  let quoted = false
  let commas = 0
  let semicolons = 0
  for (const char of source) {
    if (char === '"') quoted = !quoted
    if (quoted) continue
    if (char === '\t') return 'tsv'
    if (char === ',') commas++
    if (char === ';') semicolons++
  }
  return semicolons > commas ? 'semicolon' : 'csv'
}

export function parseTable(source: string, format: Format) {
  if (!source) return { error: '' } as const
  if (source.length > 200_000) return { error: '输入超过 20 万字符，请分段粘贴。' } as const

  const type = format === 'auto' ? detect(source) : format
  const result = Papa.parse<string[]>(source, {
    delimiter: delimiters[type],
    skipEmptyLines: true,
    preview: 2001,
  })
  if (result.errors.length) {
    return { error: '无法解析表格，请检查分隔符与双引号是否匹配。' } as const
  }
  if (result.data.length > 2000 || result.meta.truncated) {
    return { error: '最多支持 2,000 行，请分段处理。' } as const
  }

  const rows = result.data
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0)
  if (width > 64 || rows.length * width > 20_000) {
    return { error: '最多支持 64 列和 20,000 个单元格，请缩小表格范围。' } as const
  }
  if (!rows.some((row) => row.some((value) => value.trim()))) {
    return { error: '表格内容为空，请输入有效数据。' } as const
  }
  const padded = rows.some((row) => row.length < width)
  for (const row of rows) {
    while (row.length < width) row.push('')
  }
  return { rows, type, width, padded, error: null } as const
}

function escapeCell(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/[\\|`*_~\[\]]/g, '\\$&')
    .replace(/\r\n?|\n/g, '<br>')
}

export function toMarkdown(header: string[], data: string[][], columns: Align[]) {
  const row = (cells: string[]) => '| ' + cells.join(' | ') + ' |'
  return [
    row(header.map(escapeCell)),
    row(columns.map((align) => alignments[align][1])),
    ...data.map((cells) => row(cells.map(escapeCell))),
  ].join('\n')
}
