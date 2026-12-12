import { useEffect, useState, type ReactNode } from 'react'
import { CopyButton } from '../../ui'
import type { RegexResult } from './regex.worker'

const FLAGS = [
  ['g', '全局'],
  ['i', '忽略大小写'],
  ['m', '多行'],
  ['s', '点号匹配换行'],
  ['u', 'Unicode'],
  ['y', '粘连'],
]

function useMatches(pattern: string, flags: string, text: string) {
  const [result, setResult] = useState<RegexResult | undefined>()
  useEffect(() => {
    setResult(undefined)
    if (!pattern) return
    if (text.length > 200_000 || pattern.length > 5_000) {
      setResult({ matches: [], error: '表达式最多 5,000 字符，测试文本最多 20 万字符。' })
      return
    }
    let worker: Worker | undefined
    let timeout: number | undefined
    function finish(value: RegexResult) {
      window.clearTimeout(timeout)
      worker?.terminate()
      setResult(value)
    }
    const delay = window.setTimeout(() => {
      const error = '暂时无法启动匹配任务，请刷新后重试。'
      try {
        worker = new Worker(new URL('./regex.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = (event: MessageEvent<RegexResult>) => finish(event.data)
        worker.onerror = () => finish({ matches: [], error })
        timeout = window.setTimeout(
          () => finish({ matches: [], error: '匹配超时，任务已停止。请简化表达式或缩短文本。' }),
          1500,
        )
        worker.postMessage({ pattern, flags, text })
      } catch {
        finish({ matches: [], error })
      }
    }, 180)
    return () => {
      window.clearTimeout(delay)
      window.clearTimeout(timeout)
      worker?.terminate()
    }
  }, [pattern, flags, text])
  return result
}

function MatchList({ result, text }: { result: RegexResult; text: string }) {
  if (result.error)
    return (
      <p role="alert" className="error">
        {result.error}
      </p>
    )
  if (!result.matches.length)
    return (
      <p className="muted" role="status">
        未找到匹配项
      </p>
    )
  const pieces: ReactNode[] = []
  const matched: string[] = []
  let offset = 0
  for (const { start, end } of result.matches) {
    pieces.push(text.slice(offset, start))
    const value = text.slice(start, end)
    pieces.push(
      <mark key={start} title={value || '零宽匹配'}>
        {value || '│'}
      </mark>,
    )
    matched.push(value)
    offset = end
  }
  pieces.push(text.slice(offset))
  return (
    <div className="dev-editor">
      <div className="row">
        <strong className="grow" role="status">
          {result.limited ? '仅显示前 250 处匹配' : `匹配 ${matched.length} 处`}
        </strong>
        <CopyButton text={matched.join('\n')} />
      </div>
      <div className="panel mono dev-highlight">{pieces}</div>
      <div className="dev-matches">
        {result.matches.map(({ start, end, groups, more }, index) => (
          <div key={start} className="dev-hit">
            <span className="muted">
              #{index + 1} · [{start}, {end})
            </span>
            <div>
              <code>{matched[index] || '零宽匹配'}</code>
              {groups.length > 0 && (
                <div className="dev-groups">
                  {groups.map(({ name, value }, i) => (
                    <span key={i}>
                      <b>{name}</b> {value == null ? '未参与' : value || '空字符串'}
                    </span>
                  ))}
                  {more && <span>部分分组已省略</span>}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function RegexTool() {
  const [pattern, setPattern] = useState('')
  const [text, setText] = useState('')
  const [flags, setFlags] = useState('g')
  const result = useMatches(pattern, flags, text)

  function loadSample() {
    setPattern(String.raw`(?<年>\d{4})-(?<月>\d{2})-(?<日>\d{2})`)
    setFlags('g')
    setText('计划开始于 2026-03-12，截止于 2026-04-02。')
  }

  return (
    <div className="stack dev-workbench">
      <div className="dev-editor">
        <div className="row dev-editor-tools">
          <strong className="grow">正则表达式</strong>
          <button className="ghost" onClick={loadSample}>
            示例
          </button>
          <button
            className="ghost"
            disabled={!text && !pattern}
            onClick={() => {
              setPattern('')
              setText('')
              setFlags('g')
            }}
          >
            清空
          </button>
        </div>
        <div className="dev-expression mono">
          <span>/</span>
          <input
            aria-label="正则表达式"
            className="mono"
            value={pattern}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="输入表达式，无需两侧的斜杠"
            onChange={(e) => setPattern(e.target.value)}
          />
          <span>/{flags}</span>
        </div>
        <div className="row dev-flags">
          {FLAGS.map(([flag, name]) => (
            <label key={flag} className="check">
              <input
                type="checkbox"
                checked={flags.includes(flag)}
                onChange={(e) => setFlags(e.target.checked ? flags + flag : flags.replace(flag, ''))}
              />
              <span>
                <b>{flag}</b> {name}
              </span>
            </label>
          ))}
        </div>
      </div>
      <label>
        <strong>测试文本</strong>
        <textarea
          aria-label="测试文本"
          value={text}
          rows={5}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          placeholder="输入文本，实时查看匹配项和捕获分组"
        />
      </label>
      {!pattern ? (
        <p className="muted">使用 JavaScript 正则语法。耗时过长的匹配会自动停止。</p>
      ) : result ? (
        <MatchList result={result} text={text} />
      ) : (
        <p className="muted">匹配中…</p>
      )}
    </div>
  )
}
