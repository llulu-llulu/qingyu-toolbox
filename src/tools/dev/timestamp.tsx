import { useEffect, useState } from 'react'
import { Clock3 } from 'lucide-react'
import { CopyButton } from '../../ui'

type Unit = 'auto' | 's' | 'ms'

function formatDate(ms: number, utc: boolean) {
  const d = new Date(ms)
  if (utc) return d.toISOString().slice(0, -1)
  // Some historical local offsets included seconds, lost by getTimezoneOffset.
  const wallClock = new Date(0)
  wallClock.setUTCFullYear(d.getFullYear(), d.getMonth(), d.getDate())
  wallClock.setUTCHours(d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds())
  return wallClock.toISOString().slice(0, -1)
}

function parseStamp(input: string, unit: Unit) {
  const raw = input.trim()
  if (!/^[+-]?\d+(?:\.\d{1,3})?$/.test(raw)) return NaN
  const inMilliseconds =
    unit === 'ms' || (unit === 'auto' && !raw.includes('.') && raw.replace(/^[+-]/, '').length >= 12)
  const number = Number(raw)
  return inMilliseconds ? (Number.isInteger(number) ? number : NaN) : Math.round(number * 1000)
}

function supported(ms: number) {
  return (
    Number.isFinite(ms) &&
    [new Date(ms).getFullYear(), new Date(ms).getUTCFullYear()].every((year) => year > 0 && year <= 9999)
  )
}

function LiveTime({ fill }: { fill: (value: number) => void }) {
  const [time, setTime] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setTime(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const seconds = Math.floor(time / 1000)
  return (
    <div className="panel row">
      <div className="grow dev-live">
        <span className="muted">
          <Clock3 size={15} />
          当前时间戳（秒）
        </span>
        <strong className="mono">{seconds}</strong>
      </div>
      <CopyButton text={String(seconds)} />
      <button className="primary" onClick={() => fill(Date.now())}>
        填入当前时间
      </button>
    </div>
  )
}

export function Timestamp() {
  const [reverse, setReverse] = useState(false)
  const [utc, setUtc] = useState(false)
  const [unit, setUnit] = useState<Unit>('auto')
  const [input, setInput] = useState(() => String(Math.floor(Date.now() / 1000)))
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const ms = reverse ? Date.parse(input + (utc ? 'Z' : '')) : parseStamp(input, unit)
  const valid = supported(ms) && !(reverse && !utc && !formatDate(ms, false).startsWith(input))
  const stamp = (value: number, u: Unit) =>
    String(u === 'ms' || (u === 'auto' && Math.abs(value) >= 1e14) ? value : value / 1000)

  function switchMode(next: boolean) {
    if (reverse === next) return
    setInput(valid ? (next ? formatDate(ms, utc) : stamp(ms, unit)) : '')
    setReverse(next)
  }

  function fill(now: number) {
    setInput(reverse ? formatDate(now, utc) : stamp(now, unit))
  }

  const rows = valid
    ? [
        ['本地时间 · ' + zone, formatDate(ms, false).replace('T', ' ')],
        ['UTC · ISO 8601', new Date(ms).toISOString()],
        ['Unix 秒', stamp(ms, 's')],
        ['Unix 毫秒', stamp(ms, 'ms')],
      ]
    : []

  return (
    <div className="stack dev-workbench">
      <LiveTime fill={fill} />
      <div className="dev-tabs" role="group" aria-label="转换方向">
        <button aria-pressed={!reverse} onClick={() => switchMode(false)}>
          时间戳转日期
        </button>
        <button aria-pressed={reverse} onClick={() => switchMode(true)}>
          日期转时间戳
        </button>
      </div>
      <div className="row dev-date">
        {reverse ? (
          <>
            <input
              type="datetime-local"
              aria-label="日期时间"
              className="grow"
              step="0.001"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <select
              aria-label="时区"
              className="dev-select"
              value={utc ? 'utc' : 'local'}
              onChange={(e) => setUtc(e.target.value === 'utc')}
            >
              <option value="local">本地时间</option>
              <option value="utc">UTC</option>
            </select>
          </>
        ) : (
          <>
            <input
              aria-label="Unix 时间戳"
              className="grow mono"
              value={input}
              placeholder="输入秒或毫秒时间戳"
              onChange={(e) => setInput(e.target.value)}
            />
            <select
              className="dev-select"
              aria-label="时间戳单位"
              value={unit}
              onChange={(e) => setUnit(e.target.value as Unit)}
            >
              <option value="auto">自动识别</option>
              <option value="s">秒</option>
              <option value="ms">毫秒</option>
            </select>
          </>
        )}
      </div>
      {valid ? (
        <div className="dev-date-output">
          {rows.map(([title, text]) => (
            <div key={title} className="row">
              <div className="grow">
                <div className="muted">{title}</div>
                <code>{text}</code>
              </div>
              <CopyButton text={text} />
            </div>
          ))}
        </div>
      ) : (
        input && (
          <p role="alert" className="error">
            请输入有效的{reverse ? '日期时间' : '时间戳'}，支持公元 1 至 9999 年。
          </p>
        )
      )}
      <p className="muted">
        {reverse
          ? '请选择输入日期所用的时区。夏令时结束后重复出现的本地时间按较早的一次计算。'
          : '自动识别时，12 位及以上整数按毫秒处理，其余按秒处理。秒值最多保留 3 位小数。'}
      </p>
    </div>
  )
}
