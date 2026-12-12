import { useEffect, useState } from 'react'
import { LoaderCircle, RotateCw, Trash2 } from 'lucide-react'
import { CopyButton, DropZone } from '../../ui'

const accepted = 'image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp,image/svg+xml'
const workerFailure = '识别组件未能运行，请重新加载页面后再试。'

type ScanResult = { text: string } | { error: string }

async function readImage(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { naturalWidth: width, naturalHeight: height } = image
    if (!width || !height) throw Error()

    // Scale large inputs before transferring pixels. Transparent areas become white QR margins.
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw Error()
    const paint = (size: number) => {
      const scale = Math.min(1, size / Math.max(width, height))
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    }
    paint(1800)
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
    paint(360)
    return { pixels, preview: canvas.toDataURL('image/png') }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function QRScanner() {
  const [job, setJob] = useState<{ file: File }>()
  const [preview, setPreview] = useState('')
  const [result, setResult] = useState<ScanResult>()

  function start(file?: File) {
    setResult(undefined)
    setPreview('')
    setJob(file ? { file } : undefined)
  }

  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const images = Array.from(event.clipboardData?.files ?? [])
      const image = images.find((file) => file.type.startsWith('image/'))
      if (!image) return
      event.preventDefault()
      start(image)
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  }, [])

  useEffect(() => {
    if (!job) return
    const { file } = job
    if (file.type && !accepted.split(',').includes(file.type)) {
      setResult({ error: '请选择 PNG、JPEG、WebP、AVIF、GIF、BMP 或 SVG 图片。' })
      return
    }
    let worker: Worker | undefined
    let finished = false
    const finish = (value?: ScanResult) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      worker?.terminate()
      if (value) setResult(value)
    }
    const timer = window.setTimeout(() => {
      finish({ error: '识别时间过长，请裁切出二维码区域后重试。' })
    }, 15000)
    readImage(file).then(
      ({ preview, pixels }) => {
        if (finished) return
        setPreview(preview)
        try {
          worker = new Worker(new URL('./qr-scan.worker.ts', import.meta.url), { type: 'module' })
          worker.onmessage = ({ data }: MessageEvent<string | null>) => {
            if (data === null) {
              finish({ error: '未识别到二维码，请使用清晰、完整的二维码图片，或裁切掉周围多余的内容。' })
            } else if (!data) {
              finish({ error: '此二维码没有可读取的文本。' })
            } else {
              finish({ text: data })
            }
          }
          worker.onerror = (event) => {
            event.preventDefault()
            finish({ error: workerFailure })
          }
          worker.postMessage(pixels, [pixels.data.buffer])
        } catch {
          finish({ error: workerFailure })
        }
      },
      () => finish({ error: '无法读取这张图片，请检查文件是否完整，或换用 PNG、JPEG 格式。' }),
    )
    return () => finish()
  }, [job])

  return (
    <div className="stack">
      {job ? (
        <>
          <div className="row">
            <span className="grow ds-filename" title={job.file.name}>
              {job.file.name}
            </span>
            {result && (
              <button onClick={() => start(job.file)}>
                <RotateCw size={15} />
                重试
              </button>
            )}
            <button onClick={() => start()}>
              <Trash2 size={15} />
              清空
            </button>
          </div>
          <div className={preview ? 'grid2 ds-columns' : ''}>
            {preview && (
              <div className="panel ds-qr">
                <img src={preview} alt="待识别图片" />
              </div>
            )}
            {!result ? (
              <div className="loading" role="status">
                <LoaderCircle size={20} />
                正在识别二维码…
              </div>
            ) : 'error' in result ? (
              <div className="stack">
                <p className="error" role="alert">
                  {result.error}
                </p>
                <button onClick={() => start()}>更换图片</button>
              </div>
            ) : (
              <div className="stack">
                <div className="row">
                  <h3 className="grow">识别结果</h3>
                  <CopyButton text={result.text} />
                </div>
                <textarea readOnly aria-label="识别结果" rows={6} value={result.text} spellCheck={false} />
                <p className="muted">仅显示纯文本。打开链接前，请先确认来源和网址。</p>
              </div>
            )}
          </div>
        </>
      ) : (
        <DropZone
          pasteImages={false}
          accept={accepted}
          onFiles={([file]) => start(file)}
          title="拖入二维码图片或点击选择"
          hint="支持 PNG、JPEG、WebP、SVG 等图片，也可直接粘贴截图"
        />
      )}
      <p className="muted">在浏览器本地识别，每次读取一个二维码。可使用 Ctrl + V 或 ⌘ + V 粘贴新图片。</p>
    </div>
  )
}
