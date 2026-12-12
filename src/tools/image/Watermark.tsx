import { useEffect, useRef, useState } from 'react'
import { Export, type Photo } from './shared'

const positions: Record<string, number[]> = {
  右下角: [1, 1],
  左下角: [0, 1],
  右上角: [1, 0],
  左上角: [0, 0],
  居中: [0.5, 0.5],
  平铺: [],
}

export function Watermark({ photo }: { photo: Photo }) {
  const [text, setText] = useState('© 仅供预览')
  const [opacity, setOpacity] = useState(72)
  const [color, setColor] = useState('#ffffff')
  const [size, setSize] = useState(5)
  const [position, setPosition] = useState('右下角')
  const [angle, setAngle] = useState(-30)
  const preview = useRef<HTMLCanvasElement>(null)
  const paint = (c: CanvasRenderingContext2D) => {
    if (!text.trim()) return
    const { width: w, height: h } = c.canvas
    const tiled = position === '平铺'
    const unit = (Math.min(w, h) * size) / 100
    const font = 'px system-ui, sans-serif'
    c.font = '600 ' + unit + font
    const target = Math.min(w * 0.94, tiled ? Math.min(w, h) * 0.85 : w)
    const scale = Math.min(1, target / Math.max(0.001, c.measureText(text).width))
    const px = unit * scale
    c.font = '600 ' + px + font
    const tw = c.measureText(text).width
    c.fillStyle = color
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.globalAlpha = opacity / 100
    c.shadowBlur = Math.min(24, px * 0.12)
    c.shadowColor = 'rgba(0,0,0,.45)'
    c.shadowOffsetY = px * 0.04
    if (tiled) {
      // Limit work for unusually long panoramas and small text sizes.
      const distance = Math.max(px * 3.5, Math.max(w, h) / 28)
      const spacing = tw + Math.max(distance * 0.6, px)
      const diagonal = Math.hypot(w, h)
      c.translate(w / 2, h / 2)
      c.rotate((angle / 180) * Math.PI)
      const nx = Math.ceil(diagonal / spacing / 2)
      const ny = Math.ceil(diagonal / distance / 2)
      for (let y = -ny; y <= ny; y++) {
        for (let x = -nx; x <= nx; x++) c.fillText(text, (x + (y % 2) * 0.5) * spacing, y * distance)
      }
    } else {
      const [u, v] = positions[position]
      const padX = Math.min(w, h) * 0.03 + tw / 2
      const padY = Math.min(w, h) * 0.03 + px * 0.65
      c.fillText(text, padX + (w - 2 * padX) * u, padY + (h - 2 * padY) * v)
    }
  }
  useEffect(() => {
    const canvas = preview.current!
    const c = canvas.getContext('2d')
    if (!c) return
    const scale = Math.min(1, 1400 / photo.width, 900 / photo.height)
    canvas.width = Math.max(1, Math.round(photo.width * scale))
    canvas.height = Math.max(1, Math.round(photo.height * scale))
    paint(c)
  }, [photo, text, opacity, color, size, position, angle])
  return (
    <>
      <div className="im-stage">
        <div
          className="im-mark"
          style={{ width: 'min(100%, ' + (280 * photo.width) / photo.height + 'px)' }}
        >
          <img src={photo.url} alt="水印预览" />
          <canvas ref={preview} />
        </div>
      </div>
      <div className="im-water-input">
        <label>
          水印文字
          <input
            placeholder="请输入水印内容"
            value={text}
            maxLength={80}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <label>
          颜色
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        </label>
        <label>
          位置
          <select value={position} onChange={(e) => setPosition(e.target.value)}>
            {Object.keys(positions).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid2">
        <label>
          相对字号 {size}%
          <input type="range" min="1" max="15" value={size} onChange={(e) => setSize(+e.target.value)} />
        </label>
        <label>
          不透明度 {opacity}%
          <input
            type="range"
            min="5"
            max="100"
            value={opacity}
            onChange={(e) => setOpacity(+e.target.value)}
          />
        </label>
        {position === '平铺' && (
          <label>
            倾斜角度 {angle}°
            <input
              type="range"
              min="-90"
              max="90"
              value={angle}
              onChange={(e) => setAngle(+e.target.value)}
            />
          </label>
        )}
      </div>
      <Export
        photo={photo}
        width={photo.width}
        height={photo.height}
        suffix="watermarked"
        disabled={!text.trim()}
        paint={(c, image) => {
          c.drawImage(image, 0, 0)
          paint(c)
        }}
      />
    </>
  )
}
