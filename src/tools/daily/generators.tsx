import { useState } from 'react'
import { Download, Eye, EyeOff, RefreshCw, ShieldCheck } from 'lucide-react'
import { CopyButton, download } from '../../ui'

const alphabets = [
  ['大写字母', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  ['小写字母', 'abcdefghijklmnopqrstuvwxyz'],
  ['数字', '0123456789'],
  ['特殊符号', '!@#$%^&*()-_=+[]{};:,.?/~'],
]

function selectedSets(active: boolean[], unambiguous: boolean) {
  return alphabets.flatMap(([, chars], i) =>
    active[i] ? [unambiguous ? chars.replace(/[01OIl|]/g, '') : chars] : [],
  )
}

// Rejection at both levels keeps every valid password equally likely.
function generate(length: number, sets: string[]) {
  const pool = sets.join('')
  const limit = 256 - (256 % pool.length)
  const bytes = new Uint8Array(length * 2)
  for (;;) {
    let password = ''
    while (password.length < length) {
      crypto.getRandomValues(bytes)
      for (const byte of bytes) {
        if (byte >= limit) continue
        password += pool[byte % pool.length]
        if (password.length === length) break
      }
    }
    if (sets.every((chars) => [...chars].some((c) => password.includes(c)))) return password
  }
}

// Inclusion/exclusion counts only strings containing every required character type.
function strength(length: number, sets: string[]) {
  let count = 0
  for (let mask = 1; mask < 2 ** sets.length; mask++) {
    const kept = sets.filter((_, i) => mask & (1 << i))
    const sign = (sets.length - kept.length) % 2 === 0 ? 1 : -1
    count += sign * kept.join('').length ** length
  }
  return Math.floor(Math.log2(count))
}

export function Password() {
  const [active, setActive] = useState([true, true, true, true])
  const [length, setLength] = useState(20)
  const [unambiguous, setUnambiguous] = useState(true)
  const [hidden, setHidden] = useState(false)
  const sets = selectedSets(active, unambiguous)
  const [password, setPassword] = useState(() => generate(length, sets))
  const bits = strength(length, sets)
  const rank = bits < 50 ? 0 : bits < 75 ? 1 : bits < 100 ? 2 : 3
  function change(nextLength: number, nextActive: boolean[], nextUnambiguous: boolean) {
    setLength(nextLength)
    setActive(nextActive)
    setUnambiguous(nextUnambiguous)
    setPassword(generate(nextLength, selectedSets(nextActive, nextUnambiguous)))
  }

  return (
    <div className="stack">
      <div className="panel stack">
        <output className="daily-password mono" aria-label="生成的密码">
          {hidden ? '•'.repeat(length) : password}
        </output>
        <div className="row">
          <div className="row grow daily-strength">
            <div className={'daily-meter level-' + rank} aria-hidden>
              {[0, 1, 2, 3].map((i) => (
                <i key={i} className={i <= rank ? 'active' : ''} />
              ))}
            </div>
            <span className="muted">
              {['较弱', '一般', '强', '很强'][rank]} · {bits} 位熵
            </span>
          </div>
          <button
            className="ghost"
            aria-label={hidden ? '显示密码' : '隐藏密码'}
            onClick={() => setHidden(!hidden)}
          >
            {hidden ? <Eye size={17} /> : <EyeOff size={17} />}
          </button>
          <CopyButton text={password} />
        </div>
      </div>
      <label>
        <span className="row">
          密码长度 <b className="daily-accent">{length} 位</b>
        </span>
        <input
          type="range"
          aria-label="密码长度"
          value={length}
          min={8}
          max={128}
          onChange={(e) => change(Number(e.target.value), active, unambiguous)}
        />
      </label>
      <div className="daily-charsets">
        {alphabets.map(([name, chars], i) => (
          <label key={name} className="check panel">
            <input
              type="checkbox"
              checked={active[i]}
              disabled={active[i] && sets.length === 1}
              onChange={() =>
                change(
                  length,
                  active.map((on, j) => (j === i ? !on : on)),
                  unambiguous,
                )
              }
            />
            {name} <small className="muted mono">{chars.slice(0, 3)}</small>
          </label>
        ))}
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={unambiguous}
          onChange={() => change(length, active, !unambiguous)}
        />
        排除易混淆字符 <span className="muted mono">0 O 1 I l</span>
      </label>
      <div className="row">
        <span className="grow row muted daily-comfort">
          <ShieldCheck size={17} />
          本地随机生成，不保存密码
        </span>
        <button className="primary" onClick={() => setPassword(generate(length, sets))}>
          <RefreshCw size={16} />
          重新生成
        </button>
      </div>
    </div>
  )
}

function uuidV4() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return [...bytes]
    .map((byte, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + byte.toString(16).padStart(2, '0'))
    .join('')
}

export function UUID() {
  const [count, setCount] = useState('5')
  const [uppercase, setUppercase] = useState(false)
  const [hyphens, setHyphens] = useState(true)
  const [ids, setIds] = useState(() => Array.from({ length: 5 }, uuidV4))
  const content = ids
    .map((id) => {
      const text = hyphens ? id : id.replaceAll('-', '')
      return uppercase ? text.toUpperCase() : text
    })
    .join('\n')
  const size = Number(count)
  const valid = Number.isInteger(size) && size > 0 && size <= 1000
  return (
    <div className="stack">
      <form
        className="row daily-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) setIds(Array.from({ length: size }, uuidV4))
        }}
      >
        <label className="grow daily-comfort">
          生成数量
          <input
            type="number"
            min={1}
            max={1000}
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        </label>
        <button className="primary" disabled={!valid}>
          <RefreshCw size={16} />
          生成 UUID
        </button>
      </form>
      {!valid && (
        <p className="error" role="alert">
          请输入 1 至 1000 之间的整数
        </p>
      )}
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={uppercase} onChange={() => setUppercase(!uppercase)} />
          大写字母
        </label>
        <label className="check">
          <input type="checkbox" checked={hyphens} onChange={() => setHyphens(!hyphens)} />
          保留连字符
        </label>
      </div>
      <textarea
        className="mono"
        aria-label="UUID 列表"
        readOnly
        rows={Math.min(12, Math.max(6, ids.length))}
        value={content}
      />
      <div className="row">
        <span className="muted grow daily-comfort">UUID v4 · 已生成 {ids.length} 个</span>
        <button onClick={() => download(content, 'uuid.txt')}>
          <Download size={16} />
          下载 TXT
        </button>
        <CopyButton text={content} />
      </div>
    </div>
  )
}
