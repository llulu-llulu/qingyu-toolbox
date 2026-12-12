import { useState } from 'react'
import { ArrowLeftRight, Check, Pipette, X } from 'lucide-react'
import { CopyButton, toast } from '../../ui'
import { Paint } from './controls'
import {
  contrastRatio,
  hslFromRgb,
  improveTextColor,
  parseFunction,
  parseHex,
  rgbFromHex,
  textOn,
} from './colors'

type ColorModel = 'HEX' | 'RGB' | 'HSL'
const models: ColorModel[] = ['HEX', 'RGB', 'HSL']
const quickColors = [
  '#DC3457',
  '#FB7925',
  '#F6BF42',
  '#14B887',
  '#0D93B6',
  '#406AF4',
  '#8657E1',
  '#DE589E',
  '#171F30',
]
const errorLabels = {
  HEX: '请输入 3 位或 6 位十六进制值，例如 #406AF4',
  RGB: '请输入三个 0 至 255 的数值，例如 rgb(64, 106, 244)',
  HSL: '请输入色相、饱和度和亮度，例如 hsl(226, 89%, 60%)',
}

function readColor(type: ColorModel, value: string) {
  return type === 'HEX' ? parseHex(value) : parseFunction(value, type)
}

interface Picker {
  new (): { open: () => Promise<{ sRGBHex: string }> }
}

export function ColorConverter() {
  const [color, setColor] = useState('#406AF4')
  const [edit, setEdit] = useState<{ model: ColorModel; value: string }>()
  const [picking, setPicking] = useState(false)
  const EyeDropper = (window as Window & { EyeDropper?: Picker }).EyeDropper
  const rgb = rgbFromHex(color)
  const [h, s, l] = hslFromRgb(rgb).map((n) => Math.round(n * 100) / 100)
  const fields = {
    HEX: color,
    RGB: 'rgb(' + rgb.join(', ') + ')',
    HSL: 'hsl(' + h + ', ' + s + '%, ' + l + '%)',
  }
  const invalid = edit && !readColor(edit.model, edit.value)
  const pick = (hex: string) => {
    setEdit(undefined)
    setColor(hex.toUpperCase())
  }

  async function sample() {
    if (!EyeDropper) return
    try {
      setPicking(true)
      const result = await new EyeDropper().open()
      pick(result.sRGBHex)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast('屏幕取色不可用', 'error')
    } finally {
      setPicking(false)
    }
  }

  return (
    <div className="grid2 ds-columns">
      <div className="stack">
        <div className="ds-sample" style={{ backgroundColor: color, color: textOn(color) }}>
          <span className="mono">{color}</span>
          <span>点击选择颜色</span>
          <input
            type="color"
            value={color}
            aria-label="选择颜色"
            onChange={(event) => pick(event.target.value)}
          />
        </div>
        <div className="ds-chips">
          {quickColors.map((hex) => (
            <button
              key={hex}
              title={hex}
              aria-label={'选择 ' + hex}
              style={{ backgroundColor: hex }}
              onClick={() => pick(hex)}
            />
          ))}
        </div>
      </div>
      <div className="stack">
        {models.map((model) => (
          <div key={model} className="ds-field">
            <label htmlFor={'ds-field-' + model}>{model}</label>
            <div className="row">
              <input
                id={'ds-field-' + model}
                className="mono grow"
                value={edit?.model === model ? edit.value : fields[model]}
                spellCheck={false}
                aria-invalid={!!invalid && edit?.model === model}
                onChange={(event) => {
                  const value = event.target.value
                  setEdit({ model, value })
                  const next = readColor(model, value)
                  if (next) setColor(next)
                }}
                onBlur={() => {
                  if (!invalid) setEdit(undefined)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' || (event.key === 'Enter' && !invalid)) {
                    event.stopPropagation()
                    setEdit(undefined)
                  }
                }}
              />
              <CopyButton text={invalid && edit?.model === model ? '' : fields[model]} />
            </div>
            {invalid && edit?.model === model && (
              <p className="error" role="alert">
                {errorLabels[model]}
              </p>
            )}
          </div>
        ))}
        {EyeDropper && (
          <button onClick={sample} disabled={picking}>
            <Pipette size={16} />
            {picking ? '请点击屏幕任意位置' : '屏幕取色'}
          </button>
        )}
      </div>
    </div>
  )
}

const standards = [
  ['普通文本 AA', 4.5],
  ['普通文本 AAA', 7],
  ['大号文本 AA', 3],
  ['大号文本 AAA', 4.5],
] as const

export function Contrast() {
  const [fg, setFg] = useState('#2151BB')
  const [bg, setBg] = useState('#F0F6FF')
  const ratio = contrastRatio(fg, bg)
  const suggestion = ratio < 4.5 ? improveTextColor(fg, bg) : undefined
  // Truncate the display so an almost-passing ratio never appears to meet a threshold.
  const displayed = (Math.floor(ratio * 100 + 1e-10) / 100).toFixed(2)
  return (
    <div className="stack">
      <div className="ds-compare">
        <Paint label="文字颜色" value={fg} change={setFg} />
        <button
          aria-label="交换颜色"
          title="交换颜色"
          onClick={() => {
            setFg(bg)
            setBg(fg)
          }}
        >
          <ArrowLeftRight size={16} />
        </button>
        <Paint label="背景颜色" value={bg} change={setBg} />
      </div>
      <div className="grid2 ds-columns">
        <div className="ds-contrast-example" style={{ backgroundColor: bg, color: fg }}>
          <strong>Aa 文字预览</strong>
          <span>清晰的文字，让每一次阅读更轻松。</span>
          <span>Good contrast makes text easier to read.</span>
        </div>
        <div className="panel ds-standards">
          <div className="row">
            <span className="muted grow">WCAG 2.2 对比度</span>
            <output aria-label="对比度">{displayed} : 1</output>
          </div>
          {standards.map(([name, threshold]) => {
            const pass = ratio >= threshold
            return (
              <div key={name} className="row">
                <span className="grow">
                  {name} <span className="muted">≥ {threshold}</span>
                </span>
                <span className="ds-verdict" style={{ color: pass ? 'var(--success)' : 'var(--danger)' }}>
                  {pass ? <Check size={16} /> : <X size={16} />}
                  {pass ? '通过' : '未通过'}
                </span>
              </div>
            )
          })}
        </div>
      </div>
      {suggestion && (
        <div className="row">
          <span className="grow">将文字调整为 {suggestion}，可满足普通文本 AA 标准。</span>
          <button onClick={() => setFg(suggestion)}>
            <span className="ds-chip" style={{ backgroundColor: suggestion }} />
            应用建议
          </button>
        </div>
      )}
      <p className="muted">
        大号文本指 24 px 及以上的常规文字，或约 18.67 px 及以上的粗体文字。结果按完整精度判定。
      </p>
    </div>
  )
}
