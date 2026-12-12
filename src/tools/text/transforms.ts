const integer = new Intl.NumberFormat('zh-CN')
export const format = (n: number) => integer.format(n)
export const splitLines = (s: string) => (s ? s.split(/\r\n?|\n/) : [])

const graphemes =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('zh-CN', { granularity: 'grapheme' })
    : undefined

export function statistics(value: string) {
  let chars = 0
  let visible = 0
  const segments = graphemes?.segment(value) ?? value
  for (const segment of segments) {
    chars++
    if (/\S/.test(typeof segment === 'string' ? segment : segment.segment)) visible++
  }
  const han = value.match(/\p{Script=Han}/gu)?.length ?? 0
  const english = value.match(/[a-z]+(?:['’-][a-z]+)*/gi)?.length ?? 0
  const numericRuns = value.match(/\p{Nd}+/gu)?.length ?? 0
  const counts = [
    ['总字符', chars],
    ['不含空白', visible],
    ['汉字', han],
    ['英文单词', english],
    ['数字字符', value.match(/\p{Nd}/gu)?.length ?? 0],
    ['标点符号', value.match(/\p{P}/gu)?.length ?? 0],
    ['行数', splitLines(value).length],
    ['UTF-8 字节', new TextEncoder().encode(value).length],
  ] as const
  return { words: han + english + numericRuns, counts }
}

export const cases = {
  upper: '全部大写',
  lower: '全部小写',
  title: '单词首字母大写',
  sentence: '句首大写',
  camel: 'camelCase',
  pascal: 'PascalCase',
  snake: 'snake_case',
  kebab: 'kebab-case',
  constant: 'CONSTANT_CASE',
}
export type CaseName = keyof typeof cases

function capitalize(s: string) {
  return s.toLowerCase().replace(/^\p{L}/u, (c) => c.toUpperCase())
}

export function convertCase(value: string, mode: CaseName) {
  switch (mode) {
    case 'upper':
      return value.toUpperCase()
    case 'lower':
      return value.toLowerCase()
    case 'title':
      return value.replace(/\p{L}+(?:['’]\p{L}+)*/gu, capitalize)
    case 'sentence':
      return value
        .toLowerCase()
        .replace(
          /(^|[.?!。？！\n])([\s“‘"'(]*)(\p{L})/gu,
          (_, stop, space, first) => stop + space + first.toUpperCase(),
        )
  }

  return splitLines(value)
    .map((line) => {
      const words =
        line
          .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
          .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
          .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
      switch (mode) {
        case 'camel':
          return words.map((w, i) => (i === 0 ? w.toLowerCase() : capitalize(w))).join('')
        case 'pascal':
          return words.map(capitalize).join('')
        case 'snake':
          return words.join('_').toLowerCase()
        case 'kebab':
          return words.join('-').toLowerCase()
        case 'constant':
          return words.join('_').toUpperCase()
      }
    })
    .join('\n')
}

export const defaultLineOptions = {
  trim: true,
  stripSpaces: false,
  removeEmpty: true,
  unique: true,
  ignoreCase: false,
  sort: 'keep',
}
const collator = new Intl.Collator('zh-CN', { numeric: true })
export function tidyLines(source: string, options: typeof defaultLineOptions) {
  const original = splitLines(source)
  const seen = new Set<string>()
  const result: string[] = []
  for (let line of original) {
    if (options.stripSpaces) line = line.replace(/\s/g, '')
    else if (options.trim) line = line.trim()
    if (options.removeEmpty && !line.trim()) continue
    if (options.unique) {
      const key = options.ignoreCase ? line.toLowerCase() : line
      if (seen.has(key)) continue
      seen.add(key)
    }
    result.push(line)
  }
  if (options.sort === 'asc') result.sort(collator.compare)
  if (options.sort === 'desc') result.sort((a, b) => collator.compare(b, a))
  if (options.sort === 'reverse') result.reverse()
  return { text: result.join('\n'), before: original.length, after: result.length }
}

export interface Rule {
  find: string
  replacement: string
}

export function replaceMany(source: string, rules: Rule[], ignoreCase: boolean) {
  const active = rules.filter((rule) => rule.find.length > 0)
  if (!source || !active.length) return { text: source, count: 0 }

  // Use only literal text. A capture per rule preserves priority, even for
  // Unicode case folding. The replacement callback treats $1 and $& literally.
  const alternatives = active.map((rule) => '(' + rule.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')')
  const pattern = new RegExp(alternatives.join('|'), ignoreCase ? 'giu' : 'gu')
  let count = 0
  let size = source.length
  const text = source.replace(pattern, (match, ...captures) => {
    const replacement = active[captures.findIndex((c) => c !== undefined)].replacement
    size += replacement.length - match.length
    if (size > 4_000_000) throw new Error('替换结果过长，请缩短替换内容或分段处理。')
    count++
    return replacement
  })
  return { text, count }
}
