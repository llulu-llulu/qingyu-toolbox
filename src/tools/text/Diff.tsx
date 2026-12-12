import { useMemo, useState } from 'react'
import { diffArrays, diffChars } from 'diff'
import { ArrowLeftRight, Eraser, FileText } from 'lucide-react'
import { splitLines } from './transforms'

type Kind = 'same' | 'new' | 'removed' | 'changed'
type Line = { kind: Kind; left?: number; right?: number }
const limit = 200

function compare(a: string, b: string, trim: boolean) {
  const before = splitLines(a)
  const after = splitLines(b)
  if (before.length + after.length > 20_000 || a.length + b.length > 500_000)
    return { error: '两侧合计最多支持 2 万行、50 万字符，请分段对比。' } as const

  const clean = (lines: string[]) => (trim ? lines.map((line) => line.trim()) : lines)
  const chunks = diffArrays(clean(before), clean(after), { timeout: 250 })
  if (!chunks) return { error: '差异较大，对比超时，请减少行数后重试。' } as const

  const lines: Line[] = []
  const count = { same: 0, new: 0, removed: 0, changed: 0 }
  let left = 0
  let right = 0
  const push = (kind: Kind) => {
    count[kind]++
    lines.push({
      kind,
      left: kind === 'new' ? undefined : left++,
      right: kind === 'removed' ? undefined : right++,
    })
  }

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]
    if (chunk.added || chunk.removed) {
      let additions = 0
      let deletions = 0
      // Pair adjacent additions and deletions into edited rows.
      while (chunks[i]?.added || chunks[i]?.removed) {
        const change = chunks[i++]
        if (change.removed) deletions += change.count
        else additions += change.count
      }
      i--
      for (let j = 0; j < Math.max(additions, deletions); j++)
        push(j >= additions ? 'removed' : j >= deletions ? 'new' : 'changed')
    } else {
      for (let j = 0; j < chunk.count; j++) push('same')
    }
  }
  return { lines, count, before, after, error: null } as const
}

function DiffLine({ line, before, after }: { line: Line; before: string[]; after: string[] }) {
  const original = line.left === undefined ? '' : before[line.left]
  const edited = line.right === undefined ? '' : after[line.right]
  const parts =
    line.kind === 'changed' && original.length + edited.length <= 500
      ? diffChars(original, edited, { maxEditLength: 80 })
      : undefined
  return (
    <div className="txt-diff-row" data-kind={line.kind}>
      <div>
        <span>{line.left === undefined ? '' : line.left + 1}</span>
        <code>
          {parts
            ? parts.map((part, i) =>
                part.added ? null : part.removed ? <mark key={i}>{part.value}</mark> : part.value,
              )
            : original}
        </code>
      </div>
      <div>
        <span>{line.right === undefined ? '' : line.right + 1}</span>
        <code>
          {parts
            ? parts.map((part, i) =>
                part.removed ? null : part.added ? <mark key={i}>{part.value}</mark> : part.value,
              )
            : edited}
        </code>
      </div>
    </div>
  )
}

export default function Diff() {
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [differencesOnly, setDifferencesOnly] = useState(false)
  const [trim, setTrim] = useState(false)
  const [page, setPage] = useState(0)
  const result = useMemo(() => compare(left, right, trim), [left, right, trim])
  const rows = !result.lines
    ? []
    : differencesOnly
      ? result.lines.filter((line) => line.kind !== 'same')
      : result.lines
  const pages = Math.ceil(rows.length / limit)

  return (
    <div className="stack">
      <div className="row">
        <label className="check">
          <input
            type="checkbox"
            checked={trim}
            onChange={(e) => {
              setTrim(e.target.checked)
              setPage(0)
            }}
          />
          忽略首尾空白
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={differencesOnly}
            onChange={(e) => {
              setDifferencesOnly(e.target.checked)
              setPage(0)
            }}
          />
          仅显示差异
        </label>
        <span className="grow" />
        <button
          disabled={!left && !right}
          onClick={() => {
            setLeft(right)
            setRight(left)
            setPage(0)
          }}
        >
          <ArrowLeftRight size={16} />
          交换
        </button>
        {left || right ? (
          <button
            onClick={() => {
              setLeft('')
              setRight('')
              setPage(0)
            }}
          >
            <Eraser size={16} />
            清空
          </button>
        ) : (
          <button
            onClick={() => {
              setLeft('周末计划\n周六上午看展\n周日休息')
              setRight('周末计划\n周六下午看展\n周日休息\n晚上看电影')
            }}
          >
            <FileText size={16} />
            填入示例
          </button>
        )}
      </div>
      <div className="grid2 txt-pair">
        <label>
          原始文本
          <textarea
            className="mono"
            rows={6}
            value={left}
            placeholder="在这里粘贴原文…"
            onChange={(e) => {
              setLeft(e.target.value)
              setPage(0)
            }}
          />
        </label>
        <label>
          修改后文本
          <textarea
            className="mono"
            rows={6}
            value={right}
            placeholder="在这里粘贴新版文本…"
            onChange={(e) => {
              setRight(e.target.value)
              setPage(0)
            }}
          />
        </label>
      </div>
      {!left && !right ? (
        <p className="muted">在两边输入内容，逐行查看差异。</p>
      ) : result.error !== null ? (
        <p className="error" role="alert">
          {result.error}
        </p>
      ) : result.count.same === result.lines.length ? (
        <p role="status" className="panel">
          两份文本一致
        </p>
      ) : (
        <>
          <div className="row" role="status">
            <span className="txt-added">新增 {result.count.new} 行</span>
            <span className="txt-removed">删除 {result.count.removed} 行</span>
            <span>修改 {result.count.changed} 行</span>
          </div>
          <div className="txt-diff" aria-label="逐行对比">
            {rows.slice(page * limit, page * limit + limit).map((line, i) => (
              <DiffLine key={i} line={line} before={result.before} after={result.after} />
            ))}
          </div>
          {pages > 1 && (
            <div className="row">
              <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                上一页
              </button>
              <span>
                {page + 1} / {pages}
              </span>
              <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
