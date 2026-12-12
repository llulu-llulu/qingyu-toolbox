import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Download, ImagePlus, X } from 'lucide-react'
import { download, DropZone, useImagePaste } from '../../ui'

export const formats = { webp: 'WebP', jpeg: 'JPEG', png: 'PNG' }
export type Format = keyof typeof formats
export type Photo = {
  file: File
  url: string
  width: number
  height: number
  type: string
}
export type Paint = (c: CanvasRenderingContext2D, image: HTMLImageElement) => void
export const accepted = 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp'
export const support = 'JPG、PNG、WebP、GIF、AVIF、BMP'
export const message = (error: unknown) => (error instanceof Error ? error.message : '图片处理失败，请重试')
export const stem = (photo: Photo) =>
  photo.file.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_') || 'image'
export const ext = (format: string) => (format === 'jpeg' ? 'jpg' : format)
export const size = (n: number) =>
  n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'
export const valid = (w: number, h: number) =>
  [w, h].every((n) => Number.isInteger(n) && n > 0 && n <= 16384) && w * h <= 40e6
export const boundsError = '宽高需为 1–16384 之间的整数，总像素不超过 4000 万'
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))

// Check signatures even for raw Base64 and files with a missing or misleading MIME type.
export async function detect(blob: Blob) {
  const bytes = new Uint8Array(await blob.slice(0, 32).arrayBuffer())
  const head = String.fromCharCode(...bytes)
  if (head.startsWith('\x89PNG\r\n\x1a\n')) return 'png'
  if (head.startsWith('\xff\xd8\xff')) return 'jpeg'
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'webp'
  if (/^GIF8[79]a/.test(head)) return 'gif'
  if (head.startsWith('BM')) return 'bmp'
  if (head.slice(4, 8) === 'ftyp' && /avif|avis/.test(head)) return 'avif'
  throw new Error('无法识别图片，请选择有效的 ' + support + ' 图片')
}

async function decode(url: string) {
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch {
    throw new Error('图片已损坏或浏览器不支持该格式')
  }
  return image
}

export async function readPhoto(input: File): Promise<Photo> {
  if (input.size > 40 * 1048576) throw new Error('单张图片请勿超过 40 MB')
  const type = await detect(input)
  const file =
    input.type === 'image/' + type ? input : new File([input], input.name, { type: 'image/' + type })
  const url = URL.createObjectURL(file)
  try {
    const image = await decode(url)
    const { naturalWidth: width, naturalHeight: height } = image
    if (!valid(width, height)) throw new Error(boundsError)
    return { file, url, width, height, type }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

export async function encode(
  photo: Photo,
  format: Format,
  quality: number,
  w = photo.width,
  h = photo.height,
  paint?: Paint,
) {
  if (!valid(w, h)) throw new Error(boundsError)
  const image = await decode(photo.url)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  try {
    const c = canvas.getContext('2d')
    if (!c) throw new Error('浏览器可用内存不足，请换用尺寸较小的图片')
    if (format === 'jpeg') {
      c.fillStyle = '#fff'
      c.fillRect(0, 0, w, h)
    }
    c.imageSmoothingQuality = 'high'
    if (paint) paint(c, image)
    else c.drawImage(image, 0, 0, w, h)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/' + format, quality),
    )
    if (!blob || blob.type !== 'image/' + format) throw new Error('导出失败，请换用其他格式或缩小图片')
    return blob
  } finally {
    canvas.width = canvas.height = 0
  }
}

// Own each URL until replacement or unmount. File reads may finish out of order.
export function usePhoto() {
  const [photo, setPhoto] = useState<Photo>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ticket = useRef(0)
  const current = useRef<Photo | undefined>(undefined)
  function clear() {
    ticket.current++
    if (current.current) URL.revokeObjectURL(current.current.url)
    current.current = undefined
    setPhoto(undefined)
    setBusy(false)
    setError('')
  }
  useEffect(
    () => () => {
      ticket.current++
      if (current.current) URL.revokeObjectURL(current.current.url)
    },
    [],
  )
  async function load(file: File) {
    clear()
    const id = ticket.current
    setBusy(true)
    try {
      const image = await readPhoto(file)
      if (id !== ticket.current) return URL.revokeObjectURL(image.url)
      current.current = image
      setPhoto(image)
    } catch (e) {
      if (id === ticket.current) setError(message(e))
    } finally {
      if (id === ticket.current) setBusy(false)
    }
  }
  return { photo, busy, error, load, clear }
}

export function Picker({
  onFiles,
  multiple,
  label,
}: {
  onFiles: (files: File[]) => void
  multiple?: boolean
  label: string
}) {
  useImagePaste(!!multiple, true, onFiles)
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        hidden
        style={{ display: 'none' }}
        ref={ref}
        type="file"
        accept={accepted}
        multiple={multiple}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          if (files.length) onFiles(files)
          e.target.value = ''
        }}
      />
      <button onClick={() => ref.current?.click()}>
        <ImagePlus size={16} />
        {label}
      </button>
    </>
  )
}

export function Single({ children }: { children: (photo: Photo) => ReactNode }) {
  const { photo, busy, error, load, clear } = usePhoto()
  const onFiles = (files: File[]) => files[0] && load(files[0])
  return (
    <div className="stack">
      {photo ? (
        <>
          <div className="row">
            <div className="grow im-filename">
              <strong>{photo.file.name}</strong>
              <p className="muted">
                {photo.width} × {photo.height} px · {size(photo.file.size)}
              </p>
            </div>
            <Picker onFiles={onFiles} label="更换图片" />
            <button aria-label="移除图片" title="移除图片" onClick={clear}>
              <X size={16} />
            </button>
          </div>
          <div className="stack" key={photo.url}>
            {children(photo)}
          </div>
        </>
      ) : busy ? (
        <p role="status">正在读取图片…</p>
      ) : (
        <DropZone
          accept={accepted}
          onFiles={onFiles}
          title="点击选择或拖入图片"
          hint={support + ' · 单张不超过 40 MB'}
        />
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  )
}

export function OutputFormat({
  value,
  change,
  compress = false,
}: {
  value: Format
  change: (value: Format) => void
  compress?: boolean
}) {
  return (
    <label>
      输出格式
      <select value={value} onChange={(e) => change(e.target.value as Format)}>
        {Object.entries(formats).map(([key, label]) =>
          compress && key === 'png' ? null : (
            <option key={key} value={key}>
              {label}
            </option>
          ),
        )}
      </select>
    </label>
  )
}

export function Export({
  photo,
  width,
  height,
  paint,
  suffix,
  disabled,
}: {
  photo: Photo
  width: number
  height: number
  paint?: Paint
  suffix: string
  disabled?: boolean
}) {
  const [format, setFormat] = useState<Format>(
    photo.type === 'webp' || photo.type === 'jpeg' ? photo.type : 'png',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    setBusy(true)
    setError('')
    try {
      const result = await encode(photo, format, 0.95, width, height, paint)
      download(result, stem(photo) + '-' + suffix + '.' + ext(format))
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="im-export row">
        <OutputFormat value={format} change={setFormat} />
        <span className="grow muted">{format === 'jpeg' && '透明区域填充为白色。'}动图只保留首帧。</span>
        <button className="primary" disabled={disabled || busy || !valid(width, height)} onClick={save}>
          <Download size={16} />
          {busy ? '正在生成…' : '下载图片'}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
