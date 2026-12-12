import { useState } from 'react'
import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react'
import { CopyButton } from '../../ui'
import { Paint } from './controls'
import { hexFromRgb, rgbFromHex, type Triplet } from './colors'

const presets = [
  { name: '晴空', colors: ['#3252DF', '#55B4F6', '#A4F9DD'] },
  { name: '晚霞', colors: ['#FFCE82', '#FA7398', '#8853D1'] },
  { name: '深海', colors: ['#101B4C', '#107492', '#69E9EB'] },
  { name: '青柚', colors: ['#D7F888', '#77D98F', '#08A79C'] },
  { name: '星云', colors: ['#5C34DB', '#8C71FC', '#FFA3D3'] },
  { name: '暖阳', colors: ['#FD6C63', '#FFAC59', '#FFF3AC'] },
]

type Stop = { id: number; color: string; position: number }
function stopsFrom(colors: string[]) {
  return colors.map((color, i) => ({ id: i, color, position: Math.round((i * 100) / (colors.length - 1)) }))
}

function extraStop(sorted: Stop[]) {
  let gap = -1
  let next = { position: 50, color: '#FFFFFF' }
  const boundary = [
    { ...sorted[0], position: 0 },
    ...sorted,
    { ...sorted[sorted.length - 1], position: 100 },
  ]
  for (let i = 1; i < boundary.length; i++) {
    const a = boundary[i - 1],
      b = boundary[i]
    if (b.position - a.position <= gap) continue
    gap = b.position - a.position
    const left = rgbFromHex(a.color),
      right = rgbFromHex(b.color)
    const color = hexFromRgb(left.map((c, j) => (c + right[j]) / 2) as Triplet)
    next = { color, position: Math.round((a.position + b.position) / 2) }
  }
  return { ...next, id: Math.max(...sorted.map((stop) => stop.id)) + 1 }
}

export function Gradient() {
  const [kind, setKind] = useState('linear')
  const [angle, setAngle] = useState(125)
  const [stops, setStops] = useState<Stop[]>(() => stopsFrom(presets[0].colors))
  const sorted = stops.slice().sort((a, b) => a.position - b.position)
  const angleSyntax = kind === 'radial' ? 'circle' : (kind === 'conic' ? 'from ' : '') + angle + 'deg'
  const list = sorted.map((stop) => stop.color + ' ' + stop.position + '%').join(', ')
  const gradient = kind + '-gradient(' + angleSyntax + ', ' + list + ')'
  const css = 'background: ' + gradient + ';'
  const update = (id: number, patch: Partial<Stop>) =>
    setStops((items) => items.map((stop) => (stop.id === id ? { ...stop, ...patch } : stop)))

  return (
    <div className="stack">
      <div
        className="ds-gradient-preview"
        style={{ background: gradient }}
        role="img"
        aria-label="渐变效果"
      />
      <div className="ds-grad-toolbar">
        <label>
          渐变类型
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="linear">线性渐变</option>
            <option value="radial">径向渐变</option>
            <option value="conic">锥形渐变</option>
          </select>
        </label>
        {kind !== 'radial' && (
          <label>
            角度 {angle}°
            <input
              type="range"
              min="0"
              max="360"
              step="1"
              value={angle}
              aria-label="角度"
              onChange={(event) => setAngle(Number(event.target.value))}
            />
          </label>
        )}
        <div className="ds-field">
          <span>配色预设</span>
          <div className="ds-presets">
            {presets.map(({ name, colors }) => (
              <button
                key={name}
                title={name}
                aria-label={'应用' + name + '配色'}
                style={{ background: 'linear-gradient(130deg, ' + colors.join(', ') + ')' }}
                onClick={() => setStops(stopsFrom(colors))}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="row">
        <h3 className="grow">色标</h3>
        <button
          className="ghost"
          onClick={() => setStops(sorted.reverse().map((s) => ({ ...s, position: 100 - s.position })))}
        >
          <ArrowLeftRight size={16} />
          反转
        </button>
        <button
          disabled={stops.length >= 8}
          onClick={() => setStops([...sorted, extraStop(sorted)].sort((a, b) => a.position - b.position))}
        >
          <Plus size={16} />
          添加色标
        </button>
      </div>
      <div className="ds-stop-list">
        {stops.map(({ id, color, position }, i) => (
          <div key={id} className="ds-stop">
            <Paint label={'颜色 ' + (i + 1)} value={color} change={(next) => update(id, { color: next })} />
            <input
              aria-label={'位置 ' + (i + 1)}
              type="range"
              min="0"
              max="100"
              value={position}
              style={{ accentColor: color }}
              onChange={(event) => update(id, { position: Number(event.target.value) })}
            />
            <span className="mono">{position}%</span>
            <button
              className="ghost"
              disabled={stops.length === 2}
              aria-label={'删除色标 ' + (i + 1)}
              onClick={() => setStops(stops.filter((stop) => stop.id !== id))}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <div className="panel row">
        <code className="grow ds-code">{css}</code>
        <CopyButton text={css} />
      </div>
    </div>
  )
}
