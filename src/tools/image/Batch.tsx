import { useEffect, useRef, useState } from 'react'
import { Archive, Download, MoveHorizontal, X } from 'lucide-react'
import { download, DropZone } from '../../ui'
import {
  accepted,
  encode,
  ext,
  message,
  OutputFormat,
  Picker,
  readPhoto,
  size,
  stem,
  support,
  type Format,
  type Photo,
} from './shared'

type Result = { blob: Blob; url: string; name: string }
type Entry = Photo & { output?: Result; error?: string }

function makeWorker() {
  if (!('OffscreenCanvas' in window) || !('createImageBitmap' in window)) return
  try {
    return new Worker(new URL('./raster.worker.ts', import.meta.url), { type: 'module' })
  } catch {
    return
  }
}

function Compare({ photo, compress }: { photo: Entry; compress: boolean }) {
  const [split, setSplit] = useState(50)
  const output = photo.output
  const delta = output ? (1 - output.blob.size / photo.file.size) * 100 : 0
  return (
    <>
      <div className="im-stage">
        <div
          className="im-compare"
          style={{ width: 'min(100%, ' + (290 * photo.width) / photo.height + 'px)' }}
        >
          <img className="im-original" src={photo.url} alt="处理前" />
          {output && (
            <>
              <img
                className="im-after"
                src={output.url}
                alt="处理后"
                style={{ clipPath: 'inset(0 0 0 ' + split + '%)' }}
              />
              <div className="im-split" style={{ left: split + '%' }}>
                <MoveHorizontal size={26} />
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={split}
                aria-label="左右拖动对比图片"
                onChange={(e) => setSplit(+e.target.value)}
              />
            </>
          )}
        </div>
      </div>
      <div className="row">
        <div className="grow">
          <strong>
            原图 {size(photo.file.size)}
            {output && ' → ' + (compress ? '压缩后 ' : '转换后 ') + size(output.blob.size)}
          </strong>
          {output && (
            <span className="im-delta" style={{ color: delta >= 0 ? 'var(--success)' : 'var(--muted)' }}>
              {delta >= 0 ? '减小 ' : '增大 '}
              {Math.abs(delta).toFixed(1)}%
            </span>
          )}
          <p className="muted">
            {photo.width} × {photo.height} px{output && ' · 拖动分隔线对比效果'}
          </p>
        </div>
        {photo.error ? (
          <p role="alert" className="error">
            {photo.error}
          </p>
        ) : (
          <button
            className="primary"
            disabled={!output}
            onClick={() => output && download(output.blob, output.name)}
          >
            <Download size={16} />
            {output ? '下载图片' : '处理中…'}
          </button>
        )}
      </div>
    </>
  )
}

export function Batch({ compress = false }: { compress?: boolean }) {
  const [format, setFormat] = useState<Format>(compress ? 'webp' : 'png')
  const [quality, setQuality] = useState(compress ? 80 : 92)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [results, setResults] = useState<Record<string, Pick<Entry, 'output' | 'error'>>>({})
  const [selected, select] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const owned = useRef(new Set<string>())
  const reads = useRef(0)
  useEffect(
    () => () => {
      reads.current++
      owned.current.forEach((url) => URL.revokeObjectURL(url))
      owned.current.clear()
    },
    [],
  )
  async function add(files: File[]) {
    if (loading || saving) return
    if (
      photos.length + files.length > 12 ||
      [...photos.map((p) => p.file), ...files].reduce((n, f) => n + f.size, 0) > 120 * 1048576
    ) {
      setError('一次最多处理 12 张图片，合计不超过 120 MB')
      return
    }
    setLoading(true)
    const token = ++reads.current
    const next: Photo[] = []
    const failed: string[] = []
    let totalPixels = photos.reduce((n, p) => n + p.width * p.height, 0)
    for (const file of files) {
      try {
        const p = await readPhoto(file)
        if (reads.current !== token) return URL.revokeObjectURL(p.url)
        if (totalPixels + p.width * p.height > 80e6) {
          URL.revokeObjectURL(p.url)
          throw new Error('本批图片总像素超过 8000 万，请分批处理')
        }
        totalPixels += p.width * p.height
        owned.current.add(p.url)
        next.push(p)
      } catch (e) {
        failed.push(file.name + ' · ' + message(e))
      }
      if (reads.current !== token) return
    }
    if (next.length) {
      setPhotos((old) => [...old, ...next])
      select(next[0].url)
    }
    setError(failed.join('，'))
    setLoading(false)
  }
  function remove(url?: string) {
    owned.current.forEach((value) => {
      if (url && value !== url) return
      URL.revokeObjectURL(value)
      owned.current.delete(value)
    })
    setPhotos((list) => list.filter((p) => url && p.url !== url))
    setError('')
  }
  useEffect(() => {
    let stopped = false
    let worker: Worker | undefined
    const urls: string[] = []
    setResults({})
    const timer = window.setTimeout(async () => {
      if (!photos.length) return
      worker = makeWorker()
      for (const p of photos) {
        try {
          const encoded =
            worker &&
            (await new Promise<Blob | null>((resolve) => {
              const activeWorker = worker!
              activeWorker.onmessage = (e) => resolve(e.data)
              activeWorker.onerror = () => {
                worker?.terminate()
                worker = undefined
                resolve(null)
              }
              activeWorker.postMessage({ file: p.file, format, quality: quality / 100 })
            }))
          if (stopped) return
          const blob = encoded ?? (await encode(p, format, quality / 100))
          if (stopped) return
          const url = URL.createObjectURL(blob)
          urls.push(url)
          const name = stem(p) + (compress ? '-compressed.' : '.') + ext(format)
          setResults((prev) => ({ ...prev, [p.url]: { output: { blob, url, name } } }))
        } catch (e) {
          if (stopped) return
          setResults((prev) => ({ ...prev, [p.url]: { error: message(e) } }))
        }
      }
      worker?.terminate()
    }, 180)
    return () => {
      stopped = true
      worker?.terminate()
      clearTimeout(timer)
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [photos, format, quality, compress])
  const entries = photos.map((p) => ({ ...p, ...results[p.url] }))
  const active = entries.find((p) => p.url === selected) ?? entries[0]
  const count = entries.filter((p) => p.output).length
  async function archive() {
    setSaving(true)
    try {
      const { zipSync } = await import('fflate')
      const items: Record<string, Uint8Array> = {}
      for (const [i, { output }] of entries.entries()) {
        if (output) items[i + 1 + '-' + output.name] = new Uint8Array(await output.blob.arrayBuffer())
      }
      const zip = zipSync(items, { level: 0 })
      download(new Blob([zip as BlobPart], { type: 'application/zip' }), 'images.zip')
    } catch {
      setError('打包失败，请分别下载图片')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="stack">
      {!active && !loading && (
        <DropZone
          multiple
          onFiles={add}
          accept={accepted}
          title="点击选择或拖入多张图片"
          hint={support + ' · 最多 12 张，每张不超过 40 MB'}
        />
      )}
      {error && (
        <p role="alert" className="error im-error">
          {error}
        </p>
      )}
      {loading && <p role="status">正在读取图片…</p>}
      <div className="grid2">
        <OutputFormat value={format} change={setFormat} compress={compress} />
        {format !== 'png' ? (
          <label>
            图片质量 {quality}%
            <input
              aria-label="图片质量"
              type="range"
              min="1"
              max="100"
              value={quality}
              onChange={(e) => setQuality(+e.target.value)}
            />
          </label>
        ) : (
          <p className="muted im-note">PNG 使用无损编码，适合透明背景和图标。</p>
        )}
      </div>
      {active && <Compare photo={active} compress={compress} />}
      {active && (
        <>
          <div className="im-files">
            {entries.map((p) => (
              <div key={p.url} className="row">
                <button
                  className="grow ghost im-file"
                  aria-pressed={active.url === p.url}
                  onClick={() => select(p.url)}
                >
                  <img src={p.url} alt="" />
                  <span className="grow">{p.file.name}</span>
                  <span className="muted">
                    {p.output ? size(p.output.blob.size) : p.error ? '失败' : '处理中'}
                  </span>
                </button>
                <button
                  className="ghost"
                  disabled={loading || saving}
                  aria-label={'移除 ' + p.file.name}
                  onClick={() => remove(p.url)}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
          <div className="row">
            {!loading && !saving && photos.length < 12 && (
              <Picker label="添加图片" multiple onFiles={add} />
            )}
            <button className="ghost" disabled={loading || saving} onClick={() => remove()}>
              清空
            </button>
            {entries.length > 1 && (
              <button
                className="primary"
                disabled={loading || saving || count !== entries.length}
                onClick={archive}
              >
                <Archive size={16} />
                {saving ? '打包中…' : '下载全部 ZIP（' + count + '/' + entries.length + '）'}
              </button>
            )}
          </div>
        </>
      )}
      <p className="muted">
        {format === 'jpeg' && 'JPEG 透明区域将填充为白色。'}动图只保留首帧，导出时移除原图的 EXIF 元数据。
      </p>
    </div>
  )
}
