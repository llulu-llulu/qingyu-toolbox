import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
} from 'lucide-react'
import { originalOrder, type Sheet } from './model'
import { PdfPreview } from './PdfPreview'

const windowSize = 8

interface Props {
  file: File
  order: Sheet[]
  onChange: (order: Sheet[]) => void
}

// The list is paginated and only the selected sheet is rasterized, even for long documents.
export function Organizer({ file, order, onChange }: Props) {
  const [position, setPosition] = useState(0)
  const [destination, setDestination] = useState('')
  const selected = order[position]
  const start = Math.floor(position / windowSize) * windowSize
  const end = Math.min(order.length, start + windowSize)
  const { kept, ranks } = useMemo(() => {
    const kept: number[] = []
    const ranks = order.map((sheet, slot) => (sheet.removed ? -1 : kept.push(slot) - 1))
    return { kept, ranks }
  }, [order])
  const target = Number(destination) - 1
  const movable =
    Number.isInteger(target) && target >= 0 && target < kept.length && target !== ranks[position]

  function select(slot: number) {
    setPosition(slot)
    setDestination('')
  }

  function update(slot: number, changes: Partial<Sheet>) {
    const next = [...order]
    next[slot] = { ...next[slot], ...changes }
    select(slot)
    onChange(next)
  }

  // Removed sheets retain their slots so the user can restore them in place.
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || from >= kept.length || to >= kept.length || from === to) return
    const next = [...order]
    const step = from < to ? 1 : -1
    for (let i = from; i !== to; i += step) next[kept[i]] = order[kept[i + step]]
    next[kept[to]] = order[kept[from]]
    select(kept[to])
    onChange(next)
  }

  return (
    <div className="files-organize">
      <div className="row files-order-head">
        <span className="grow">
          保留 {kept.length} / {order.length} 页
        </span>
        <button
          disabled={kept.length < 2}
          onClick={() => {
            const next = [...order]
            kept.forEach((slot, i) => {
              next[slot] = order[kept[kept.length - 1 - i]]
            })
            select(kept[0])
            onChange(next)
          }}
        >
          <ArrowDownUp size={15} />
          逆序
        </button>
        <button
          onClick={() => {
            select(0)
            onChange(originalOrder(order.length))
          }}
        >
          <RotateCcw size={15} />
          全部重置
        </button>
      </div>
      <div className="files-order-grid">
        <div className="files-order-list">
          {order.slice(start, end).map((sheet, offset) => {
            const slot = start + offset
            const rank = ranks[slot]
            const page = '第 ' + (sheet.index + 1) + ' 页'
            return (
              <div
                key={sheet.index}
                className="files-order-line"
                data-selected={slot === position}
                data-removed={sheet.removed}
              >
                <button
                  className="ghost grow files-order-select"
                  aria-label={'查看原文' + page}
                  aria-pressed={position === slot}
                  onClick={() => select(slot)}
                >
                  <span>{sheet.removed ? '–' : rank + 1}</span>
                  <span>{page}</span>
                  {sheet.angle > 0 && <small>+{sheet.angle}°</small>}
                </button>
                {sheet.removed ? (
                  <button
                    className="ghost files-restore"
                    aria-label={'恢复' + page}
                    onClick={() => update(slot, { removed: false })}
                  >
                    <Undo2 size={15} />
                    恢复
                  </button>
                ) : (
                  <>
                    <button
                      className="ghost"
                      aria-label={'上移' + page}
                      title="上移"
                      disabled={rank === 0}
                      onClick={() => move(rank, rank - 1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      className="ghost"
                      aria-label={'下移' + page}
                      title="下移"
                      disabled={rank === kept.length - 1}
                      onClick={() => move(rank, rank + 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      className="ghost"
                      aria-label={'旋转' + page}
                      title="顺时针旋转 90°"
                      onClick={() => update(slot, { angle: (sheet.angle + 90) % 360 })}
                    >
                      <RotateCw size={16} />
                    </button>
                    <button
                      className="ghost"
                      aria-label={'移除' + page}
                      title="移除"
                      onClick={() => update(slot, { removed: true })}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
            )
          })}
          {order.length > windowSize && (
            <div className="row files-order-pages">
              <button
                className="ghost"
                aria-label="上一组"
                disabled={!start}
                onClick={() => select(start - windowSize)}
              >
                <ChevronLeft size={17} />
              </button>
              <span className="muted">
                {start + 1} – {end} / {order.length}
              </span>
              <button
                className="ghost"
                aria-label="下一组"
                disabled={end === order.length}
                onClick={() => select(end)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </div>
        <div className="files-order-preview">
          <PdfPreview file={file} pages={[selected.index]} angle={selected.angle} />
          {selected.removed ? (
            <p className="muted">此页已移除，可在列表中恢复</p>
          ) : (
            kept.length > 1 && (
              <div className="row files-order-target">
                <span>移至第</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={kept.length}
                  value={destination}
                  aria-label="目标页码"
                  placeholder={String(ranks[position] + 1)}
                  onChange={(e) => setDestination(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && movable) move(ranks[position], target)
                  }}
                />
                <span>页</span>
                <button disabled={!movable} onClick={() => move(ranks[position], target)}>
                  移动
                </button>
              </div>
            )
          )}
        </div>
      </div>
      {!kept.length && (
        <div className="error" role="alert">
          请至少保留一页
        </div>
      )}
    </div>
  )
}
