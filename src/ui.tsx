import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { CheckCircle2, Copy, Info, TriangleAlert, UploadCloud } from 'lucide-react'

type ToastType = 'success' | 'info' | 'error'
type Notice = { message: string; type: ToastType }
const notices = new EventTarget()
export function toast(message: string, type: ToastType = 'success') {
  notices.dispatchEvent(new CustomEvent('toast', { detail: { message, type } }))
}

export function Toaster() {
  const [notice, setNotice] = useState<Notice>()
  useEffect(() => {
    let timer: number
    const show = (e: Event) => {
      clearTimeout(timer)
      setNotice((e as CustomEvent<Notice>).detail)
      timer = window.setTimeout(() => setNotice(undefined), 2600)
    }
    notices.addEventListener('toast', show)
    return () => {
      notices.removeEventListener('toast', show)
      clearTimeout(timer)
    }
  }, [])
  if (!notice) return null
  const Icon = { success: CheckCircle2, error: TriangleAlert, info: Info }[notice.type]
  return (
    <div className={'notice ' + notice.type} role="status">
      <Icon size={18} />
      {notice.message}
    </div>
  )
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast('已复制到剪贴板')
  } catch {
    const field = document.createElement('textarea')
    const focused = document.activeElement
    field.style.cssText = 'position:fixed;left:-9999px;opacity:0'
    field.value = text
    const target = document.querySelector('dialog[open]') ?? document.body
    target.appendChild(field)
    try {
      field.select()
      if (!document.execCommand('copy')) throw Error()
      toast('已复制到剪贴板')
    } catch {
      toast('复制失败，请手动选择文本复制', 'error')
    } finally {
      field.remove()
      if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
    }
  }
}

export function download(data: Blob | string, fileName: string, mimeType = 'text/plain;charset=utf-8') {
  const anchor = document.createElement('a')
  anchor.download = fileName
  anchor.href = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: mimeType }) : data)
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(anchor.href), 60_000)
}

export function CopyButton({ text }: { text: string }) {
  return (
    <button type="button" onClick={() => copyText(text)} disabled={!text}>
      <Copy size={15} />
      复制
    </button>
  )
}

// Subscribe only while an image picker is on screen. The browser delivers the
// pasted files directly, so we never request permission to read the clipboard.
export function useImagePaste(enabled: boolean, multiple: boolean, onFiles: (files: File[]) => void) {
  const receive = useEffectEvent((event: ClipboardEvent) => {
    if (event.defaultPrevented || !event.clipboardData) return
    if (event.target instanceof Element && event.target.closest('input,textarea,[contenteditable=true]'))
      return
    const images = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith('image/'))
    if (!images.length) return
    event.preventDefault()
    if (!multiple && images.length > 1) toast('此工具一次处理一张图片，已选取第一张', 'info')
    onFiles(multiple ? images : images.slice(0, 1))
  })
  useEffect(() => {
    if (!enabled) return
    const paste = (event: ClipboardEvent) => receive(event)
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [enabled])
}

type DropProps = {
  pasteImages?: boolean
  onFiles: (files: File[]) => void
  accept?: string
  title?: string
  hint?: string
  multiple?: boolean
}
export function DropZone({
  onFiles,
  accept,
  multiple = false,
  title,
  hint,
  pasteImages = accept?.startsWith('image/') ?? false,
}: DropProps) {
  useImagePaste(pasteImages, multiple, onFiles)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function receive(list: FileList | null) {
    if (!list?.length) return
    if (!multiple && list.length > 1) toast('此工具每次处理一个文件，已选取第一个', 'info')
    onFiles(multiple ? Array.from(list) : [list[0]])
  }
  return (
    <div>
      <input
        hidden
        type="file"
        ref={input}
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          receive(e.currentTarget.files)
          e.currentTarget.value = ''
        }}
      />
      <button
        type="button"
        className={'dropzone' + (drag ? ' dragging' : '')}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          receive(e.dataTransfer.files)
        }}
      >
        <span>
          <UploadCloud size={28} />
        </span>
        <strong>{title ?? '点击选择文件，或拖放到这里'}</strong>
        {hint && <small className="muted">{hint}</small>}
        {pasteImages && (
          <small className="paste-tip">
            也可以按 {/mac|iPhone|iPad/i.test(navigator.platform) ? '⌘ V' : 'Ctrl + V'} 粘贴截图
          </small>
        )}
      </button>
    </div>
  )
}
