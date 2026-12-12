import { lazy, Suspense, useMemo, useState, type ComponentType } from 'react'
import { Download, Eraser, FileText, Plus, X } from 'lucide-react'
import { CopyButton, download } from '../../ui'
import {
  cases,
  convertCase,
  defaultLineOptions,
  format,
  replaceMany,
  statistics,
  tidyLines,
  type CaseName,
  type Rule,
} from './transforms'
import './text.css'

const Markdown = lazy(() => import('./Markdown'))
const Diff = lazy(() => import('./Diff'))
const TableMarkdown = lazy(() => import('./TableMarkdown'))

function EditorPair({
  source,
  setSource,
  example,
  onExample,
  output,
  label,
  stats,
  disabled,
  error,
}: {
  source: string
  setSource: (text: string) => void
  example: string
  onExample?: () => void
  output: string
  label: string
  stats?: string
  disabled?: boolean
  error?: string
}) {
  return (
    <>
      <div className="grid2 txt-pair">
        <label>
          原始文本
          <textarea
            rows={9}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="输入或粘贴文本…"
          />
        </label>
        <label>
          {label}
          <textarea
            rows={9}
            readOnly
            value={output}
            placeholder={source && !error ? '结果为空' : '处理结果会在这里显示'}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="row">
        {source ? (
          <button onClick={() => setSource('')}>
            <Eraser size={16} />
            清空
          </button>
        ) : (
          <button
            onClick={() => {
              onExample?.()
              setSource(example)
            }}
          >
            <FileText size={16} />
            填入示例
          </button>
        )}
        <span className="muted grow txt-caption" aria-live="polite">
          {stats}
        </span>
        <button
          disabled={!output || disabled}
          onClick={() => download(output, label + '.txt', 'text/plain;charset=utf-8')}
        >
          <Download size={16} />
          下载
        </button>
        <CopyButton text={disabled ? '' : output} />
      </div>
    </>
  )
}

function WordCount() {
  const [text, setText] = useState('')
  const { counts, words } = useMemo(() => statistics(text), [text])
  const report = ['字数 ' + words, ...counts.map(([key, value]) => key + ' ' + value)].join('\n')
  return (
    <div className="stack">
      <div className="row">
        <strong>共 {format(words)} 字</strong>
        <span className="muted">每个汉字、英文单词和连续数字各计一字。</span>
      </div>
      <div className="txt-stats" aria-live="polite">
        {counts.map(([key, value]) => (
          <div className="panel" key={key}>
            <span className="muted">{key}</span>
            <strong>{format(value)}</strong>
          </div>
        ))}
      </div>
      <label>
        统计文本
        <textarea
          rows={8}
          placeholder="输入或粘贴文本，实时查看字数…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="row">
        {text ? (
          <button onClick={() => setText('')}>
            <Eraser size={16} />
            清空
          </button>
        ) : (
          <button onClick={() => setText('一杯茶，一本书。\nEnjoy the little things. ☕️')}>
            <FileText size={16} />
            填入示例
          </button>
        )}
        <span className="grow muted txt-caption">总字符包含空格与换行</span>
        <span className="muted">统计结果</span>
        <CopyButton text={text ? report : ''} />
      </div>
    </div>
  )
}

function CaseConverter() {
  const [source, setSource] = useState('')
  const [mode, setMode] = useState<CaseName>('upper')
  const output = useMemo(() => convertCase(source, mode), [mode, source])
  return (
    <div className="stack">
      <div className="row txt-options" role="group" aria-label="转换方式">
        {Object.entries(cases).map(([key, name]) => (
          <button key={key} aria-pressed={key === mode} onClick={() => setMode(key as CaseName)}>
            {name}
          </button>
        ))}
      </div>
      <EditorPair
        source={source}
        setSource={setSource}
        example={'Hello world!\nHTTPServer response-code'}
        output={output}
        label="转换结果"
      />
      {!['upper', 'lower', 'title', 'sentence'].includes(mode) && (
        <p className="muted">每行生成一个标识符，使用空格、符号与大小写边界分词。</p>
      )}
    </div>
  )
}

function Lines() {
  const [source, setSource] = useState('')
  const [options, setOptions] = useState(defaultLineOptions)
  const result = useMemo(() => tidyLines(source, options), [source, options])
  const choices = [
    ['trim', '去首尾空白', options.stripSpaces],
    ['stripSpaces', '去所有空白', false],
    ['removeEmpty', '删除空行', false],
    ['unique', '去重', false],
    ['ignoreCase', '去重时忽略大小写', !options.unique],
  ] as const
  return (
    <div className="stack">
      <div className="row">
        {choices.map(([key, name, disabled]) => (
          <label key={key} className="check">
            <input
              type="checkbox"
              checked={(key === 'trim' && options.stripSpaces) || options[key]}
              disabled={disabled}
              onChange={(e) => setOptions({ ...options, [key]: e.target.checked })}
            />
            {name}
          </label>
        ))}
      </div>
      <div className="row">
        <label className="check">
          排序
          <select value={options.sort} onChange={(e) => setOptions({ ...options, sort: e.target.value })}>
            <option value="keep">保留原顺序</option>
            <option value="asc">自然升序</option>
            <option value="desc">自然降序</option>
            <option value="reverse">反转行序</option>
          </select>
        </label>
        <span className="muted grow txt-caption">去重时保留首次出现的内容。</span>
        <button className="ghost" onClick={() => setOptions(defaultLineOptions)}>
          恢复默认
        </button>
      </div>
      <EditorPair
        source={source}
        setSource={setSource}
        example={'  苹果\n香蕉\n苹果\n\nOrange\norange\n香蕉'}
        output={result.text}
        label="整理结果"
        stats={format(result.before) + ' 行 → ' + format(result.after) + ' 行'}
      />
    </div>
  )
}

const newRule = (): Rule => ({ find: '', replacement: '' })
function Replace() {
  const [source, setSource] = useState('')
  const [rules, setRules] = useState<Rule[]>([newRule()])
  const [ignoreCase, setIgnoreCase] = useState(false)
  const updateRule = (id: number, key: keyof Rule, value: string) =>
    setRules(rules.map((rule, index) => (index === id ? { ...rule, [key]: value } : rule)))

  const result = useMemo<{ text?: string; count?: number; error?: string }>(() => {
    if (source.length > 250_000 || rules.reduce((sum, rule) => sum + rule.find.length, 0) > 30_000)
      return { error: '输入过长。原文请控制在 25 万字符内，查找内容合计请控制在 3 万字符内。' }
    try {
      return replaceMany(source, rules, ignoreCase)
    } catch (e) {
      return { error: e instanceof Error ? e.message : '请缩短文本后重试。' }
    }
  }, [source, rules, ignoreCase])
  const hasRule = rules.some((r) => r.find.length)
  return (
    <div className="stack">
      <div className="txt-rules">
        <div className="txt-rule">
          <span>查找内容</span>
          <span>替换为</span>
        </div>
        {rules.map(({ find, replacement }, i) => (
          <div key={i} className="txt-rule">
            <textarea
              aria-label={'查找内容 ' + (i + 1)}
              rows={1}
              placeholder="可输入多行"
              value={find}
              onChange={(e) => updateRule(i, 'find', e.target.value)}
            />
            <textarea
              aria-label={'替换为 ' + (i + 1)}
              rows={1}
              placeholder="留空则删除"
              value={replacement}
              onChange={(e) => updateRule(i, 'replacement', e.target.value)}
            />
            <button
              className="ghost"
              aria-label={'移除规则 ' + (i + 1)}
              disabled={rules.length === 1 && !find && !replacement}
              onClick={() => setRules(rules.length === 1 ? [newRule()] : rules.filter((_, id) => id !== i))}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
      <div className="row">
        <button onClick={() => setRules([...rules, newRule()])} disabled={rules.length >= 32}>
          <Plus size={16} />
          添加规则
        </button>
        <label className="check">
          <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
          忽略大小写
        </label>
        <span className="muted">同一位置优先使用靠前的规则，替换结果不会再次匹配。</span>
      </div>
      <EditorPair
        source={source}
        setSource={setSource}
        onExample={() => {
          if (!hasRule && !rules.some((r) => r.replacement)) {
            setRules([
              { find: '红茶', replacement: '绿茶' },
              { find: '冰', replacement: '热' },
            ])
          }
        }}
        example={'冰红茶、冰咖啡\n一杯红茶'}
        output={result.text ?? ''}
        label="替换结果"
        error={result.error}
        disabled={!hasRule}
        stats={
          !hasRule ? '请先填写查找内容' : result.error ? '' : '已替换 ' + format(result.count ?? 0) + ' 处'
        }
      />
    </div>
  )
}

export const tools: Record<string, ComponentType> = {
  'table-md': () => (
    <Suspense fallback={<p className="muted">正在加载表格工具…</p>}>
      <TableMarkdown />
    </Suspense>
  ),
  markdown: () => (
    <Suspense fallback={<p className="muted">正在加载编辑器…</p>}>
      <Markdown />
    </Suspense>
  ),
  'word-count': WordCount,
  'text-diff': () => (
    <Suspense fallback={<p className="muted">正在加载对比工具…</p>}>
      <Diff />
    </Suspense>
  ),
  case: CaseConverter,
  lines: Lines,
  replace: Replace,
}
