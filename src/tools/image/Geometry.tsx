import { useRef, useState, type PointerEvent } from 'react'
import { boundsError, clamp, Export, valid, type Photo } from './shared'

export function Resize({ photo }: { photo: Photo }) {
  const [locked, setLocked] = useState(true)
  const [width, setWidth] = useState(String(photo.width))
  const [height, setHeight] = useState(String(photo.height))
  const ratio = photo.width / photo.height
  const validSize = valid(+width, +height)
  function updateWidth(w: string) {
    setWidth(w)
    if (locked && +w > 0) setHeight(String(Math.max(1, Math.round(+w / ratio))))
  }
  function updateHeight(h: string) {
    setHeight(h)
    if (locked && +h > 0) setWidth(String(Math.max(1, Math.round(+h * ratio))))
  }
  function scale(percent: number) {
    setWidth(String(Math.max(1, Math.round((photo.width * percent) / 100))))
    setHeight(String(Math.max(1, Math.round((photo.height * percent) / 100))))
  }
  return (
    <>
      <div className="im-stage">
        <div style={{ width: validSize ? 'min(100%, ' + (280 * +width) / +height + 'px)' : '100%' }}>
          <img
            src={photo.url}
            alt="尺寸预览"
            style={{
              display: 'block',
              width: '100%',
              maxHeight: 280,
              aspectRatio: validSize ? width + '/' + height : 'auto',
              objectFit: validSize ? 'fill' : 'contain',
            }}
          />
        </div>
      </div>
      <div className="grid2">
        <label>
          宽度（px）
          <input
            type="number"
            min="1"
            max="16384"
            value={width}
            onChange={(e) => updateWidth(e.target.value)}
          />
        </label>
        <label>
          高度（px）
          <input
            type="number"
            min="1"
            max="16384"
            value={height}
            onChange={(e) => updateHeight(e.target.value)}
          />
        </label>
      </div>
      <div className="row">
        <label className="check grow">
          <input
            type="checkbox"
            checked={locked}
            onChange={(e) => {
              setLocked(e.target.checked)
              if (e.target.checked && +width > 0) setHeight(String(Math.max(1, Math.round(+width / ratio))))
            }}
          />
          锁定原始比例
        </label>
        {[25, 50, 75, 100].map((n) => (
          <button key={n} onClick={() => scale(n)}>
            {n}%
          </button>
        ))}
      </div>
      {!validSize && (
        <p className="error" role="alert">
          {boundsError}
        </p>
      )}
      <Export photo={photo} width={+width} height={+height} suffix="resized" />
    </>
  )
}

const presets = { 自由: 0, '1:1': 1, '4:3': 4 / 3, '3:4': 3 / 4, '16:9': 16 / 9, '9:16': 9 / 16 }
type Corner = 'nw' | 'ne' | 'sw' | 'se'
type Rect = { x: number; y: number; w: number; h: number }
type Drag = { id: number; box: Rect; mode: Corner | 'move' | 'draw'; x: number; y: number }

export function Crop({ photo }: { photo: Photo }) {
  const { width: W, height: H } = photo
  const [ratio, setRatio] = useState(0)
  const [rect, setRect] = useState<Rect>(() => {
    const x = Math.floor(W / 10),
      y = Math.floor(H / 10)
    return { x, y, w: W - 2 * x, h: H - 2 * y }
  })
  const drag = useRef<Drag | null>(null)
  function preset(next: number) {
    setRatio(next)
    if (next) {
      const w = Math.max(1, Math.round(Math.min(W, H * next)))
      const h = Math.max(1, Math.round(Math.min(H, W / next)))
      setRect({ x: Math.floor((W - w) / 2), y: Math.floor((H - h) / 2), w, h })
    }
  }
  function at(e: PointerEvent<HTMLDivElement>) {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.round(clamp((e.clientX - left) / width, 0, 1) * W),
      y: Math.round(clamp((e.clientY - top) / height, 0, 1) * H),
    }
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (drag.current || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    const mode = (e.target as HTMLElement).dataset.mode as Drag['mode'] | undefined
    drag.current = { id: e.pointerId, mode: mode || 'draw', box: rect, ...at(e) }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const { x, y } = at(e)
    const { box: b, mode } = d
    if (mode === 'move') {
      setRect({ ...b, x: clamp(b.x + x - d.x, 0, W - b.w), y: clamp(b.y + y - d.y, 0, H - b.h) })
      return
    }
    const left = mode === 'draw' ? x < d.x : mode.endsWith('w')
    const up = mode === 'draw' ? y < d.y : mode.startsWith('n')
    const ax = mode === 'draw' ? d.x : left ? b.x + b.w : b.x
    const ay = mode === 'draw' ? d.y : up ? b.y + b.h : b.y
    const boundW = left ? ax : W - ax
    const boundH = up ? ay : H - ay
    if (!boundW || !boundH) return
    let w = Math.max(1, left ? ax - x : x - ax)
    let h = Math.max(1, up ? ay - y : y - ay)
    if (ratio) {
      const adjustedH = Math.min(boundW / ratio, boundH, Math.max(w / ratio, h))
      h = Math.max(1, Math.round(adjustedH))
      w = Math.max(1, Math.round(adjustedH * ratio))
    }
    setRect({ x: left ? ax - w : ax, y: up ? ay - h : ay, w, h })
  }
  return (
    <>
      <div className="row im-presets">
        {Object.entries(presets).map(([label, value]) => (
          <button key={label} aria-pressed={ratio === value} onClick={() => preset(value)}>
            {label}
          </button>
        ))}
        <button
          className="ghost"
          onClick={() => {
            setRatio(0)
            setRect({ x: 0, y: 0, w: W, h: H })
          }}
        >
          重置
        </button>
      </div>
      <div className="im-stage">
        <div
          className="im-crop"
          tabIndex={0}
          role="group"
          aria-label="图片裁剪区域，使用方向键微调位置"
          style={{ width: 'min(100%, ' + (340 * W) / H + 'px)' }}
          onPointerDown={start}
          onPointerMove={move}
          onLostPointerCapture={(e) => {
            if (drag.current?.id === e.pointerId) drag.current = null
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 10 : 1
            const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
            const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
            if (!(dx || dy)) return
            e.preventDefault()
            setRect({ ...rect, x: clamp(rect.x + dx, 0, W - rect.w), y: clamp(rect.y + dy, 0, H - rect.h) })
          }}
        >
          <img src={photo.url} alt="裁剪预览" draggable={false} />
          <div
            data-mode="move"
            className="im-selection"
            style={{
              left: (rect.x / W) * 100 + '%',
              top: (rect.y / H) * 100 + '%',
              width: (rect.w / W) * 100 + '%',
              height: (rect.h / H) * 100 + '%',
            }}
          >
            {['nw', 'sw', 'ne', 'se'].map((key) => (
              <i key={key} data-mode={key} />
            ))}
          </div>
        </div>
      </div>
      <div className="row">
        <strong>
          {rect.w} × {rect.h} px
        </strong>
        <span className="muted">拖动选框移动，拖动四角缩放。方向键可微调位置。</span>
      </div>
      <Export
        photo={photo}
        width={rect.w}
        height={rect.h}
        suffix="cropped"
        paint={(c, image) => c.drawImage(image, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h)}
      />
    </>
  )
}
