// Small expression grammar, without JavaScript evaluation or arbitrary property access.
// sum → product → signed power → postfix operators → value or function call
const token = /(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e[+-]?[0-9]+)?|[a-z]+|[π()+*/^!%-]|\s+/iy

function tokenize(raw: string) {
  const input = raw
    .toLowerCase()
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-')
    .replaceAll('√', 'sqrt')
  if (input.length > 256) throw new Error('表达式不能超过 256 个字符')
  const tokens: string[] = []
  let i = 0
  while (i < input.length) {
    token.lastIndex = i
    const match = token.exec(input)
    if (!match) throw new Error('第 ' + (i + 1) + ' 个字符无法识别')
    if (match[0].trim()) tokens.push(match[0])
    i = token.lastIndex
  }
  return tokens
}
function finite(n: number) {
  if (!Number.isFinite(n)) throw new Error('结果不在实数范围内或数值过大')
  return n
}
function factorial(n: number) {
  if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('阶乘仅支持 0 至 170 的整数')
  let result = 1
  for (let i = 2; i <= n; i++) result *= i
  return result
}
function trig(fn: string, n: number, degrees: boolean) {
  const angle = degrees ? ((n % 360) * Math.PI) / 180 : n
  const sin = Math.sin(angle),
    cos = Math.cos(angle)
  const close = (value: number) => Math.abs(value) < 1e-15 && Math.abs(angle) > 1
  if (fn === 'cos') return close(cos) ? 0 : cos
  if (fn === 'tan' && close(cos)) throw new Error('此角度的正切值无定义')
  if (close(sin)) return 0
  return fn === 'sin' ? sin : Math.tan(angle)
}
function call(fn: string, n: number, degrees: boolean) {
  switch (fn) {
    case 'abs':
      return Math.abs(n)
    case 'sqrt':
      if (n < 0) throw new Error('负数没有实数平方根')
      return Math.sqrt(n)
    case 'ln':
    case 'log':
      if (n <= 0) throw new Error('对数的真数必须大于 0')
      return fn === 'ln' ? Math.log(n) : Math.log10(n)
    case 'sin':
    case 'cos':
    case 'tan':
      return trig(fn, n, degrees)
    default:
      throw new Error('未知函数 ' + fn)
  }
}

export function evaluate(raw: string, degrees: boolean, answer: number) {
  const tokens = tokenize(raw)
  let pos = 0

  function eat(symbol: string) {
    if (tokens[pos] !== symbol) return false
    pos++
    return true
  }
  function group(): number {
    const value = sum()
    if (!eat(')')) throw new Error('缺少右括号')
    return value
  }
  function atom(): number {
    if (eat('(')) return group()
    if (eat('π') || eat('pi')) return Math.PI
    if (eat('e')) return Math.E
    if (eat('ans')) return answer
    const part = tokens[pos++]
    if (!part || part === ')') throw new Error('请补全表达式')
    if (/^[a-z]/.test(part)) {
      if (!eat('(')) throw new Error('函数参数需用括号包裹')
      return call(part, group(), degrees)
    }
    const value = Number(part)
    if (Number.isNaN(value)) throw new Error('请检查运算符位置')
    return finite(value)
  }
  function signed(): number {
    if (eat('-')) return -signed()
    if (eat('+')) return signed()
    let value = atom()
    while (true) {
      if (eat('!')) value = factorial(value)
      else if (eat('%')) value /= 100
      else break
    }
    return eat('^') ? finite(value ** signed()) : value
  }
  function product(): number {
    let value = signed()
    while (true) {
      if (eat('/')) {
        const denominator = signed()
        if (denominator === 0) throw new Error('除数不能为 0')
        value = finite(value / denominator)
      } else if (eat('*') || /^[a-zπ(]/.test(tokens[pos] ?? '')) {
        value = finite(value * signed())
      } else break
    }
    return value
  }
  function sum(): number {
    let value = product()
    while (true) {
      if (eat('+')) value = finite(value + product())
      else if (eat('-')) value = finite(value - product())
      else break
    }
    return value
  }
  const value = sum()
  if (pos < tokens.length) throw new Error(tokens[pos] === ')' ? '多余的右括号' : '请检查数字与运算符')
  return value
}

export function formatNumber(n: number) {
  const rounded = Number(n.toPrecision(15))
  return (Number.isFinite(rounded) ? rounded : n).toString()
}
