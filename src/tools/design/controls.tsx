import { useState } from 'react'
import { toast } from '../../ui'
import { parseHex } from './colors'

export function Paint({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (hex: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && !parseHex(draft)
  return (
    <div className="ds-paint">
      <span>{label}</span>
      <div className="ds-paint-set">
        <input
          type="color"
          aria-label={label + '选择器'}
          value={value}
          onChange={(event) => change(event.target.value.toUpperCase())}
        />
        <input
          className="mono"
          value={draft ?? value}
          aria-label={label + ' HEX'}
          spellCheck={false}
          aria-invalid={invalid}
          placeholder="#RRGGBB"
          onChange={(event) => {
            const next = event.target.value
            setDraft(next)
            const hex = parseHex(next)
            if (hex) change(hex)
          }}
          onBlur={() => {
            if (invalid) toast('请使用 3 位或 6 位十六进制颜色值', 'error')
            setDraft(null)
          }}
        />
      </div>
    </div>
  )
}

export function pngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG 编码失败'))), 'image/png')
  })
}
