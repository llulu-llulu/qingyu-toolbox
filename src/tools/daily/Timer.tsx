import { useEffect, useState, useSyncExternalStore } from 'react'
import { Flag, Pause, Play, RotateCcw } from 'lucide-react'
import { toast } from '../../ui'

const modes = ['focus', 'custom', 'watch'] as const
type Mode = (typeof modes)[number]
const names = { focus: '番茄钟', custom: '倒计时', watch: '秒表' }
const presets: [number, string][] = [
  [25, '专注'],
  [5, '短休息'],
  [15, '长休息'],
]
type Clock = { duration: number; elapsed: number; since: number | null; laps: number[] }
type Settings = { mode: Mode; sound: boolean; clocks: Record<Mode, Clock> }
const idle = (duration: number): Clock => ({ duration, elapsed: 0, since: null, laps: [] })
const storageKey = 'qingyu:daily-timer:v1'

function restore(): Settings {
  try {
    const data = JSON.parse(sessionStorage.getItem(storageKey) || 'null') as Settings
    if (
      data &&
      modes.includes(data.mode) &&
      modes.every((mode) => {
        const c = data.clocks[mode]
        return (
          Number.isSafeInteger(c.duration) &&
          (mode === 'watch' ? c.duration === 0 : c.duration > 0 && c.duration < 36e7) &&
          Number.isFinite(c.elapsed) &&
          c.elapsed >= 0 &&
          (c.since === null || Number.isFinite(c.since)) &&
          Array.isArray(c.laps) &&
          c.laps.length <= 99 &&
          c.laps.every(Number.isFinite)
        )
      })
    )
      return data
  } catch {
    /* Storage is optional. */
  }
  return {
    mode: 'focus',
    sound: false,
    clocks: { focus: idle(1500000), custom: idle(60000), watch: idle(0) },
  }
}

// Keep deadlines alive while another tool is open. Rendering ticks never write to storage.
let session = restore()
const listeners = new Set<() => void>()
const subscribe = (callback: () => void) => {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}
const snapshot = () => session
let alarm: number | undefined
let audio: AudioContext | undefined
function prepareChime() {
  try {
    audio ??= new AudioContext()
    void audio.resume().catch(() => toast('请允许此页面播放提示音', 'info'))
  } catch {
    toast('当前浏览器不支持提示音', 'info')
  }
}
function chime() {
  if (!audio || audio.state !== 'running') return
  const ctx = audio
  for (const [i, pitch] of [659, 784, 988].entries()) {
    const at = ctx.currentTime + i * 0.2
    const wave = ctx.createOscillator()
    const gain = ctx.createGain()
    wave.frequency.value = pitch
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(0.12, at + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6)
    wave.connect(gain).connect(ctx.destination)
    wave.start(at)
    wave.stop(at + 0.65)
  }
}
function elapsed(c: Clock, now = Date.now()) {
  return c.elapsed + (c.since === null ? 0 : Math.max(0, now - c.since))
}
function save(next: Settings) {
  session = next
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(session))
  } catch {
    /* In-memory fallback. */
  }
  listeners.forEach((notify) => notify())
  schedule()
}
function schedule() {
  clearTimeout(alarm)
  let delay = Infinity
  for (const mode of ['focus', 'custom'] as const) {
    const c = session.clocks[mode]
    if (c.since !== null) delay = Math.min(delay, c.duration - elapsed(c))
  }
  if (Number.isFinite(delay)) alarm = window.setTimeout(check, Math.max(0, delay))
}
function check() {
  const clocks = { ...session.clocks }
  const finished: string[] = []
  for (const mode of ['focus', 'custom'] as const) {
    const c = clocks[mode]
    if (c.since !== null && elapsed(c) >= c.duration) {
      clocks[mode] = { ...c, elapsed: c.duration, since: null }
      finished.push(names[mode])
    }
  }
  if (!finished.length) return schedule()
  save({ ...session, clocks })
  toast(finished.join('、') + '已结束', 'success')
  if (session.sound) chime()
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) check()
})
schedule()

function pad(n: number) {
  return String(n).padStart(2, '0')
}
function parts(sec: number) {
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60].map(pad)
}
function format(ms: number, stopwatch: boolean) {
  const [h, m, s] = parts(stopwatch ? Math.floor(ms / 1000) : Math.ceil(ms / 1000))
  return (h !== '00' ? h + ':' : '') + m + ':' + s + (stopwatch ? '.' + pad(Math.floor(ms / 10) % 100) : '')
}

export function Timer() {
  const { mode, clocks, sound } = useSyncExternalStore(subscribe, snapshot)
  const clock = clocks[mode]
  const [now, setNow] = useState(Date.now)
  const [fields, setFields] = useState(() => parts(clocks.custom.duration / 1000))
  const running = clock.since !== null
  const stopwatch = mode === 'watch'
  const complete = !stopwatch && !running && clock.elapsed >= clock.duration
  const ready = !running && (clock.elapsed === 0 || complete)
  const custom = (Number(fields[0]) * 3600 + Number(fields[1]) * 60 + Number(fields[2])) * 1000
  const valid =
    mode !== 'custom' ||
    !ready ||
    (custom > 0 &&
      fields.every((f, i) => f === '' || (/^[0-9]{1,2}$/.test(f) && +f <= (i === 0 ? 99 : 59))))
  const duration = mode === 'custom' && ready ? (valid ? custom : 0) : clock.duration
  const progress = elapsed(clock, now)
  const display = stopwatch ? progress : Math.max(0, duration - progress)
  const fraction = stopwatch ? (progress % 60000) / 60000 : duration > 0 ? display / duration : 0

  useEffect(() => {
    if (!running) return
    const tick = () => setNow(Date.now())
    tick()
    const id = window.setInterval(tick, stopwatch ? 32 : 200)
    return () => clearInterval(id)
  }, [running, stopwatch, mode])

  function update(data: Partial<Clock>) {
    save({ ...session, clocks: { ...session.clocks, [mode]: { ...session.clocks[mode], ...data } } })
    setNow(Date.now())
  }
  function toggle() {
    if (running) {
      const ms = elapsed(clock)
      update({ elapsed: stopwatch ? ms : Math.min(ms, duration), since: null })
    } else {
      if (sound && !stopwatch) prepareChime()
      update({ duration, elapsed: complete ? 0 : clock.elapsed, since: Date.now() })
    }
  }
  function changeField(index: number, value: string) {
    const values = fields.map((v, i) => (i === index ? value : v))
    setFields(values)
    if (complete) update(idle(clock.duration))
  }

  return (
    <div className="stack">
      <div className="row daily-choices daily-center">
        {modes.map((m) => (
          <button key={m} aria-pressed={m === mode} onClick={() => save({ ...session, mode: m })}>
            {names[m]}
            {clocks[m].since !== null && <i className="daily-dot" aria-label="运行中" />}
          </button>
        ))}
      </div>
      {mode === 'focus' && (
        <div className="row daily-center daily-presets">
          {presets.map(([min, label]) => (
            <button
              key={label}
              className="ghost"
              aria-pressed={duration === min * 60000}
              disabled={running}
              onClick={() => update(idle(min * 60000))}
            >
              {label} {min} 分
            </button>
          ))}
        </div>
      )}
      {mode === 'custom' && (
        <div className="daily-duration">
          {['小时', '分钟', '秒'].map((unit, i) => (
            <label key={unit}>
              {unit}
              <input
                type="number"
                min={0}
                max={i ? 59 : 99}
                step={1}
                value={fields[i]}
                disabled={!ready}
                placeholder="00"
                onChange={(e) => changeField(i, e.target.value)}
              />
            </label>
          ))}
        </div>
      )}
      {!valid && (
        <p className="error daily-center" role="alert">
          时长须为 1 秒至 99 小时 59 分 59 秒，分和秒均小于 60。
        </p>
      )}
      <div className="daily-ring">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="56" stroke="var(--border)" />
          <circle
            cx="60"
            cy="60"
            r="56"
            stroke="var(--primary)"
            pathLength="1"
            strokeDasharray={fraction + ' 1'}
          />
        </svg>
        <div className="daily-center">
          <span className="muted">
            {running ? '计时中' : complete ? '时间到' : !ready ? '已暂停' : names[mode]}
          </span>
          <div
            className={'daily-digits' + (stopwatch && display >= 3600000 ? ' compact' : '')}
            role="timer"
          >
            {format(display, stopwatch)}
          </div>
        </div>
      </div>
      <div className="row daily-center">
        <button onClick={() => update(idle(clock.duration))}>
          <RotateCcw size={16} />
          重置
        </button>
        <button className="primary" onClick={toggle} disabled={!valid}>
          {running ? <Pause size={16} /> : <Play size={16} />}
          {running ? '暂停' : complete ? '重新开始' : ready ? '开始' : '继续'}
        </button>
        {stopwatch && (
          <button
            disabled={!running || clock.laps.length >= 99}
            onClick={() => update({ laps: [...clock.laps, elapsed(clock)] })}
          >
            <Flag size={16} />
            计次
          </button>
        )}
      </div>
      {!stopwatch && (
        <label className="check daily-center">
          <input
            type="checkbox"
            checked={sound}
            onChange={() => {
              if (!sound) prepareChime()
              save({ ...session, sound: !sound })
            }}
          />
          结束时播放提示音
        </label>
      )}
      {stopwatch && clock.laps.length > 0 && (
        <div className="daily-laps panel">
          {clock.laps
            .map((time, i) => (
              <div key={i} className="row">
                <span className="grow">第 {i + 1} 次</span>
                <span className="muted">+{format(time - (clock.laps[i - 1] || 0), true)}</span>
                <b>{format(time, true)}</b>
              </div>
            ))
            .reverse()}
        </div>
      )}
      <p className="muted daily-center">切换工具后仍在本标签页计时。浏览器休眠可能延迟提醒。</p>
    </div>
  )
}
