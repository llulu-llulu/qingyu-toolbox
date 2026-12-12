import { useId, useMemo, useRef, useState } from 'react'
import DOMPurify from 'dompurify'
import { Marked } from 'marked'
import { Bold, Code, Download, Eraser, FileText, FolderOpen, Italic, Strikethrough } from 'lucide-react'
import { CopyButton, download, toast } from '../../ui'

const example = [
  '# 周末计划',
  '',
  '> 慢下来，享受每一刻。',
  '',
  '- [x] 买一束鲜花',
  '- [ ] 读完 **一本书**',
  '- [ ] 骑车去公园',
  '',
  '| 时间 | 安排 |',
  '| --- | --- |',
  '| 上午 | 阅读 |',
  '| 下午 | 骑行 |',
].join('\n')

const draftKey = 'qingyu:markdown-draft'
const marks = [
  { icon: Bold, label: '加粗', syntax: '**', key: 'b' },
  { icon: Italic, label: '斜体', syntax: '*', key: 'i' },
  { icon: Strikethrough, label: '删除线', syntax: '~~' },
  { icon: Code, label: '行内代码', syntax: '`' },
]
const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

// Never give the HTML parser resource-loading tags, including during sanitization.
const markdown = new Marked({
  gfm: true,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    image: ({ text }) => '<em>〔图片' + (text ? ' · ' + escapeHtml(text) : '') + '〕</em>',
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens)
      return /^https?:\/\//i.test(href)
        ? '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' + text + '</a>'
        : text
    },
  },
})

function render(text: string) {
  if (text.length > 120_000)
    return { html: '', error: '预览与 HTML 导出支持 12 万字符以内的文稿。仍可下载 Markdown 文件。' }
  try {
    const html = DOMPurify.sanitize(markdown.parse(text, { async: false }), {
      ALLOWED_TAGS: [
        'a',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'ul',
        'ol',
        'li',
        'table',
        'thead',
        'tbody',
        'tr',
        'th',
        'td',
        'em',
        'strong',
        'code',
        'pre',
        'blockquote',
        'del',
        'input',
        'p',
        'br',
        'hr',
      ],
      ALLOWED_ATTR: ['href', 'target', 'rel', 'type', 'checked', 'disabled', 'align', 'start'],
      ALLOW_DATA_ATTR: false,
    })
    return { html, error: '' }
  } catch {
    return { html: '', error: '预览失败，请检查文稿格式或减少嵌套层级。仍可下载 Markdown 文件。' }
  }
}

function standalone(html: string) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Markdown 文稿</title>
<style>
body { color: #253044; max-width: 46rem; margin: 3rem auto; padding-inline: 1rem; font: 16px/1.8 system-ui, sans-serif; overflow-wrap: anywhere; }
pre, code { background: #f2f5fa; border-radius: 6px; padding: .15em .3em }
pre { padding: 1em; overflow: auto }
blockquote { margin-inline: 0; padding: .1em 1em; border-left: 4px solid #9eb7e3; color: #546786 }
table { border-collapse: collapse }
th, td { border: 1px solid #cad3df; padding: .4em .75em }
a { color: #1f58b9 }
</style></head>
<body>${html}</body>
</html>`
}

function readDraft() {
  try {
    return localStorage.getItem(draftKey)
  } catch {
    return null
  }
}

export default function Markdown() {
  const id = useId()
  const editor = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [draft] = useState(readDraft)
  const [save, setSave] = useState(draft !== null)
  const [text, setText] = useState(draft ?? '')
  const result = useMemo(() => render(text), [text])
  const [storageError, setStorageError] = useState(false)

  // Save on the same input event, so closing the tool immediately loses no edits.
  function update(value: string, remember = save) {
    setText(value)
    if (!save && !remember) return
    try {
      if (remember) localStorage.setItem(draftKey, value)
      else localStorage.removeItem(draftKey)
      setSave(remember)
      setStorageError(false)
      if (!remember) toast('本地草稿已删除，编辑区内容保留', 'info')
    } catch {
      setStorageError(true)
    }
  }

  function format(syntax: string, placeholder: string) {
    const field = editor.current
    if (!field) return
    const { selectionStart: start, selectionEnd: end } = field
    const body = text.slice(start, end) || placeholder
    const wrapped =
      start >= syntax.length &&
      text.slice(start - syntax.length, start) === syntax &&
      text.slice(end, end + syntax.length) === syntax
    const first = wrapped ? start - syntax.length : start + syntax.length
    field.setRangeText(
      wrapped ? body : syntax + body + syntax,
      wrapped ? start - syntax.length : start,
      wrapped ? end + syntax.length : end,
    )
    update(field.value)
    field.focus()
    field.setSelectionRange(first, first + body.length)
  }

  async function openFile(file: File | undefined) {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) return toast('请选择 2 MB 以内的文稿', 'error')
    try {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      if (editor.current?.value === '') update(content.replace(/\r\n?/g, '\n'))
    } catch {
      toast('读取失败，请确认文稿使用 UTF-8 编码', 'error')
    }
  }

  return (
    <div className="stack">
      <div className="row">
        <label className="check" title="关闭后删除本机草稿，保留当前编辑内容">
          <input type="checkbox" checked={save} onChange={(e) => update(text, e.target.checked)} />
          自动保存到本机
        </label>
        <span className="grow" />
        {!text && (
          <>
            <input
              hidden
              ref={fileInput}
              type="file"
              accept=".md,.markdown,.txt"
              onChange={(e) => {
                void openFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <button onClick={() => fileInput.current?.click()}>
              <FolderOpen size={16} />
              打开文稿
            </button>
          </>
        )}
        {text ? (
          <button onClick={() => update('')}>
            <Eraser size={16} />
            清空
          </button>
        ) : (
          <button onClick={() => update(example)}>
            <FileText size={16} />
            填入示例
          </button>
        )}
        <CopyButton text={text} />
      </div>
      {storageError && (
        <p className="error" role="alert">
          无法更新本地草稿，请检查浏览器存储权限和空间，并下载文稿。
        </p>
      )}
      <div className="grid2 txt-editor">
        <div className="txt-source">
          <div className="txt-toolbar">
            <label className="grow" htmlFor={id}>
              Markdown 源码
            </label>
            {marks.map(({ icon: Icon, label, syntax }) => (
              <button
                key={syntax}
                className="ghost"
                aria-label={label}
                title={label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => format(syntax, label)}
              >
                <Icon size={16} />
              </button>
            ))}
          </div>
          <textarea
            id={id}
            ref={editor}
            rows={14}
            className="mono"
            value={text}
            spellCheck={false}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
              const mark = marks.find((m) => m.key === e.key.toLowerCase())
              if (!mark) return
              e.preventDefault()
              format(mark.syntax, mark.label)
            }}
            placeholder={'# 标题\n\n在这里开始写作…'}
            onChange={(e) => update(e.target.value)}
          />
        </div>
        <div className="txt-preview">
          <span>实时预览</span>
          <article aria-label="实时预览" className="txt-document">
            {result.error ? (
              <p className="error" role="alert">
                {result.error}
              </p>
            ) : result.html ? (
              <div dangerouslySetInnerHTML={{ __html: result.html }} />
            ) : (
              <p className="muted">支持表格、任务列表和代码块</p>
            )}
          </article>
        </div>
      </div>
      <div className="row">
        <span className="txt-hint grow muted">预览与 HTML 导出会转义原始 HTML，图片仅显示说明文字。</span>
        <button disabled={!text} onClick={() => download(text, '文稿.md', 'text/markdown;charset=utf-8')}>
          <Download size={16} />
          下载 .md
        </button>
        <button
          className="primary"
          disabled={!result.html}
          onClick={() => download(standalone(result.html), '文稿.html', 'text/html;charset=utf-8')}
        >
          <Download size={16} />
          导出 HTML
        </button>
      </div>
      {save && !storageError && (
        <span className="muted">草稿已保存在此浏览器。关闭自动保存后将删除本机草稿。</span>
      )}
    </div>
  )
}
