import { Component, useLayoutEffect, useRef, type ReactNode } from 'react'
import { X, CircleAlert } from 'lucide-react'
import { Toaster } from './ui'

export class ToolBoundary extends Component<{ children: ReactNode }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  render() {
    if (!this.state.broken) return this.props.children
    return (
      <div className="panel row" role="alert">
        <CircleAlert size={20} />
        工具加载遇到问题，请检查网络或刷新页面重试。<button onClick={() => location.reload()}>刷新</button>
      </div>
    )
  }
}

export function Modal({
  close,
  heading,
  children,
  compact = false,
}: {
  close: () => void
  heading: ReactNode
  children: ReactNode
  compact?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const outside = useRef(false)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => {
      el.close()
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      className={compact ? 'compact' : ''}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onPointerDown={(e) => {
        outside.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (outside.current && e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-inner">
        <header className="modal-head">
          {heading}
          <button className="icon-btn close" aria-label="关闭" onClick={close}>
            <X size={21} />
          </button>
        </header>
        <div className="tool-body">{children}</div>
        <Toaster />
      </div>
    </dialog>
  )
}
