import { useState } from 'react'
import { ArrowLeftRight, CalendarDays } from 'lucide-react'
import { CopyButton } from '../../ui'

type Unit = [name: string, multiplier: number, zero?: number]
const categories: Record<string, Unit[]> = {
  长度: [
    ['米 m', 1],
    ['厘米 cm', 0.01],
    ['毫米 mm', 0.001],
    ['千米 km', 1000],
    ['英寸 in', 0.0254],
    ['英尺 ft', 0.3048],
    ['码 yd', 0.9144],
    ['英里 mi', 1609.344],
    ['海里 nmi', 1852],
  ],
  重量: [
    ['千克 kg', 1],
    ['克 g', 0.001],
    ['毫克 mg', 1e-6],
    ['吨 t', 1000],
    ['市斤', 0.5],
    ['市两', 0.05],
    ['磅 lb', 0.45359237],
    ['盎司 oz', 0.028349523125],
  ],
  温度: [
    ['摄氏度 °C', 1],
    ['华氏度 °F', 5 / 9, 32],
    ['开尔文 K', 1, 273.15],
  ],
  面积: [
    ['平方米 m²', 1],
    ['平方厘米 cm²', 1e-4],
    ['平方千米 km²', 1e6],
    ['公顷 ha', 1e4],
    ['亩', 2000 / 3],
    ['平方英尺 ft²', 0.09290304],
    ['英亩 ac', 4046.8564224],
  ],
  体积: [
    ['升 L', 1],
    ['毫升 mL', 0.001],
    ['立方米 m³', 1000],
    ['立方厘米 cm³', 0.001],
    ['美制加仑 gal', 3.785411784],
    ['美制液体盎司 fl oz', 0.0295735295625],
    ['英制加仑 imp gal', 4.54609],
  ],
  速度: [
    ['米/秒 m/s', 1],
    ['千米/时 km/h', 1 / 3.6],
    ['英里/时 mph', 0.44704],
    ['节 kn', 1852 / 3600],
    ['英尺/秒 ft/s', 0.3048],
  ],
  时间: [
    ['小时 h', 3600],
    ['分钟 min', 60],
    ['秒 s', 1],
    ['毫秒 ms', 0.001],
    ['微秒 μs', 1e-6],
    ['天 d', 86400],
    ['周', 604800],
  ],
  存储: [
    ['字节 B', 1],
    ['比特 bit', 0.125],
    ['KB', 1e3],
    ['MB', 1e6],
    ['GB', 1e9],
    ['TB', 1e12],
    ['KiB', 1024],
    ['MiB', 1024 ** 2],
    ['GiB', 1024 ** 3],
    ['TiB', 1024 ** 4],
  ],
}

function convert(value: number, [, from, sourceZero = 0]: Unit, [, to, targetZero = 0]: Unit) {
  const result = ((value - sourceZero) * from) / to + targetZero
  if (!Number.isFinite(result)) return ''
  // Remove floating point noise when an affine transformation cancels to zero.
  if (Math.abs(result) <= Number.EPSILON * Math.abs(targetZero)) return '0'
  const rounded = Number(result.toPrecision(13))
  return (Number.isFinite(rounded) ? rounded : result).toString()
}

export function Units() {
  const [category, setCategory] = useState('长度')
  const [source, setSource] = useState(0)
  const [target, setTarget] = useState(1)
  const [input, setInput] = useState('1')
  const units = categories[category]
  const valid = input !== '' && Number.isFinite(Number(input))
  const result = valid ? convert(Number(input), units[source], units[target]) : ''
  const options = units.map(([label], i) => (
    <option key={label} value={i}>
      {label}
    </option>
  ))
  function swap() {
    if (result) setInput(result)
    setSource(target)
    setTarget(source)
  }

  return (
    <div className="stack">
      <div className="row daily-choices" role="group" aria-label="单位类别">
        {Object.keys(categories).map((name) => (
          <button
            key={name}
            aria-pressed={category === name}
            onClick={() => {
              if (name !== category) {
                setCategory(name)
                setSource(0)
                setTarget(1)
              }
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="daily-convert panel">
        <div className="daily-field">
          <label>
            原单位
            <select value={source} onChange={(e) => setSource(Number(e.target.value))}>
              {options}
            </select>
          </label>
          <input
            type="number"
            aria-label="待换算数值"
            step="any"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="请输入数值"
          />
        </div>
        <button className="ghost" aria-label="交换单位" onClick={swap}>
          <ArrowLeftRight size={18} />
        </button>
        <div className="daily-field">
          <label>
            目标单位
            <select value={target} onChange={(e) => setTarget(Number(e.target.value))}>
              {options}
            </select>
          </label>
          <input readOnly aria-label="换算结果" value={result} placeholder="—" className="daily-value" />
        </div>
      </div>
      <div className="row">
        <span className="muted grow">
          {!valid
            ? '请输入有效数值'
            : !result
              ? '换算结果超出计算范围'
              : category === '存储'
                ? '1 KB = 1000 B，1 KiB = 1024 B'
                : '点击下方单位可切换目标单位'}
        </span>
        <CopyButton text={result} />
      </div>
      <div className="daily-unit-list">
        {units.map(([name], i) =>
          i === source ? null : (
            <button key={name} aria-pressed={i === target} onClick={() => setTarget(i)}>
              <span className="muted">{name}</span>
              <strong>{(valid && convert(Number(input), units[source], units[i])) || '—'}</strong>
            </button>
          ),
        )}
      </div>
    </div>
  )
}

const day = 86400000
function today() {
  const now = new Date()
  return new Date(now.valueOf() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function parseDate(iso: string) {
  if (iso.length !== 10 || iso.startsWith('0000')) return NaN
  return Date.parse(iso + 'T00:00:00Z')
}

function shift(timestamp: number, amount: number, unit: string) {
  if (unit === '天' || unit === '周') return timestamp + amount * (unit === '周' ? 7 : 1) * day
  const date = new Date(timestamp)
  const originalDay = date.getUTCDate()
  date.setUTCMonth(date.getUTCMonth() + amount * (unit === '月' ? 1 : 12), 1)
  date.setUTCMonth(date.getUTCMonth() + 1, 0)
  date.setUTCDate(Math.min(date.getUTCDate(), originalDay))
  return date.getTime()
}

export function Dates() {
  const [offsetMode, setOffsetMode] = useState(false)
  const [start, setStart] = useState(today)
  const [end, setEnd] = useState(() => new Date(parseDate(today()) + day * 30).toISOString().slice(0, 10))
  const [inclusive, setInclusive] = useState(false)
  const [offset, setOffset] = useState('30')
  const [direction, setDirection] = useState(1)
  const [unit, setUnit] = useState('天')
  const amount = Number(offset)
  const validAmount = offset.trim() !== '' && Number.isSafeInteger(amount) && amount >= 0
  const first = parseDate(start)
  const last = offsetMode ? shift(first, amount * direction, unit) : parseDate(end)
  const shifted = new Date(last)
  const distance = Math.abs(last - first) / day + Number(inclusive)
  const error =
    !Number.isFinite(first) || (!offsetMode && !Number.isFinite(last))
      ? '请选择有效的日期'
      : offsetMode && !validAmount
        ? '请输入非负整数'
        : !(shifted.getUTCFullYear() >= 1 && shifted.getUTCFullYear() <= 9999)
          ? '日期超出 0001 至 9999 年的范围'
          : ''
  const result = error ? '' : offsetMode ? shifted.toISOString().slice(0, 10) : String(distance)
  const details = offsetMode
    ? '星期' + '日一二三四五六'[shifted.getUTCDay()]
    : Math.floor(distance / 7) +
      ' 周 ' +
      (distance % 7) +
      ' 天 · 共 ' +
      (distance * 24).toLocaleString('zh-CN') +
      ' 小时（按每天 24 小时计）'

  return (
    <div className="stack">
      <div className="row daily-choices">
        <button aria-pressed={!offsetMode} onClick={() => setOffsetMode(false)}>
          日期间隔
        </button>
        <button aria-pressed={offsetMode} onClick={() => setOffsetMode(true)}>
          日期推算
        </button>
      </div>
      <div className="grid2">
        <label>
          起始日期
          <input
            type="date"
            value={start}
            min="0001-01-01"
            max="9999-12-31"
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        {offsetMode ? (
          <div className="daily-field">
            <span>推算量</span>
            <div className="daily-offset">
              <select
                aria-label="推算方向"
                value={direction}
                onChange={(e) => setDirection(Number(e.target.value))}
              >
                <option value={1}>往后</option>
                <option value={-1}>往前</option>
              </select>
              <input
                type="number"
                aria-label="推算数值"
                min={0}
                value={offset}
                onChange={(e) => setOffset(e.target.value)}
              />
              <select aria-label="推算单位" value={unit} onChange={(e) => setUnit(e.target.value)}>
                {['天', '周', '月', '年'].map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <label>
            结束日期
            <input
              type="date"
              value={end}
              min="0001-01-01"
              max="9999-12-31"
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
        )}
      </div>
      <div className="row">
        <button onClick={() => setStart(today())}>
          <CalendarDays size={16} />
          从今天开始
        </button>
        {!offsetMode && <button onClick={() => setEnd(today())}>截至今天</button>}
      </div>
      {offsetMode ? (
        <p className="muted">按月或年推算时，若目标月份没有对应日期，取该月最后一天。</p>
      ) : (
        <label className="check">
          <input type="checkbox" checked={inclusive} onChange={() => setInclusive(!inclusive)} />
          首尾两天均计入
        </label>
      )}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : (
        <div className="row panel">
          <div className="grow daily-comfort">
            <div className="muted">{offsetMode ? '目标日期' : '相隔天数'}</div>
            <output className="daily-result">
              {result}
              {offsetMode ? '' : ' 天'}
            </output>
            <p className="muted">{details}</p>
          </div>
          <CopyButton text={result} />
        </div>
      )}
    </div>
  )
}
