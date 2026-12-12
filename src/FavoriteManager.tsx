import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpToLine, Download, GripVertical, Star, Upload, X } from 'lucide-react'
import { toolById } from './catalog'
import { ToolIcon } from './Icon'
import { Modal } from './Modal'
import { download, toast } from './ui'
import './favorites.css'

const version = 'qingyu.favorites.v1'

function readIds(text: string) {
  const data: unknown = JSON.parse(text)
  if (
    !data ||
    typeof data !== 'object' ||
    !('schema' in data) ||
    data.schema !== version ||
    !('tools' in data) ||
    !Array.isArray(data.tools) ||
    !data.tools.every((id: unknown) => typeof id === 'string' && toolById.has(id))
  )
    throw Error('bad format')
  return data.tools as string[]
}

export function FavoriteManager({
  favorites,
  save,
  close,
}: {
  favorites: string[]
  save: (ids: string[]) => void
  close: () => void
}) {
  const [order, setOrder] = useState(favorites)
  const [drag, setDrag] = useState('')
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const changed = order.join() !== favorites.join()
  function move(id: string, index: number) {
    if (index < 0 || index >= order.length || !order.includes(id)) return
    const next = order.filter((t) => t !== id)
    next.splice(index, 0, id)
    setOrder(next)
    requestAnimationFrame(() => document.getElementById('fav-' + id)?.scrollIntoView({ block: 'nearest' }))
  }
  async function load(file?: File) {
    if (!file) return
    if (file.size > 64000) return toast('收藏文件不能超过 64 KB', 'error')
    setBusy(true)
    try {
      const ids = readIds(await file.text())
      const next = [...new Set([...order, ...ids])]
      const added = next.length - order.length
      setOrder(next)
      toast(
        added ? '已合并 ' + added + ' 个工具，保存后生效' : '没有新的收藏可导入',
        added ? 'success' : 'info',
      )
    } catch {
      toast('请使用轻屿工具箱导出的有效收藏文件', 'error')
    } finally {
      setBusy(false)
    }
  }
  function exportOrder() {
    download(
      JSON.stringify({ schema: version, tools: order }, null, 2),
      'qingyu-favorites.json',
      'application/json',
    )
  }
  return (
    <Modal
      compact
      close={close}
      heading={
        <>
          <Star size={21} />
          <h2 className="grow" id="modal-title">
            管理收藏
          </h2>
        </>
      }
    >
      <div className="stack favorite-manager">
        <div className="row">
          <input
            type="file"
            accept=".json,application/json"
            hidden
            ref={input}
            onChange={(e) => {
              void load(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <button onClick={() => input.current?.click()} disabled={busy}>
            <Upload size={16} />
            导入收藏
          </button>
          <button onClick={exportOrder} disabled={!order.length}>
            <Download size={16} />
            导出收藏
          </button>
        </div>
        <p className="muted">导入会合并去重。收藏文件只记录工具和顺序，不包含使用记录或输入内容。</p>
        {order.length ? (
          <ol aria-label="收藏顺序">
            {order.map((id, i) => {
              const t = toolById.get(id)!
              return (
                <li
                  key={id}
                  id={'fav-' + id}
                  className={target === id ? 'is-target' : ''}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', id)
                    setDrag(id)
                  }}
                  onDragOver={(e) => {
                    if (drag) {
                      e.preventDefault()
                      setTarget(id)
                    }
                  }}
                  onDrop={(e) => {
                    if (drag) {
                      e.preventDefault()
                      move(drag, i)
                      setTarget('')
                      setDrag('')
                    }
                  }}
                  onDragEnd={() => {
                    setDrag('')
                    setTarget('')
                  }}
                >
                  <GripVertical size={16} className="handle" />
                  <ToolIcon tool={t} />
                  <strong className="grow">{t.name}</strong>
                  {[
                    { name: '置顶', icon: ArrowUpToLine, to: 0 },
                    { name: '上移', icon: ArrowUp, to: i - 1 },
                    { name: '下移', icon: ArrowDown, to: i + 1 },
                  ].map(({ name, icon: Icon, to }) => (
                    <button
                      key={name}
                      title={name}
                      aria-label={name + t.name}
                      className="ghost"
                      disabled={to < 0 || to >= order.length || i === to}
                      onClick={() => move(id, to)}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                  <button
                    title="移除"
                    aria-label={'移除' + t.name}
                    className="ghost"
                    onClick={() => setOrder(order.filter((f) => f !== id))}
                  >
                    <X size={16} />
                  </button>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="panel muted">收藏列表为空。可以导入已有收藏，或浏览全部工具并点击星标。</div>
        )}
        <div className="row">
          <span className="muted grow" aria-live="polite">
            共 {order.length} 项
          </span>
          <button onClick={close}>取消</button>
          <button
            className="primary"
            disabled={!changed || busy}
            onClick={() => {
              save(order)
              close()
            }}
          >
            保存收藏
          </button>
        </div>
      </div>
    </Modal>
  )
}
