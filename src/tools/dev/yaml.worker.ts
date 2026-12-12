import { isAlias, isMap, isScalar, isSeq, parseDocument, stringify, type ParsedNode } from 'yaml'
import { formatJson, JsonIssue } from './codecs'
import type { Result } from './conversion'

const issues: Record<string, string> = {
  BAD_DQ_ESCAPE: '请检查双引号内的转义字符',
  BAD_INDENT: '缩进不一致，请对齐同级内容',
  TAB_AS_INDENT: '请使用空格缩进，不能使用制表符',
  MULTIPLE_DOCS: '一次只能转换一份 YAML 文档',
  TAG_RESOLVE_FAILED: '不支持自定义标签，请移除标签后再试',
  RESOURCE_EXHAUSTION: '文档结构过于复杂，请拆分内容',
}

// Compare decimal significands and scales without expanding large exponents.
function decimal(text: string) {
  const [base, exponent] = text.toLowerCase().split('e')
  const [integer, fraction = ''] = base.replace(/^[-+]/, '').split('.')
  const digits = (integer + fraction).replace(/^0+/, '')
  if (!digits) return '0'
  let end = digits.length
  while (digits[end - 1] === '0') end--
  return digits.slice(0, end) + 'e' + (Number(exponent || 0) + digits.length - end - fraction.length)
}

function convert(input: string, reverse: boolean) {
  if (reverse) formatJson(input, '') // Require strict JSON even though the YAML reader accepts more.
  const doc = parseDocument(input, {
    schema: 'core',
    version: '1.2',
    resolveKnownTags: false,
    merge: false,
    uniqueKeys: false, // Check in a single pass below, including decoded escape sequences.
    prettyErrors: false,
    intAsBigInt: true,
  })
  const issue = doc.errors[0] ?? doc.warnings[0]
  if (issue) {
    throw new JsonIssue(input, issue.pos[0], issues[issue.code] ?? '请检查缩进、冒号、引号与括号是否正确')
  }
  if (!doc.contents) throw new JsonIssue(input, 0, '请提供需要转换的内容')
  if (doc.directives.yaml.version !== '1.2') throw new JsonIssue(input, 0, '只支持 YAML 1.2 文档')

  const anchors = new Map<string, ParsedNode>()
  const active = new Set<ParsedNode>()
  let aliases = 0
  let count = 0
  let strings = 0
  // Walk the AST ourselves. Revisit each expanded alias under the same limits
  // before allocating an output tree, including aliases nested inside aliases.
  function read(node: ParsedNode | null, depth: number): unknown {
    if (!node) return null
    const fail = (message: string): never => {
      throw new JsonIssue(input, node.range[0], message)
    }
    if (depth > 64 || ++count > 30_000) fail('文档过于复杂，请减少层级或拆分内容')
    if (node.tag) fail('不支持显式标签，请移除标签后再试')
    if (isAlias(node)) {
      if (++aliases > 32) fail('展开的别名超过 32 个，请简化引用')
      const target = anchors.get(node.source)
      if (!target) return fail('别名没有对应的锚点，请先定义锚点')
      if (active.has(target)) fail('不支持循环引用，请检查别名')
      return read(target, depth + 1)
    }
    if (node.anchor) {
      const previous = anchors.get(node.anchor)
      if (previous && previous !== node) fail('存在同名锚点，请使用不同名称')
      anchors.set(node.anchor, node)
    }
    if (isScalar(node)) {
      const value = node.value
      if (typeof value === 'string') {
        strings += value.length
        if (strings > 500_000) fail('展开的文本过长，请简化引用')
      }
      if (typeof value === 'number' || typeof value === 'bigint') {
        const n = Number(value)
        if (!Number.isFinite(n)) fail('不支持无穷大或非数字值，请将其写成字符串')
        if (
          (Number.isInteger(n) && !Number.isSafeInteger(n)) ||
          (typeof value === 'number' && decimal(node.source) !== decimal(String(n)))
        ) {
          fail('数字可能丢失精度，请用双引号包裹后转换')
        }
        return n
      }
      return value
    }
    active.add(node)
    try {
      if (isSeq(node)) return node.items.map((entry) => read(entry, depth + 1))
      if (isMap(node)) {
        const obj: Record<string, unknown> = Object.create(null)
        for (const { key, value } of node.items) {
          const name = read(key, depth + 1)
          if (typeof name !== 'string')
            throw new JsonIssue(input, key.range[0], '键名必须是字符串，请用引号包裹')
          if (Object.hasOwn(obj, name))
            throw new JsonIssue(input, key.range[0], '存在重复键名，请修改后再试')
          if (name === '<<' && isScalar(key) && key.type === 'PLAIN')
            throw new JsonIssue(input, key.range[0], '不支持合并键，请将引用内容直接写入对象')
          obj[name] = read(value, depth + 1)
        }
        return obj
      }
    } finally {
      active.delete(node)
    }
  }

  const data = read(doc.contents, 0)
  const output = reverse
    ? stringify(data, { lineWidth: 0, indent: 2, blockQuote: false, doubleQuotedAsJSON: true })
    : JSON.stringify(data, null, 2)
  if (output.length > 1_500_000) throw new JsonIssue(input, 0, '转换结果过长，请拆分内容')
  return output
}

self.onmessage = (event: MessageEvent<{ input: string; reverse: boolean }>) => {
  const { input, reverse } = event.data
  let result: Result
  try {
    result = { text: convert(input, reverse) }
  } catch (error) {
    result =
      error instanceof JsonIssue
        ? { text: '', error: error.message, offset: error.offset }
        : { text: '', error: '转换失败，请检查语法、嵌套深度和文档大小。' }
  }
  self.postMessage(result)
}
