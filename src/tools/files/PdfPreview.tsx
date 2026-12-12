import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Keep the document open only while previewing. Render one selected page at a time. */
export function PdfPreview({ file, pages, angle }: { file: File; pages: number[]; angle: number }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy>()
  const [position, setPosition] = useState(0)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const canvas = useRef<HTMLCanvasElement>(null)
  const current = Math.min(position, pages.length - 1)
  const index = pages[current]

  useEffect(() => {
    let task: PDFDocumentLoadingTask | undefined
    let closed = false
    const open = async () => {
      const [{ loadTask }, bytes] = await Promise.all([import('./render'), file.arrayBuffer()])
      if (closed) return
      task = loadTask(bytes)
      const document = await task.promise
      if (!closed) setPdf(document)
    }
    open().catch(() => {
      if (!closed) setState('error')
    })
    return () => {
      closed = true
      void task?.destroy()
    }
  }, [file])

  useEffect(() => {
    if (!pdf) return
    let task: RenderTask | undefined
    let closed = false
    const draw = async () => {
      setState('loading')
      const page = await pdf.getPage(index + 1)
      if (closed || !canvas.current) return
      const rotation = (page.rotate + angle + 360) % 360
      const size = page.getViewport({ scale: 1, rotation })
      const viewport = page.getViewport({ scale: Math.min(960 / size.width, 480 / size.height), rotation })
      canvas.current.width = Math.ceil(viewport.width)
      canvas.current.height = Math.ceil(viewport.height)
      task = page.render({ canvas: canvas.current, viewport })
      await task.promise
      page.cleanup()
      if (!closed) setState('ready')
    }
    draw().catch(() => {
      if (!closed) setState('error')
    })
    return () => {
      closed = true
      task?.cancel()
    }
  }, [pdf, index, angle])

  return (
    <div className="files-proof panel">
      <div className="files-paper">
        {state !== 'ready' && (
          <span className="muted" role="status">
            {state === 'loading' ? '正在加载预览…' : '此页暂时无法预览'}
          </span>
        )}
        <canvas
          key={index + '-' + angle}
          ref={canvas}
          hidden={state !== 'ready'}
          aria-label={'预览第 ' + (index + 1) + ' 页'}
        />
      </div>
      {pages.length === 1 ? (
        <span className="muted">原文第 {index + 1} 页</span>
      ) : (
        <div className="row">
          <button
            className="ghost"
            aria-label="上一页"
            disabled={!current}
            onClick={() => setPosition(current - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <span className="muted">
            原文第 {index + 1} 页 · {current + 1} / {pages.length}
          </span>
          <button
            className="ghost"
            aria-label="下一页"
            disabled={current === pages.length - 1}
            onClick={() => setPosition(current + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      )}
    </div>
  )
}
