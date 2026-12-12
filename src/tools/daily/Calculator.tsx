import { useRef, useState } from 'react'
import { Delete } from 'lucide-react'
import { CopyButton } from '../../ui'
import { evaluate, formatNumber } from './arithmetic'

const keys = [
  'sin',
  'cos',
  'tan',
  'ln',
  'log',
  'π',
  '(',
  ')',
  'xʸ',
  '√',
  'e',
  'AC',
  '⌫',
  '%',
  '÷',
  'x²',
  '7',
  '8',
  '9',
  '×',
  'x!',
  '4',
  '5',
  '6',
  '−',
  'Ans',
  '1',
  '2',
  '3',
  '+',
  '|x|',
  '0',
  '.',
  '=',
]
const insert: Record<string, string> = {
  sin: 'sin(',
  cos: 'cos(',
  tan: 'tan(',
  ln: 'ln(',
  log: 'log(',
  '√': '√(',
  xʸ: '^',
  'x²': '^2',
  'x!': '!',
  '|x|': 'abs(',
}
function keyClass(label: string) {
  if (label === '=') return 'primary'
  if (['+', '−', '×', '÷'].includes(label)) return 'daily-op'
  if (['AC', '⌫'].includes(label)) return 'daily-clear'
  return /^[0-9.]$/.test(label) ? 'daily-numeric' : 'daily-math'
}

export function Calculator() {
  const [formula, setFormula] = useState('')
  const [degrees, setDegrees] = useState(true)
  const [answer, setAnswer] = useState(0)
  const [history, setHistory] = useState<{ formula: string; result: string; degrees: boolean }[]>([])
  const [solved, setSolved] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  let value = 0,
    result = '',
    error = ''
  if (formula.trim()) {
    try {
      value = evaluate(formula, degrees, answer)
      result = formatNumber(value)
    } catch (e) {
      error = (e as Error).message
    }
  }
  function solve() {
    setSubmitted(true)
    if (!result || solved) return
    setAnswer(value)
    setHistory((prev) => [{ formula, result, degrees }, ...prev].slice(0, 5))
    setFormula(result)
    setSolved(true)
  }
  function change(text: string) {
    setSolved(false)
    setSubmitted(false)
    setFormula(text)
  }
  function press(label: string) {
    const el = input.current
    if (!el) return
    const start = el.selectionStart ?? formula.length
    const end = el.selectionEnd ?? formula.length
    // Touch users can work entirely with the keypad, without opening a soft keyboard.
    if (matchMedia('(pointer: fine)').matches) el.focus({ preventScroll: true })
    if (label === '=') {
      solve()
      return
    }
    const back = label === '⌫'
    const addition = back ? '' : insert[label] || label
    const replace = label === 'AC' || (solved && !back && !'×÷−+^!%'.includes(addition[0]))
    const at = back && start === end ? Math.max(0, start - 1) : start
    const next =
      label === 'AC' ? '' : replace ? addition : formula.slice(0, at) + addition + formula.slice(end)
    if (next.length > 256) return
    change(next)
    const cursor = replace ? next.length : at + addition.length
    requestAnimationFrame(() => el.setSelectionRange(cursor, cursor))
  }

  return (
    <div className="stack daily-calculator">
      <div className="row daily-choices">
        <button aria-pressed={degrees} onClick={() => setDegrees(true)}>
          角度 DEG
        </button>
        <button aria-pressed={!degrees} onClick={() => setDegrees(false)}>
          弧度 RAD
        </button>
        <span className="grow" />
        <CopyButton text={result} />
      </div>
      <div className="panel daily-screen">
        <input
          ref={input}
          autoFocus
          type="text"
          maxLength={256}
          aria-label="计算表达式"
          value={formula}
          spellCheck={false}
          autoComplete="off"
          placeholder="0"
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' || e.key === '=') {
              e.preventDefault()
              solve()
            } else if (solved && !e.ctrlKey && !e.metaKey && /^[0-9.(a-z]$/i.test(e.key)) {
              e.preventDefault()
              change(e.key)
            }
          }}
        />
        {error ? (
          <div className={submitted ? 'error' : 'muted'} role="status">
            {error}
          </div>
        ) : (
          <output>{solved ? history[0]?.formula + ' =' : '= ' + (result || '0')}</output>
        )}
      </div>
      <div className="daily-keypad">
        {keys.map((label) => (
          <button
            key={label}
            className={keyClass(label)}
            aria-label={label === '⌫' ? '退格' : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => press(label)}
          >
            {label === '⌫' ? <Delete size={17} /> : label}
          </button>
        ))}
      </div>
      <p className="muted">
        支持键盘输入，按 Enter 计算。log 以 10 为底，% 表示除以 100，Ans 调用上次结果。
      </p>
      {history.length > 0 && (
        <details className="daily-history">
          <summary>本次计算记录（最近 {history.length} 条）</summary>
          {history.map((item, i) => (
            <button
              key={i}
              className="ghost"
              onClick={() => {
                setDegrees(item.degrees)
                change(item.result)
              }}
            >
              {item.formula} = {item.result}
            </button>
          ))}
        </details>
      )}
    </div>
  )
}
