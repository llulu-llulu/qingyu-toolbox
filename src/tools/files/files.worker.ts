import { degrees, EncryptedPDFError, PageSizes, PDFDocument } from 'pdf-lib'
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import { pageName, safeName, type Job, type Quality, type Reply } from './model'

function reply(value: Reply) {
  self.postMessage(value)
}

class InputError extends Error {}

async function load(file: File) {
  try {
    const pdf = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false })
    if (!pdf.getPageCount()) throw new InputError()
    return pdf
  } catch (e) {
    throw new InputError(
      e instanceof EncryptedPDFError
        ? `「${file.name}」已加密，请改用无密码保护的 PDF`
        : `无法读取「${file.name}」，请确认是完整且包含页面的 PDF`,
    )
  }
}

async function save(pdf: PDFDocument) {
  const bytes = await pdf.save()
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}

// Read and compress one block at a time instead of retaining all the sources in memory.
async function archive(files: File[], level: Quality) {
  const chunks: BlobPart[] = []
  let bytes = 0
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    bytes += chunk.byteLength
    if (bytes >= 0xffffffff) throw new InputError('压缩包超过 ZIP 的 4 GB 限制，请分批打包')
    chunks.push(chunk)
  })
  if (files.length >= 65535) throw new InputError('文件数量超过 ZIP 上限，请分批打包')
  const names = new Set<string>()
  for (const [i, file] of files.entries()) {
    if (file.size >= 0xffffffff) throw new InputError('单个文件需要小于 4 GB')
    const name = safeName(file.name) || '文件'
    const dot = name.lastIndexOf('.')
    const base = dot > 0 ? name.slice(0, dot) : name
    const ext = dot > 0 ? name.slice(dot) : ''
    let entryName = name
    // Replace path separators and keep collisions, including case-insensitive ones.
    for (let suffix = 2; names.has(entryName.toLowerCase()); suffix++) {
      entryName = `${base} (${suffix})${ext}`
    }
    names.add(entryName.toLowerCase())
    const stream = level ? new ZipDeflate(entryName, { level }) : new ZipPassThrough(entryName)
    const date = new Date(file.lastModified)
    if (date.getFullYear() >= 1980 && date.getFullYear() < 2100) stream.mtime = date
    zip.add(stream)
    reply({ kind: 'progress', message: `正在打包 ${i + 1} / ${files.length}` })
    const step = 1024 * 1024
    for (let pos = 0; pos < file.size; pos += step) {
      const data = await file.slice(pos, pos + step).arrayBuffer()
      stream.push(new Uint8Array(data), pos + step >= file.size)
    }
    if (!file.size) stream.push(new Uint8Array(), true)
  }
  zip.end()
  return new Blob(chunks, { type: 'application/zip' })
}

async function imagesToPDF({ files, margin, layout }: Extract<Job, { op: 'images-pdf' }>) {
  if (!self.createImageBitmap || !self.OffscreenCanvas) {
    throw new InputError('当前浏览器不支持离屏绘图，请升级到最新版浏览器')
  }
  const output = await PDFDocument.create()
  const [short, long] = PageSizes.A4
  for (const [i, file] of files.entries()) {
    reply({ kind: 'progress', message: `正在添加图片 ${i + 1} / ${files.length}` })
    // Decoding with the source orientation also handles portrait photos with EXIF rotation.
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
      throw new InputError(`无法读取「${file.name}」，请使用有效的 JPG、PNG 或 WebP 图片`)
    })
    const w = image.width,
      h = image.height
    const useJPEG = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)
    let data: Blob
    try {
      if (w * h > 48e6 || Math.max(w, h) > 16384) throw new InputError('图片尺寸过大，请先缩小图片')
      const canvas = new OffscreenCanvas(w, h)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new InputError('无法建立绘图画布，请尝试缩小图片或更换浏览器')
      ctx.drawImage(image, 0, 0)
      data = await canvas.convertToBlob({ type: useJPEG ? 'image/jpeg' : 'image/png', quality: 0.95 })
      canvas.width = canvas.height = 1
    } finally {
      image.close()
    }
    const embedded = useJPEG
      ? await output.embedJpg(await data.arrayBuffer())
      : await output.embedPng(await data.arrayBuffer())
    const horizontal = layout === 'landscape' || (layout === 'auto' && w > h)
    const width = layout === 'original' ? w * 0.75 + margin * 2 : horizontal ? long : short
    const height = layout === 'original' ? h * 0.75 + margin * 2 : horizontal ? short : long
    const page = output.addPage([width, height])
    const scale = Math.min((width - margin * 2) / w, (height - margin * 2) / h)
    page.drawImage(embedded, {
      x: (width - w * scale) / 2,
      y: (height - h * scale) / 2,
      width: w * scale,
      height: h * scale,
    })
  }
  return save(output)
}

async function run(job: Job): Promise<Blob | number[]> {
  switch (job.op) {
    case 'inspect': {
      const counts: number[] = []
      for (const file of job.files) counts.push((await load(file)).getPageCount())
      return counts
    }
    case 'zip':
      return archive(job.files, job.level)
    case 'images-pdf':
      return imagesToPDF(job)
    case 'pdf-merge': {
      const output = await PDFDocument.create()
      for (const [i, file] of job.files.entries()) {
        reply({ kind: 'progress', message: `正在合并 ${i + 1} / ${job.files.length}` })
        const pdf = await load(file)
        const pages = await output.copyPages(pdf, pdf.getPageIndices())
        pages.forEach((page) => output.addPage(page))
      }
      return save(output)
    }
    case 'pdf-organize': {
      const pages = job.pages.filter((page) => !page.removed)
      if (!pages.length) throw new InputError('至少需要保留一页')
      const source = await load(job.file)
      const output = await PDFDocument.create()
      reply({ kind: 'progress', message: '正在整理 ' + pages.length + ' 页' })
      const copied = await output.copyPages(
        source,
        pages.map((page) => page.index),
      )
      copied.forEach((page, position) => {
        const turned = pages[position].angle
        if (turned) page.setRotation(degrees((page.getRotation().angle + turned + 360) % 360))
        output.addPage(page)
      })
      return save(output)
    }
    case 'pdf-rotate': {
      const source = await load(job.file)
      for (const index of job.pages) {
        const page = source.getPage(index)
        page.setRotation(degrees((page.getRotation().angle + job.angle + 360) % 360))
      }
      return save(source)
    }
    case 'pdf-split': {
      const source = await load(job.file)
      const extract = async (indices: number[]) => {
        const output = await PDFDocument.create()
        const pages = await output.copyPages(source, indices)
        pages.forEach((page) => output.addPage(page))
        return save(output)
      }
      if (!job.separate) return extract(job.pages)
      const files: File[] = []
      for (const [i, index] of job.pages.entries()) {
        reply({ kind: 'progress', message: `正在拆分 ${i + 1} / ${job.pages.length}` })
        files.push(new File([await extract([index])], pageName(index, source.getPageCount()) + '.pdf'))
      }
      return archive(files, 0)
    }
  }
}

self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    const result = await run(data)
    if (Array.isArray(result)) reply({ kind: 'inspected', counts: result })
    else reply({ kind: 'done', blob: result })
  } catch (error) {
    reply({
      kind: 'error',
      message:
        error instanceof InputError ? error.message : '处理失败，请检查文件是否完整，或减小文件后重试',
    })
  }
}
