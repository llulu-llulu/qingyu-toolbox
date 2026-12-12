import { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, Copy, Download, ImagePlus } from 'lucide-react'
import { CopyButton, DropZone, copyText, download, toast } from '../../ui'
import { hexFromRgb, paletteFrom } from './colors'
import { Paint, pngBlob } from './controls'

type LocalPicture = { image: ImageBitmap; name: string }
const accepts = 'image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp'

function usePicture() {
  const [picture, setPicture] = useState<LocalPicture>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const ticket = useRef(0)
  useEffect(
    () => () => {
      ticket.current++
    },
    [],
  )
  useEffect(() => () => picture?.image.close(), [picture])

  async function open([file]: File[]) {
    if (!file) return
    const id = ++ticket.current
    setLoading(true)
    setError('')
    try {
      if (file.type && !accepts.split(',').includes(file.type)) {
        setError('请选择 PNG、JPEG、WebP、AVIF、GIF 或 BMP 图片。')
        return
      }
      const image = await createImageBitmap(file)
      if (id !== ticket.current) {
        image.close()
        return
      }
      setPicture({ image, name: file.name })
    } catch {
      if (id === ticket.current) setError('无法读取这张图片，请检查文件或更换图片后重试。')
    } finally {
      if (id === ticket.current) setLoading(false)
    }
  }
  const picker = picture ? (
    <div className="row">
      <span className="grow ds-filename" title={picture.name}>
        {picture.name}
      </span>
      <span className="muted">
        {picture.image.width} × {picture.image.height} px
      </span>
      <button onClick={() => setPicture(undefined)}>
        <ImagePlus size={16} />
        更换图片
      </button>
    </div>
  ) : (
    <div className="stack">
      <DropZone
        accept={accepts}
        title={loading ? '正在读取图片…' : '拖入图片或点击选择'}
        hint="支持 PNG、JPEG、WebP、AVIF、GIF、BMP，动图只读取首帧"
        onFiles={open}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
  return { picture, picker }
}

function canvas2d(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器无法创建画布')
  ctx.imageSmoothingQuality = 'high'
  return ctx
}

function scaledImage(image: ImageBitmap, limit: number) {
  const scale = Math.min(1, limit / Math.max(image.width, image.height))
  const ctx = canvas2d(
    Math.max(1, Math.round(image.width * scale)),
    Math.max(1, Math.round(image.height * scale)),
  )
  ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
  return ctx
}

function usePalette(pixels: Uint8ClampedArray | undefined, count: number) {
  type Colors = ReturnType<typeof paletteFrom>
  const [result, setResult] = useState<{ pixels: Uint8ClampedArray; count: number; colors: Colors }>()
  useEffect(() => {
    if (!pixels) {
      setResult(undefined)
      return
    }
    let worker: Worker | undefined
    const complete = (colors: Colors) => {
      worker?.terminate()
      setResult({ pixels, count, colors })
    }
    const fallback = () => complete(paletteFrom(pixels, count))
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('./palette.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }: MessageEvent<Colors>) => complete(data)
        worker.onerror = (event) => {
          event.preventDefault()
          fallback()
        }
        worker.postMessage({ pixels, count })
      } catch {
        fallback()
      }
    }, 60)
    return () => {
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [pixels, count])
  return result && result.pixels === pixels && result.count === count ? result.colors : undefined
}

function PixelPicker({ image, preview }: { image: ImageBitmap; preview: string }) {
  const [sample, setSample] = useState<{ x: number; y: number; hex: string }>()
  const centerX = Math.floor(image.width / 2),
    centerY = Math.floor(image.height / 2)
  const x = sample?.x ?? centerX,
    y = sample?.y ?? centerY
  const pick = (cx: number, cy: number) => {
    const x = Math.max(0, Math.min(image.width - 1, Math.floor(cx)))
    const y = Math.max(0, Math.min(image.height - 1, Math.floor(cy)))
    const ctx = canvas2d(1, 1)
    ctx.drawImage(image, x, y, 1, 1, 0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    const alpha = a === 255 ? '' : a.toString(16).toUpperCase().padStart(2, '0')
    setSample({ x, y, hex: hexFromRgb([r, g, b]) + alpha })
  }
  return (
    <div className="ds-field">
      <button
        className="ds-photo ds-checkers"
        aria-label="点击原图取色，方向键微调位置"
        onKeyDown={(event) => {
          const delta: Record<string, [number, number]> = {
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
          }
          const move = delta[event.key]
          if (!move) return
          event.preventDefault()
          pick(x + move[0], y + move[1])
        }}
        onClick={(event) => {
          if (!event.detail) return pick(x, y)
          const rect = event.currentTarget.querySelector('img')!.getBoundingClientRect()
          const scale = Math.min(rect.width / image.width, rect.height / image.height)
          const dx = event.clientX - rect.left - rect.width / 2
          const dy = event.clientY - rect.top - rect.height / 2
          if (Math.abs(dx) > (image.width * scale) / 2 || Math.abs(dy) > (image.height * scale) / 2) return
          pick(dx / scale + image.width / 2, dy / scale + image.height / 2)
        }}
      >
        <img src={preview} alt="原图预览" draggable={false} />
      </button>
      {sample ? (
        <div className="row" aria-live="polite">
          <span className="ds-chip" style={{ backgroundColor: sample.hex }} />
          <span className="mono">{sample.hex}</span>
          <span className="muted grow">
            ({sample.x}, {sample.y})
          </span>
          <CopyButton text={sample.hex} />
        </div>
      ) : (
        <p className="muted">点击原图取色，可用方向键微调位置。</p>
      )}
    </div>
  )
}

export function Palette() {
  const { picture, picker } = usePicture()
  const [count, setCount] = useState(6)
  const source = useMemo(() => {
    if (!picture) return
    const sample = scaledImage(picture.image, 192)
    const data = sample.getImageData(0, 0, sample.canvas.width, sample.canvas.height).data
    const preview = scaledImage(picture.image, 720).canvas.toDataURL()
    return { preview, data }
  }, [picture])
  const colors = usePalette(source?.data, count)
  const css =
    ':root {\n' +
    (colors ?? []).map(({ hex }, i) => '  --color-' + (i + 1) + ': ' + hex + ';').join('\n') +
    '\n}'
  return (
    <div className="stack">
      {picker}
      {source && picture && (
        <div className="grid2 ds-columns">
          <div className="stack">
            <PixelPicker image={picture.image} preview={source.preview} />
            <label>
              提取上限 · {count} 色
              <input
                type="range"
                value={count}
                min="2"
                max="10"
                aria-label="提取颜色数量"
                onChange={(event) => setCount(Number(event.target.value))}
              />
            </label>
            <p className="muted">色值和占比按采样估算，忽略全透明像素。点击色块即可复制色值。</p>
          </div>
          {!colors ? (
            <p className="muted" role="status">
              正在提取配色…
            </p>
          ) : colors.length ? (
            <div className="stack">
              <div className="ds-color-bar">
                {colors.map(({ hex, percent }, i) => (
                  <span key={i} style={{ flexGrow: percent, backgroundColor: hex }} />
                ))}
              </div>
              <div className="ds-color-list">
                {colors.map(({ hex, percent }, i) => (
                  <button key={i} onClick={() => copyText(hex)} aria-label={'复制色值 ' + hex}>
                    <span className="ds-chip" style={{ backgroundColor: hex }} />
                    <span className="mono grow">{hex}</span>
                    <span className="muted">{percent < 0.1 ? '<0.1' : percent.toFixed(1)}%</span>
                    <Copy size={15} />
                  </button>
                ))}
              </div>
              <button className="primary" onClick={() => copyText(css)}>
                <Copy size={16} />
                复制 CSS 变量
              </button>
            </div>
          ) : (
            <p className="error">图片没有可见像素，请换一张图片。</p>
          )}
        </div>
      )}
    </div>
  )
}

const iconFiles = [
  { size: 16, file: 'favicon-16x16.png' },
  { size: 32, file: 'favicon-32x32.png' },
  { size: 48, file: 'favicon-48x48.png' },
  { size: 180, file: 'apple-touch-icon.png' },
  { size: 192, file: 'icon-192x192.png' },
  { size: 512, file: 'icon-512x512.png' },
]
const iconTags = [
  ...iconFiles
    .filter(({ size }) => size <= 48)
    .map(
      ({ size, file }) =>
        '<link rel="icon" type="image/png" sizes="' + size + 'x' + size + '" href="/' + file + '">',
    ),
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
  '<link rel="manifest" href="/site.webmanifest">',
].join('\n')

function makeIcons(image: ImageBitmap, padding: number, background: string, cover: boolean) {
  const base = cover ? Math.min(image.width, image.height) : Math.max(image.width, image.height)
  return iconFiles.map(({ size, file }) => {
    const ctx = canvas2d(size, size)
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, size, size)
    }
    const inset = Math.round((size * padding) / 100)
    const edge = size - inset * 2
    const scale = edge / base
    const w = image.width * scale,
      h = image.height * scale
    ctx.rect(inset, inset, edge, edge)
    ctx.clip()
    ctx.drawImage(image, (size - w) / 2, (size - h) / 2, w, h)
    return { file, size, canvas: ctx.canvas, url: size <= 180 ? ctx.canvas.toDataURL() : '' }
  })
}

export function Favicon() {
  const { picture, picker } = usePicture()
  const [padding, setPadding] = useState(0)
  const [cover, setCover] = useState(false)
  const [transparent, setTransparent] = useState(true)
  const [bg, setBg] = useState('#FFFFFF')
  const [saving, setSaving] = useState(false)

  const icons = useMemo(
    () => (picture ? makeIcons(picture.image, padding, transparent ? '' : bg, cover) : []),
    [picture, padding, transparent, bg, cover],
  )

  async function save(single?: (typeof icons)[number]) {
    try {
      setSaving(true)
      if (single) {
        download(await pngBlob(single.canvas), single.file)
        return
      }
      const { zipSync, strToU8 } = await import('fflate')
      const entries: Record<string, Uint8Array> = {}
      await Promise.all(
        icons.map(async ({ canvas, file }) => {
          const blob = await pngBlob(canvas)
          entries[file] = new Uint8Array(await blob.arrayBuffer())
        }),
      )
      entries['site.webmanifest'] = strToU8(
        JSON.stringify(
          {
            icons: iconFiles
              .filter(({ size }) => size >= 192)
              .map(({ size, file }) => ({
                src: file,
                sizes: size + 'x' + size,
                type: 'image/png',
              })),
          },
          null,
          2,
        ),
      )
      entries['links.html'] = strToU8(iconTags)
      const data = zipSync(entries, { level: 0 })
      download(new Blob([new Uint8Array(data)], { type: 'application/zip' }), 'site-icons.zip')
    } catch {
      toast('图标生成失败，请换一张图片后重试', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack">
      {picker}
      {picture && (
        <>
          <div className="grid2 ds-columns">
            <div className="stack">
              <label>
                图片适配
                <select
                  value={cover ? 'cover' : 'contain'}
                  onChange={(event) => setCover(event.target.value === 'cover')}
                >
                  <option value="contain">完整显示</option>
                  <option value="cover">居中裁切</option>
                </select>
              </label>
              <label>
                内边距 · {padding}%
                <input
                  aria-label="内边距"
                  type="range"
                  min="0"
                  max="35"
                  value={padding}
                  onChange={(event) => setPadding(Number(event.target.value))}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={transparent}
                  onChange={(event) => setTransparent(event.target.checked)}
                />
                透明背景
              </label>
              {!transparent && <Paint label="背景色" value={bg} change={setBg} />}
            </div>
            <div className="ds-icons ds-checkers">
              {icons
                .filter((icon) => icon.url)
                .map((icon) => (
                  <img
                    alt={icon.size + ' px 图标预览'}
                    src={icon.url}
                    key={icon.file}
                    width={icon.size}
                    height={icon.size}
                  />
                ))}
            </div>
          </div>
          <div className="row">
            <h3 className="grow">单独下载 PNG</h3>
            <button className="primary" disabled={saving} onClick={() => save()}>
              <Archive size={16} />
              {saving ? '生成中…' : '打包下载 ZIP'}
            </button>
          </div>
          <div className="ds-icon-downloads">
            {icons.map((icon) => (
              <button key={icon.file} disabled={saving} onClick={() => save(icon)}>
                <Download size={15} />
                {icon.size} px
              </button>
            ))}
          </div>
          <div className="panel ds-field">
            <div className="row">
              <span className="grow">HTML 引用代码</span>
              <CopyButton text={iconTags} />
            </div>
            <p className="muted">
              将压缩包中的图标与 site.webmanifest 放在网站根目录。把 links.html 的内容加入页面的
              &lt;head&gt; 中。已有清单时可合并 icons 数组。
            </p>
          </div>
        </>
      )}
    </div>
  )
}
