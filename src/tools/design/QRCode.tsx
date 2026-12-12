import { useEffect, useMemo, useState } from 'react'
import { Download, QrCode } from 'lucide-react'
import type { QRCodeErrorCorrectionLevel } from 'qrcode'
import { download, toast } from '../../ui'
import { contrastRatio } from './colors'
import { Paint, pngBlob } from './controls'

export function QRGenerator() {
  const [text, setText] = useState('')
  const [dark, setDark] = useState('#18223B')
  const [light, setLight] = useState('#FFFFFF')
  const [level, setLevel] = useState<QRCodeErrorCorrectionLevel>('M')
  const [width, setWidth] = useState(512)

  const request = useMemo(
    () => ({
      text,
      options: { color: { dark, light }, errorCorrectionLevel: level, width, margin: 4 },
    }),
    [dark, light, level, width, text],
  )
  const [result, setResult] = useState<{ request: typeof request; svg?: string; error?: string }>()
  const [saving, setSaving] = useState(false)
  const hasText = text.length > 0
  const svg = request === result?.request ? result.svg : undefined
  const source = svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) : undefined
  const error = request === result?.request ? result.error : undefined
  const ratio = contrastRatio(dark, light)
  const inverse = contrastRatio(dark, '#FFFFFF') < contrastRatio(light, '#FFFFFF')

  useEffect(() => {
    if (!hasText) return
    if (request.text.length > 7089) {
      setResult({ request, error: '已超过二维码容量，请缩短内容后重试。' })
      return
    }
    let active = true
    const id = window.setTimeout(async () => {
      try {
        const qr = (await import('qrcode')).default
        if (!active) return
        const svg = await qr.toString(request.text, { ...request.options, type: 'svg' })
        if (active) setResult({ request, svg })
      } catch {
        if (active) setResult({ request, error: '生成失败，请缩短内容或降低纠错等级后重试。' })
      }
    }, 100)
    return () => {
      active = false
      clearTimeout(id)
    }
  }, [hasText, request])

  async function savePng() {
    if (!source) return
    setSaving(true)
    try {
      const image = new Image()
      image.src = source
      await image.decode()
      const square = document.createElement('canvas')
      square.width = square.height = width
      const ctx = square.getContext('2d')
      if (!ctx) throw Error()
      ctx.drawImage(image, 0, 0, width, width)
      download(await pngBlob(square), 'qrcode.png')
    } catch {
      toast('图片导出失败，请尝试 SVG 格式', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid2 ds-columns">
      <div className="stack">
        <label>
          文本或网址
          <textarea
            rows={5}
            value={text}
            placeholder="在这里输入文字或粘贴链接"
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <div className="ds-pair">
          <Paint label="前景色" value={dark} change={setDark} />
          <Paint label="背景色" value={light} change={setLight} />
        </div>
        <div className="ds-pair">
          <label>
            纠错等级
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value as QRCodeErrorCorrectionLevel)}
            >
              <option value="L">L · 7%</option>
              <option value="M">M · 15%</option>
              <option value="Q">Q · 25%</option>
              <option value="H">H · 30%</option>
            </select>
          </label>
          <label>
            输出尺寸
            <select value={width} onChange={(event) => setWidth(Number(event.target.value))}>
              {[256, 512, 1024, 2048].map((n) => (
                <option key={n} value={n}>
                  {n} px
                </option>
              ))}
            </select>
          </label>
        </div>
        {(ratio < 4.5 || inverse) && (
          <p className="error" role="status">
            建议使用深色前景和浅色背景，以提高识别率。
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="panel ds-qr">
        {source ? (
          <img alt="二维码预览" src={source} />
        ) : (
          <div className="ds-placeholder muted">
            <QrCode size={62} strokeWidth={1.35} />
            {hasText ? (error ? '请调整二维码内容' : '正在生成…') : '输入内容后自动生成'}
          </div>
        )}
        <div className="row">
          <button className="primary" disabled={!svg || saving || ratio === 1} onClick={savePng}>
            <Download size={16} />
            下载 PNG
          </button>
          <button
            disabled={!svg || ratio === 1}
            onClick={() => svg && download(svg, 'qrcode.svg', 'image/svg+xml;charset=utf-8')}
          >
            <Download size={16} />
            下载 SVG
          </button>
        </div>
      </div>
    </div>
  )
}
