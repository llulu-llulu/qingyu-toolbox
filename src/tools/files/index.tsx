import { useEffect, useRef, useState, type ComponentType } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  File,
  FileText,
  LoaderCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { download, DropZone } from '../../ui'
import {
  originalOrder,
  type Sheet,
  parsePages,
  safeName,
  sizeLabel,
  type Layout,
  type Mode,
  type Quality,
} from './model'
import { runWorker } from './jobs'
import { Organizer } from './Organizer'
import { PdfPreview } from './PdfPreview'
import './files.css'

const actions: Record<Mode, [action: string, name: string]> = {
  'pdf-merge': ['合并并下载', '合并文档'],
  'pdf-split': ['提取并下载', '提取页面'],
  'pdf-organize': ['整理并下载', '整理文档'],
  'pdf-rotate': ['旋转并下载', '旋转文档'],
  'images-pdf': ['生成并下载', '图片文档'],
  'pdf-images': ['转换并下载', '页面图片'],
  zip: ['打包并下载', '文件归档'],
}

interface Item {
  id: number
  file: File
  count?: number
}

function Picture({ file }: { file: File }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return <img src={url} loading="lazy" alt="" className="files-preview" />
}

function FileTool({ mode }: { mode: Mode }) {
  const merge = mode === 'pdf-merge'
  const split = mode === 'pdf-split'
  const organize = mode === 'pdf-organize'
  const rotate = mode === 'pdf-rotate'
  const render = mode === 'pdf-images'
  const pictures = mode === 'images-pdf'
  const zip = mode === 'zip'
  const multiple = merge || pictures || zip
  const accept = zip ? undefined : pictures ? 'image/jpeg,image/png,image/webp' : '.pdf,application/pdf'

  const [items, setItems] = useState<Item[]>([])
  const [order, setOrder] = useState<Sheet[]>([])
  const [name, setName] = useState('')
  const [range, setRange] = useState('')
  const [preview, setPreview] = useState(false)
  const [angle, setAngle] = useState(90)
  const [separate, setSeparate] = useState(false)
  const [layout, setLayout] = useState<Layout>('auto')
  const [margin, setMargin] = useState(0)
  const [scale, setScale] = useState(2)
  const [format, setFormat] = useState<'png' | 'jpg'>('png')
  const [level, setLevel] = useState<Quality>(6)
  const [result, setResult] = useState<Blob>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const picker = useRef<HTMLInputElement>(null)
  const sequence = useRef(0)
  const active = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      active.current?.abort()
      active.current = null
    },
    [],
  )

  const pageCount = !multiple ? items[0]?.count || 0 : 0
  const { pages, error: rangeError } = parsePages(range, organize ? 0 : pageCount)
  const files = items.map((item) => item.file)
  const totalSize = files.reduce((sum, file) => sum + file.size, 0)
  const disabled =
    items.length < (merge ? 2 : 1) || !!rangeError || (organize && !order.some((page) => !page.removed))
  const archive = zip || (split && separate) || (render && pages.length > 1)
  const suffix = archive ? '.zip' : render ? '.' + format : '.pdf'
  const [action, defaultName] = actions[mode]
  const suggested = split && separate ? '拆分文档' : defaultName
  const cleaned = safeName(name)
  const base = cleaned.toLowerCase().endsWith(suffix) ? cleaned.slice(0, -suffix.length) : cleaned
  const fileName = (base || suggested) + suffix

  function resetResult() {
    setResult(undefined)
    setError('')
  }

  async function work(message: string, fn: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return
    resetResult()
    const controller = new AbortController()
    active.current = controller
    setBusy(message)
    try {
      await fn(controller.signal)
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(
          e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
            ? e.message
            : '处理失败，请确认文件完整或刷新页面后重试',
        )
      }
    } finally {
      if (active.current === controller) {
        active.current = null
        setBusy('')
      }
    }
  }

  function select(input: File[]) {
    if (!input.length) return
    void work('正在读取文件', async (signal) => {
      if (!multiple && input.length > 1) throw new Error('请每次选择一份 PDF 文件')
      if (
        pictures &&
        input.some(
          (file) =>
            !/^(image\/(png|jpeg|webp))$/i.test(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name),
        )
      ) {
        throw new Error('请选择 JPG、PNG 或 WebP 格式的图片')
      }
      const counts =
        pictures || zip ? [] : await runWorker({ op: 'inspect', files: input }, signal, setBusy)
      signal.throwIfAborted()
      if (!Array.isArray(counts)) return
      const next = input.map((file, i) => ({ file, count: counts[i], id: ++sequence.current }))
      if (!multiple) setRange('')
      if (organize) setOrder(originalOrder(counts[0]))
      setItems((prev) => (multiple ? [...prev, ...next] : next))
    })
  }

  function move(index: number, delta: number) {
    resetResult()
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    setItems(next)
  }

  function remove(id?: number) {
    resetResult()
    setItems(id === undefined ? [] : items.filter((item) => item.id !== id))
    setRange('')
    setPreview(false)
    setOrder([])
  }

  function process() {
    if (disabled) return
    void work('正在处理文件', async (signal) => {
      const file = files[0]
      const run = (job: Parameters<typeof runWorker>[0]) => runWorker(job, signal, setBusy)
      let output: Blob | number[]
      switch (mode) {
        case 'zip':
          output = await run({ op: mode, files, level })
          break
        case 'pdf-merge':
          output = await run({ op: mode, files })
          break
        case 'pdf-split':
          output = await run({ op: mode, file, pages, separate })
          break
        case 'pdf-organize':
          output = await run({ op: mode, file, pages: order })
          break
        case 'pdf-rotate':
          output = await run({ op: mode, file, pages, angle })
          break
        case 'images-pdf':
          output = await run({ op: mode, files, layout, margin })
          break
        case 'pdf-images': {
          const pdf = await import('./render')
          signal.throwIfAborted()
          const images = await pdf.render(file, pages, scale, format, signal, setBusy)
          output = images.length === 1 ? images[0] : await run({ op: 'zip', files: images, level: 0 })
          break
        }
      }
      signal.throwIfAborted()
      if (!(output instanceof Blob)) return
      setResult(output)
      download(output, fileName)
    })
  }

  const title = zip ? '选择或拖入文件' : pictures ? '选择或拖入图片' : '选择或拖入 PDF 文件'
  const hint = zip
    ? '支持任意文件，重名文件自动编号'
    : pictures
      ? '支持 JPG、PNG、WebP，每张图片生成一页'
      : merge
        ? '至少选择两份 PDF，添加后可调整顺序'
        : '请选择一份未加密的 PDF'
  const rangeHint = rotate
    ? '留空则旋转全部页面'
    : render
      ? '多页将自动打包为 ZIP'
      : '按输入顺序提取，重复页码自动去重'

  return (
    <div className="stack files-tool">
      <fieldset disabled={!!busy} onChangeCapture={resetResult}>
        <div className="stack">
          {items.length === 0 ? (
            <DropZone accept={accept} multiple={multiple} onFiles={select} title={title} hint={hint} />
          ) : (
            <div
              className="files-queue"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (!busy) select(Array.from(e.dataTransfer.files))
              }}
            >
              {multiple && (
                <div className="row files-summary">
                  <span className="grow">
                    {files.length} 个文件 · {sizeLabel(totalSize)}
                  </span>
                  <button onClick={() => picker.current?.click()}>
                    <Plus size={15} />
                    继续添加
                  </button>
                  <button className="ghost" onClick={() => remove()}>
                    <Trash2 size={15} />
                    清空
                  </button>
                  <input
                    type="file"
                    ref={picker}
                    hidden
                    multiple
                    accept={accept}
                    onChange={(e) => {
                      select(Array.from(e.currentTarget.files || []))
                      e.currentTarget.value = ''
                    }}
                  />
                </div>
              )}
              <div className="files-rows">
                {items.map(({ file, id, count }, i) => (
                  <div key={id} className="files-entry">
                    {multiple && <span className="muted files-index">{i + 1}</span>}
                    {pictures ? <Picture file={file} /> : zip ? <File size={21} /> : <FileText size={21} />}
                    <div className="grow">
                      <div title={file.name} className="files-name">
                        {file.name}
                      </div>
                      <div className="muted">
                        {count !== undefined && count + ' 页 · '}
                        {sizeLabel(file.size)}
                      </div>
                    </div>
                    {(merge || pictures) && (
                      <>
                        <button
                          className="ghost"
                          disabled={!i}
                          aria-label={'上移 ' + file.name}
                          onClick={() => move(i, -1)}
                        >
                          <ArrowUp size={16} />
                        </button>
                        <button
                          className="ghost"
                          disabled={i === items.length - 1}
                          aria-label={'下移 ' + file.name}
                          onClick={() => move(i, 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                      </>
                    )}
                    <button className="ghost" aria-label={'移除 ' + file.name} onClick={() => remove(id)}>
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {organize && items[0] && (
            <Organizer
              file={files[0]}
              key={items[0].id}
              order={order}
              onChange={(next) => {
                resetResult()
                setOrder(next)
              }}
            />
          )}
          {!multiple && !organize && (
            <div className="grid2">
              <label>
                页码范围
                <input
                  disabled={!pageCount}
                  placeholder="全部页面，如 1, 3-5"
                  maxLength={600}
                  value={range}
                  aria-invalid={!!rangeError}
                  onChange={(e) => setRange(e.target.value)}
                />
              </label>
              {split && (
                <label>
                  拆分方式
                  <select
                    value={separate ? 'separate' : 'one'}
                    onChange={(e) => setSeparate(e.target.value === 'separate')}
                  >
                    <option value="one">提取为一份 PDF</option>
                    <option value="separate">每页一份 PDF，打包为 ZIP</option>
                  </select>
                </label>
              )}
              {rotate && (
                <label>
                  旋转角度
                  <select value={angle} onChange={(e) => setAngle(Number(e.target.value))}>
                    <option value={90}>顺时针 90°</option>
                    <option value={-90}>逆时针 90°</option>
                    <option value={180}>旋转 180°</option>
                  </select>
                </label>
              )}
              {render && (
                <label>
                  图片格式
                  <select value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpg')}>
                    <option value="png">PNG · 无损</option>
                    <option value="jpg">JPG · 高画质</option>
                  </select>
                </label>
              )}
            </div>
          )}
          {!multiple &&
            !organize &&
            (rangeError ? (
              <div role="alert" className="error">
                {rangeError}
              </div>
            ) : (
              <div className="row files-hint">
                <p className="muted grow">
                  {pageCount > 0 && '已选 ' + pages.length + ' 页 · '}
                  {rangeHint}
                </p>
                {!!pageCount && (
                  <button className="ghost" aria-expanded={preview} onClick={() => setPreview(!preview)}>
                    {preview ? <EyeOff size={16} /> : <Eye size={16} />}
                    {preview ? '收起预览' : '预览页面'}
                  </button>
                )}
              </div>
            ))}
          {!!pages.length && preview && (
            <PdfPreview key={items[0].id} file={files[0]} pages={pages} angle={rotate ? angle : 0} />
          )}
          {pictures && (
            <div className="grid2">
              <label>
                纸张尺寸
                <select value={layout} onChange={(e) => setLayout(e.target.value as Layout)}>
                  <option value="auto">A4 · 自动横竖</option>
                  <option value="portrait">A4 · 纵向</option>
                  <option value="landscape">A4 · 横向</option>
                  <option value="original">原始尺寸 · 96 DPI</option>
                </select>
              </label>
              <label>
                页边距
                <select value={margin} onChange={(e) => setMargin(Number(e.target.value))}>
                  <option value={0}>无额外边距</option>
                  {[5, 10, 20].map((mm) => (
                    <option key={mm} value={(mm * 72) / 25.4}>
                      {mm} 毫米
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className={render || zip ? 'grid2' : undefined}>
            {render && (
              <label>
                分辨率
                <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
                  <option value={1}>标准 · 72 DPI</option>
                  <option value={2}>高清 · 144 DPI</option>
                  <option value={3}>超清 · 216 DPI</option>
                </select>
              </label>
            )}
            {zip && (
              <label>
                压缩等级
                <select value={level} onChange={(e) => setLevel(Number(e.target.value) as Quality)}>
                  <option value={0}>仅打包</option>
                  <option value={1}>快速</option>
                  <option value={6}>均衡</option>
                  <option value={9}>最大压缩</option>
                </select>
              </label>
            )}
            <label>
              保存文件名
              <span className="files-filename">
                <input
                  value={name}
                  maxLength={72}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={suggested}
                />
                <span>{suffix}</span>
              </span>
            </label>
          </div>
        </div>
      </fieldset>
      {!!error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className="row">
        {busy ? (
          <>
            <div className="row grow" role="status">
              <LoaderCircle className="files-spinner" size={18} />
              {busy}
            </div>
            <button onClick={() => active.current?.abort()}>取消</button>
          </>
        ) : result ? (
          <>
            <div className="row grow" role="status">
              <CheckCircle2 size={18} color="var(--success)" />
              已生成 · {sizeLabel(result.size)}
            </div>
            <button className="primary" onClick={() => download(result, fileName)}>
              <Download size={16} />
              重新下载
            </button>
          </>
        ) : (
          <>
            {merge && !!files.length && (
              <span className="muted">
                {files.length < 2
                  ? '请再添加一份 PDF'
                  : '合并后共 ' + items.reduce((sum, item) => sum + (item.count || 0), 0) + ' 页'}
              </span>
            )}
            <button className="primary files-download" disabled={disabled} onClick={process}>
              <Download size={16} />
              {split && separate ? '拆分并下载' : action}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export const tools: Record<string, ComponentType> = {
  'pdf-merge': () => <FileTool mode="pdf-merge" />,
  'pdf-split': () => <FileTool mode="pdf-split" />,
  'pdf-organize': () => <FileTool mode="pdf-organize" />,
  'pdf-rotate': () => <FileTool mode="pdf-rotate" />,
  'images-pdf': () => <FileTool mode="images-pdf" />,
  'pdf-images': () => <FileTool mode="pdf-images" />,
  zip: () => <FileTool mode="zip" />,
}
