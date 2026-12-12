import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import parserUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import rendererUrl from 'pdfjs-dist/build/pdf.renderer.min.mjs?url'
import { pageName } from './model'

GlobalWorkerOptions.workerSrc = parserUrl
GlobalWorkerOptions.rendererSrc = rendererUrl

export function loadTask(data: ArrayBuffer) {
  const assets = new URL(import.meta.env.BASE_URL + 'pdfjs/', document.baseURI).href
  return getDocument({
    data,
    cMapUrl: assets + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: assets + 'standard_fonts/',
    wasmUrl: assets + 'wasm/',
    iccUrl: assets + 'iccs/',
    stopAtErrors: true,
  })
}

export async function render(
  file: File,
  pages: number[],
  scale: number,
  format: 'png' | 'jpg',
  signal: AbortSignal,
  progress: (text: string) => void,
) {
  const data = await file.arrayBuffer()
  signal.throwIfAborted()
  const task = loadTask(data)
  const files: File[] = []
  const canvas = document.createElement('canvas')
  const cancel = () => {
    void task.destroy()
  }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const pdf = await task.promise
    for (const [i, index] of pages.entries()) {
      signal.throwIfAborted()
      progress(`正在转换 ${i + 1} / ${pages.length}`)
      const page = await pdf.getPage(index + 1)
      const viewport = page.getViewport({ scale })
      if (viewport.width * viewport.height > 48e6 || Math.max(viewport.width, viewport.height) > 16384) {
        throw new RangeError('page size')
      }
      canvas.width = Math.max(1, Math.ceil(viewport.width))
      canvas.height = Math.max(1, Math.ceil(viewport.height))
      await page.render({ canvas, viewport, background: '#fff' }).promise
      const type = format === 'png' ? 'image/png' : 'image/jpeg'
      const image = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new RangeError('canvas size'))), type, 0.94),
      )
      files.push(new File([image], pageName(index, pdf.numPages) + '.' + format, { type }))
      page.cleanup()
    }
    return files
  } catch (error) {
    throw new Error(
      error instanceof RangeError
        ? '页面尺寸过大，请降低分辨率或更换 PDF'
        : '无法转换所选页面，请检查 PDF 是否完整或尝试其他页面',
    )
  } finally {
    signal.removeEventListener('abort', cancel)
    canvas.width = canvas.height = 1
    if (!signal.aborted) await task.destroy()
  }
}
