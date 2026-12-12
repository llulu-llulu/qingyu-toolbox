import Papa from 'papaparse'

export class JsonIssue extends Error {
  readonly offset: number
  constructor(text: string, offset: number, message: string) {
    const lines = text.slice(0, offset).split(/\r\n?|\n/)
    super(`第 ${lines.length} 行，第 ${lines[lines.length - 1].length + 1} 列 · ${message}`)
    this.offset = offset
  }
}

// Keep the original lexemes. Re-serializing parsed objects would round long IDs,
// drop duplicate keys and reorder numeric keys even when just changing whitespace.
export function formatJson(text: string, indent: string) {
  let at = 0
  let formatted = ''
  const token =
    /"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"|true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y
  const gap = /[ \t\r\n]*/y
  function fail(message: string): never {
    throw new JsonIssue(text, at, message)
  }
  function space() {
    gap.lastIndex = at
    gap.test(text)
    at = gap.lastIndex
  }
  function line(depth: number) {
    if (indent) formatted += '\n' + indent.repeat(depth)
    if (formatted.length > 10_000_000) fail('格式化结果过长，请减小缩进或拆分数据')
  }
  function scalar() {
    token.lastIndex = at
    const value = token.exec(text)
    if (!value) fail(text[at] === '"' ? '请检查字符串的引号和转义字符' : '此处应为有效的 JSON 值')
    at = token.lastIndex
    formatted += value[0]
    space()
  }
  function value(depth: number) {
    if (depth > 512) fail('嵌套超过 512 层，请拆分数据')
    const kind = text[at]
    if (kind !== '[' && kind !== '{') return scalar()
    const close = kind === '[' ? ']' : '}'
    formatted += text[at++]
    space()
    if (text[at] !== close) {
      while (true) {
        line(depth + 1)
        if (kind === '{') {
          if (text[at] !== '"') fail('属性名需要使用双引号')
          scalar()
          if (text[at] !== ':') fail('属性名后缺少冒号')
          formatted += indent ? ': ' : ':'
          at++
          space()
        }
        value(depth + 1)
        if (text[at] === close) break
        if (text[at] !== ',') fail(`此处需要逗号或 ${close}`)
        at++
        space()
        if (text[at] === close) fail('最后一项后不能有逗号')
        formatted += ','
      }
      line(depth)
    }
    formatted += text[at++]
    space()
  }
  space()
  value(0)
  if (at < text.length) fail('请删除 JSON 值后的多余字符')
  return formatted
}

export function base64(input: string, reverse: boolean, urlSafe: boolean) {
  if (!reverse) {
    const bytes = new TextEncoder().encode(input)
    let encoded = ''
    // Modern typed-array codecs avoid temporary binary strings.
    if ('toBase64' in bytes && typeof bytes.toBase64 === 'function') {
      encoded = bytes.toBase64()
    } else {
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
      }
      encoded = btoa(binary)
    }
    return urlSafe ? encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : encoded
  }
  const clean = input.replace(/\s+/g, '')
  const encoded = urlSafe ? clean.replace(/-/g, '+').replace(/_/g, '/') : clean
  let binary: string
  try {
    if (!encoded) throw new Error()
    binary = atob(encoded)
  } catch {
    throw new Error('Base64 内容无效，请检查字母表和末尾的填充符号')
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    )
  } catch {
    throw new Error('解码后不是有效的 UTF-8 文本，请检查输入是否为二进制文件')
  }
}

export function url(input: string, reverse: boolean, kind: string) {
  try {
    if (kind === 'whole') return reverse ? decodeURI(input) : encodeURI(input)
    if (kind === 'form') {
      if (reverse) return decodeURIComponent(input.replace(/\+/g, ' '))
      return new URLSearchParams({ x: input }).toString().slice(2)
    }
    return reverse ? decodeURIComponent(input) : encodeURIComponent(input)
  } catch {
    throw new Error(
      reverse
        ? '无效的 URL 编码，请检查 % 后的十六进制字符及 UTF-8 字节序列'
        : '输入中含有不完整的 Unicode 字符',
    )
  }
}

export function csvJson(input: string, reverse: boolean, delimiter: string, safe: boolean) {
  if (!reverse) {
    const { data, errors } = Papa.parse<string[]>(input, { delimiter, skipEmptyLines: true })
    if (errors.length) throw new Error(`第 ${(errors[0].row ?? 0) + 1} 条记录存在引号错误`)
    const [header, ...records] = data
    if (!header || header.some((key) => !key.trim())) throw new Error('首行应包含非空的列名')
    if (new Set(header).size !== header.length) throw new Error('首行包含重复的列名，请修改后再试')
    const rowSize = JSON.stringify(header).length + 8 * header.length
    if (rowSize * records.length > 10_000_000) throw new Error('转换结果过长，请缩短列名或拆分数据')
    const rows = records.map((row, index) => {
      if (row.length !== header.length) {
        throw new Error(
          `第 ${index + 2} 条记录有 ${row.length} 列，表头有 ${header.length} 列，请检查分隔符`,
        )
      }
      return Object.fromEntries(header.map((key, i) => [key, row[i]]))
    })
    return JSON.stringify(rows, null, 2)
  }
  const rows: unknown = JSON.parse(formatJson(input, ''), (_, value) => {
    if (
      typeof value === 'number' &&
      (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value)))
    ) {
      throw new Error('长数字可能丢失精度，请用双引号包裹后再转换')
    }
    return value
  })
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    !rows.every((row) => row && typeof row === 'object' && !Array.isArray(row))
  ) {
    throw new Error('请输入至少包含一个对象的 JSON 数组')
  }
  const fields = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  if (!fields.length || fields.some((column) => !column.trim())) throw new Error('对象需要包含非空的属性名')
  if (rows.length * fields.length > 1_000_000) throw new Error('展开后超过 100 万个单元格，请拆分数据')
  const data = rows.map((row) =>
    fields.map((key) => {
      const value = Object.hasOwn(row, key) ? row[key] : ''
      return value && typeof value === 'object' ? JSON.stringify(value) : value
    }),
  )
  return Papa.unparse([fields, ...data], { delimiter, escapeFormulae: safe })
}
