import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Columns2, Download, Rows2, X } from 'lucide-react'
import { download, DropZone } from '../../ui'
import { accepted, encode, message, Picker, readPhoto, support, type Photo } from './shared'
import './stitch.css'

type Tile = Pick<Photo, 'file' | 'width' | 'height'> & { thumb: string }

// Keep only small previews and original Files between exports.
async function prepare(file: File): Promise<Tile> {
  const photo = await readPhoto(file)
  const { width, height } = photo
  const ratio = Math.min(1, 800 / Math.max(width, height))
  try {
    const w = Math.max(1, Math.round(width * ratio))
    const h = Math.max(1, Math.round(height * ratio))
    const small = await encode(photo, 'png', 1, w, h)
    return { file: photo.file, width, height, thumb: URL.createObjectURL(small) }
  } finally {
    URL.revokeObjectURL(photo.url)
  }
}

// The preview and PNG share the same integer coordinates, including gaps.
function compose(tiles: Tile[], vertical: boolean, uniform: boolean, gap: number) {
  const cross = (tile: Tile) => (vertical ? tile.width : tile.height)
  const shortest = Math.min(...tiles.map(cross))
  function measure(scale: number) {
    let cursor = 0
    const boxes = tiles.map((tile) => {
      const ratio = scale * (uniform ? shortest / cross(tile) : 1)
      const w = Math.max(1, Math.round(tile.width * ratio))
      const h = Math.max(1, Math.round(tile.height * ratio))
      const offset = cursor
      cursor += (vertical ? h : w) + gap
      return { w, h, offset, tile }
    })
    const width = vertical ? Math.max(...boxes.map((box) => box.w)) : cursor - gap
    const height = vertical ? cursor - gap : Math.max(...boxes.map((box) => box.h))
    const frames = boxes.map(({ tile, w, h, offset }) => ({
      tile,
      w,
      h,
      x: vertical ? Math.floor((width - w) / 2) : offset,
      y: vertical ? offset : Math.floor((height - h) / 2),
    }))
    return { width, height, frames, scaled: scale < 1 }
  }
  const fits = (size: ReturnType<typeof measure>) =>
    size.width <= 16384 && size.height <= 16384 && size.width * size.height <= 16_000_000
  const original = measure(1)
  if (fits(original)) return original
  // Scale only the images so spacing stays in output pixels.
  let low = 0,
    high = 1
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    if (fits(measure(mid))) low = mid
    else high = mid
  }
  return measure(low)
}

async function render(layout: ReturnType<typeof compose>, background: string, signal: AbortSignal) {
  const canvas = document.createElement('canvas')
  canvas.width = layout.width
  canvas.height = layout.height
  try {
    const c = canvas.getContext('2d')
    if (!c) throw new Error('浏览器可用内存不足，请减少图片数量')
    if (background) {
      c.fillStyle = background
      c.fillRect(0, 0, layout.width, layout.height)
    }
    c.imageSmoothingQuality = 'high'
    for (const { tile, w, h, x, y } of layout.frames) {
      signal.throwIfAborted()
      const source = new Image()
      source.src = URL.createObjectURL(tile.file)
      try {
        await source.decode()
        c.drawImage(source, x, y, w, h)
      } finally {
        URL.revokeObjectURL(source.src)
        source.removeAttribute('src')
      }
    }
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    signal.throwIfAborted()
    if (!png) throw new Error('导出失败，请减少图片数量后重试')
    download(png, 'stitched.png')
  } finally {
    canvas.width = canvas.height = 0
  }
}

export function Stitch() {
  const [tiles, setTiles] = useState<Tile[]>([])
  const [vertical, setVertical] = useState(true)
  const [uniform, setUniform] = useState(false)
  const [gap, setGap] = useState(0)
  const [color, setColor] = useState('#ffffff')
  const [transparent, setTransparent] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const owned = useRef(new Set<string>())
  const active = useRef<AbortController | null>(null)
  const layout = tiles.length > 1 ? compose(tiles, vertical, uniform, gap) : null
  const busy = !!status
  const background = transparent ? '' : color

  useEffect(() => {
    const urls = owned.current
    return () => {
      active.current?.abort()
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  async function add(files: File[]) {
    if (busy) return
    const bytes = [...tiles.map((tile) => tile.file), ...files].reduce((n, file) => n + file.size, 0)
    if (tiles.length + files.length > 12 || bytes > 120 * 1048576) {
      setError('最多拼接 12 张图片，文件合计不超过 120 MB')
      return
    }
    const job = (active.current = new AbortController())
    const next = [...tiles]
    const skipped = []
    setError('')
    for (const [index, file] of files.entries()) {
      setStatus('正在读取图片 ' + (index + 1) + '/' + files.length + '…')
      try {
        const tile = await prepare(file)
        if (job.signal.aborted) return URL.revokeObjectURL(tile.thumb)
        owned.current.add(tile.thumb)
        next.push(tile)
      } catch (e) {
        if (job.signal.aborted) return
        skipped.push(file.name + ' · ' + message(e))
      }
    }
    setTiles(next)
    setError(skipped.join('，'))
    setStatus('')
  }
  function move(index: number, direction: number) {
    const next = [...tiles]
    const [tile] = next.splice(index, 1)
    next.splice(index + direction, 0, tile)
    setTiles(next)
  }
  function remove(tile?: Tile) {
    owned.current.forEach((url) => {
      if (!tile || url === tile.thumb) {
        URL.revokeObjectURL(url)
        owned.current.delete(url)
      }
    })
    setTiles(tile ? tiles.filter((item) => item !== tile) : [])
    setError('')
  }
  async function save() {
    if (!layout || busy) return
    const job = (active.current = new AbortController())
    setStatus('正在生成 PNG…')
    setError('')
    try {
      await render(layout, background, job.signal)
    } catch (e) {
      if (!job.signal.aborted) setError(message(e))
    } finally {
      if (!job.signal.aborted) setStatus('')
    }
  }

  return (
    <div className="stack">
      {!tiles.length && !busy && (
        <DropZone
          accept={accepted}
          multiple
          onFiles={add}
          title="选择或拖入 2–12 张图片"
          hint={support + ' · 单张不超过 40 MB'}
        />
      )}
      {tiles.length > 0 && (
        <>
          <div className="row">
            <strong className="grow">已选 {tiles.length} 张</strong>
            {!busy && tiles.length < 12 && <Picker multiple label="添加图片" onFiles={add} />}
            <button className="ghost" disabled={busy} onClick={() => remove()}>
              清空
            </button>
          </div>
          <div className="im-stitch-list">
            {tiles.map((tile, index) => (
              <div className="im-stitch-tile" key={tile.thumb}>
                <img src={tile.thumb} alt="" />
                <div>
                  <strong title={tile.file.name}>{tile.file.name}</strong>
                  <p className="muted">
                    {tile.width} × {tile.height}
                  </p>
                </div>
                <button
                  className="ghost"
                  disabled={busy || index === 0}
                  title="上移"
                  aria-label={'上移 ' + tile.file.name}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  className="ghost"
                  disabled={busy || index === tiles.length - 1}
                  title="下移"
                  aria-label={'下移 ' + tile.file.name}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  className="ghost"
                  disabled={busy}
                  title="移除"
                  aria-label={'移除 ' + tile.file.name}
                  onClick={() => remove(tile)}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
          {tiles.length === 1 && <p className="muted">再添加一张图片，即可预览拼接结果。</p>}
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {status && <p role="status">{status}</p>}
      <div className="row im-presets">
        <button aria-pressed={vertical} disabled={busy} onClick={() => setVertical(true)}>
          <Rows2 size={16} />
          纵向拼接
        </button>
        <button aria-pressed={!vertical} disabled={busy} onClick={() => setVertical(false)}>
          <Columns2 size={16} />
          横向拼接
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={uniform}
            disabled={busy}
            onChange={(e) => setUniform(e.target.checked)}
          />
          {vertical ? '等比缩放至相同宽度' : '等比缩放至相同高度'}
        </label>
      </div>
      <div className="row">
        <label className="im-stitch-gap">
          间距 {gap} px
          <input
            type="range"
            min="0"
            max="200"
            disabled={busy}
            value={gap}
            aria-label="图片间距"
            onChange={(e) => setGap(+e.target.value)}
          />
        </label>
        <label className="check">
          背景色
          <input
            type="color"
            disabled={busy || transparent}
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={transparent}
            disabled={busy}
            onChange={(e) => setTransparent(e.target.checked)}
          />
          透明背景
        </label>
      </div>
      {layout && (
        <>
          <div className="im-stage">
            <div
              className="im-stitch-preview"
              role="img"
              aria-label="拼接预览"
              style={{
                backgroundColor: background || 'transparent',
                width: 'min(100%, ' + (300 * layout.width) / layout.height + 'px)',
                aspectRatio: layout.width + '/' + layout.height,
              }}
            >
              {layout.frames.map(({ tile, x, y, w, h }) => (
                <img
                  key={tile.thumb}
                  src={tile.thumb}
                  alt=""
                  style={{
                    left: (x / layout.width) * 100 + '%',
                    top: (y / layout.height) * 100 + '%',
                    width: (w / layout.width) * 100 + '%',
                    height: (h / layout.height) * 100 + '%',
                  }}
                />
              ))}
            </div>
          </div>
          <div className="row">
            <strong className="grow">
              {layout.width} × {layout.height} px
            </strong>
            <button className="primary" disabled={busy} onClick={save}>
              <Download size={16} />
              下载 PNG
            </button>
          </div>
          {layout.scaled && (
            <p className="muted">已等比缩小图片，确保单边不超过 16384 px，总像素不超过 1600 万。</p>
          )}
        </>
      )}
      <p className="muted">图片默认居中对齐。动图只保留首帧。</p>
    </div>
  )
}
