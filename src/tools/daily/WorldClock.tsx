import { useEffect, useState } from 'react'
import { Clock3, Moon, Plus, Sun, X } from 'lucide-react'
import { CopyButton, toast } from '../../ui'
import { cities, localTime, resolveTime, utcLabel, compareClock } from './zones'
import './world-clock.css'

const storage = 'qingyu:world-clock'
function readCities(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(storage) || 'null')
    if (
      Array.isArray(list) &&
      list.length &&
      list.every((name) => typeof name === 'string' && Object.hasOwn(cities, name))
    )
      return [...new Set<string>(list)]
  } catch {
    /* Local storage may be disabled. */
  }
  return ['北京', '纽约', '伦敦', '东京']
}
function simplify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\s_\-\p{M}]/gu, '')
}
function CityPicker({
  names,
  add,
  close,
}: {
  names: string[]
  add: (city: string) => void
  close: () => void
}) {
  const [search, setSearch] = useState('')
  const query = simplify(search)
  const matches = Object.keys(cities).filter(
    (name) => !names.includes(name) && simplify([name, ...cities[name]].join(' ')).includes(query),
  )
  const exact = matches.find((name) => simplify(name) === query)
  return (
    <div className="panel world-picker">
      <div className="row">
        <input
          className="grow"
          type="search"
          autoFocus
          aria-label="搜索城市"
          placeholder="城市中文名、英文名或时区"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' && matches.length) {
              e.preventDefault()
              add(exact || matches[0])
            }
            if (e.key === 'Escape') {
              e.preventDefault()
              close()
            }
          }}
        />
        <button aria-label="关闭城市搜索" className="ghost" onClick={close}>
          <X size={16} />
        </button>
      </div>
      <div className="world-cities">
        {matches.length === 0 && <p className="muted">没有可添加的匹配城市，请换个关键词。</p>}
        {matches.map((city) => (
          <button key={city} aria-label={'添加' + city} onClick={() => add(city)}>
            <Plus size={14} />
            {city}
          </button>
        ))}
      </div>
    </div>
  )
}

type Selection = { date: string; time: string; late: boolean }
function at(city: string, instant: number): Selection {
  const { date, time } = localTime(city, instant)
  const [, second] = resolveTime(city, date, time)
  return { date, time, late: second !== undefined && instant >= second }
}

export function WorldClock() {
  const [names, setNames] = useState(readCities)
  const [base, setBase] = useState(names[0])
  const [now, setNow] = useState(Date.now)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [adding, setAdding] = useState(false)
  const live = selection === null
  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [live])

  const valid =
    !selection ||
    (selection.date.length === 10 &&
      selection.date >= '1970-01-01' &&
      selection.date <= '9999-12-31' &&
      selection.time.length === 5)
  const times = !selection ? [now] : valid ? resolveTime(base, selection.date, selection.time) : []
  const instant = times[selection?.late ? 1 : 0] ?? times[0]
  const readings = times.length ? names.map((city) => localTime(city, instant)) : []
  const reference = readings.find((t) => t.city === base)
  const allTimes = readings.map((t) => [t.city, t.date, t.time, utcLabel(t.offset)].join(' ')).join('\n')
  function switchBase(city: string) {
    if (selection && times.length) setSelection(at(city, instant))
    setBase(city)
  }
  function update(next: string[]) {
    if (!next.includes(base)) switchBase(next[0])
    setNames(next)
    setAdding(false)
    try {
      localStorage.setItem(storage, JSON.stringify(next))
    } catch {
      toast('当前浏览器无法保存城市列表', 'info')
    }
  }

  return (
    <div className="stack world-clock">
      <div className="row">
        <div className="row daily-choices grow">
          <button
            aria-pressed={live}
            onClick={() => {
              setNow(Date.now())
              setSelection(null)
            }}
          >
            实时时钟
          </button>
          <button
            aria-pressed={!live}
            onClick={() => {
              if (live) setSelection(at(base, Date.now()))
            }}
          >
            时区换算
          </button>
        </div>
        <button className="primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>
          <Plus size={16} />
          添加城市
        </button>
      </div>
      {adding && (
        <CityPicker names={names} add={(city) => update([...names, city])} close={() => setAdding(false)} />
      )}
      <div className="world-controls">
        <label>
          基准城市
          <select value={base} onChange={(e) => switchBase(e.target.value)}>
            {names.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </label>
        {selection ? (
          <>
            <label>
              当地日期
              <input
                type="date"
                value={selection.date}
                min="1970-01-01"
                max="9999-12-31"
                onChange={(e) => setSelection({ ...selection, date: e.target.value, late: false })}
              />
            </label>
            <label>
              当地时间
              <input
                type="time"
                value={selection.time}
                onChange={(e) => setSelection({ ...selection, time: e.target.value, late: false })}
              />
            </label>
            <button className="ghost" onClick={() => setSelection(at(base, Date.now()))}>
              <Clock3 size={16} />
              此刻
            </button>
          </>
        ) : (
          <span className="muted">
            <span className="daily-dot" />
            时差和跨日均相对{base}
          </span>
        )}
      </div>
      {times.length === 0 && (
        <p role="alert" className="error">
          {valid
            ? '当地时钟在此时段向前跳转，所选时间不存在。请换一个时间。'
            : '请填写完整的日期和时间，年份范围为 1970 至 9999。'}
        </p>
      )}
      {selection && times.length > 1 && (
        <div className="panel">
          <p>当地时钟回拨，这个时间出现两次。请选择对应的时段。</p>
          <div className="row">
            {times.map((value, index) => (
              <label className="check" key={value}>
                <input
                  type="radio"
                  name="world-overlap"
                  checked={instant === value}
                  onChange={() => setSelection({ ...selection, late: index === 1 })}
                />
                第{index ? '二' : '一'}次 {utcLabel(localTime(base, value).offset)}
              </label>
            ))}
          </div>
        </div>
      )}
      {reference && (
        <>
          <div className="world-grid">
            {readings.map((t) => {
              const isBase = t.city === base
              const { dateShift, difference } = compareClock(t, reference)
              const daylight = t.clock >= 360 && t.clock < 1080
              return (
                <section
                  key={t.city}
                  aria-label={t.city + '时间'}
                  className={'world-card' + (isBase ? ' world-base' : '')}
                >
                  <div className="row">
                    {daylight ? (
                      <Sun size={20} color="#d88b13" />
                    ) : (
                      <Moon size={18} color="var(--primary)" />
                    )}
                    <h3>{t.city}</h3>
                    <span className="muted grow">{isBase ? '基准' : difference}</span>
                    <button
                      className="ghost"
                      aria-label={'移除' + t.city}
                      disabled={names.length === 1}
                      onClick={() => update(names.filter((c) => c !== t.city))}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="row">
                    <time dateTime={new Date(instant).toISOString()}>
                      {t.time}
                      {live && <small>:{t.seconds}</small>}
                    </time>
                    <span className="muted">
                      {t.date} 周{'日一二三四五六'[new Date(t.midnight).getUTCDay()]}
                    </span>
                    {dateShift && <span className="world-shift">{dateShift}</span>}
                  </div>
                  <div className="world-track" aria-hidden>
                    <i style={{ left: t.clock / 14.4 + '%' }} />
                  </div>
                  <div className="row muted">
                    <span>{utcLabel(t.offset)}</span>
                    <span>{t.zoneName}</span>
                  </div>
                </section>
              )
            })}
          </div>
          <div className="row">
            <p className="muted grow">按浏览器时区数据自动换算夏令时。切换基准城市会保留同一时刻。</p>
            <CopyButton text={allTimes} />
          </div>
        </>
      )}
    </div>
  )
}
