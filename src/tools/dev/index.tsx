import { useRef, useState, type ComponentType, type ReactNode } from 'react'
import { ArrowLeftRight, CheckCircle2, Download, FileInput, TriangleAlert } from 'lucide-react'
import { CopyButton, download, toast } from '../../ui'
import { base64, csvJson, formatJson, url } from './codecs'
import { useConversion, type Conversion } from './conversion'
import { RegexTool } from './regex'
import { Timestamp } from './timestamp'
import './dev.css'

type WorkbenchProps = {
  modes: [string, string]
  names: [string, string]
  sample: string
  convert: Conversion
  hint: (reverse: boolean) => string
  options: (reverse: boolean) => ReactNode
  formatOnly?: boolean
}

function Workbench({ modes, names, sample, convert, hint, options, formatOnly }: WorkbenchProps) {
  const [input, setInput] = useState('')
  const [reverse, setReverse] = useState(false)
  const editor = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [from, to] = reverse ? [names[1], names[0]] : names
  const result = useConversion(convert, input, reverse)

  async function load(file?: File) {
    if (!file) return
    if (typeof convert !== 'function' && file.size > convert.limit * 4)
      return toast('文件过大，请拆分后再试', 'error')
    if (file.size > 8_000_000) return toast('文件过大，请拆分后再试', 'error')
    try {
      setInput(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
    } catch {
      toast('无法读取文件，请选择 UTF-8 文本', 'error')
    }
  }

  function save() {
    if (to === 'CSV') download('\uFEFF' + result.text, 'data.csv', 'text/csv;charset=utf-8')
    else if (to === 'JSON') download(result.text, 'data.json', 'application/json;charset=utf-8')
    else if (to === 'YAML') download(result.text, 'data.yaml', 'application/yaml;charset=utf-8')
    else download(result.text, 'result.txt', 'text/plain;charset=utf-8')
  }

  function locateError() {
    if (!editor.current || result.offset === undefined) return
    const field = editor.current
    const position = input.slice(0, result.offset).replace(/\r\n/g, '\n').length
    field.focus()
    field.setSelectionRange(position, position + 1)
    const row = field.value.slice(0, position).split('\n').length
    field.scrollTop = Math.max(
      0,
      row * parseFloat(getComputedStyle(field).lineHeight) - field.clientHeight / 2,
    )
  }

  function loadSample() {
    try {
      if (!reverse || formatOnly) setInput(sample)
      else setInput(typeof convert === 'function' ? convert(sample, false) : convert.reverseSample)
    } catch {
      setInput(sample)
      setReverse(false)
    }
  }

  return (
    <div className="stack dev-workbench">
      <div className="row">
        <div className="dev-tabs" role="group" aria-label="操作模式">
          {modes.map((title, index) => (
            <button
              key={title}
              type="button"
              aria-pressed={reverse === Boolean(index)}
              onClick={() => setReverse(Boolean(index))}
            >
              {title}
            </button>
          ))}
        </div>
        <div className="grow" />
        {options(reverse)}
      </div>
      <div className="grid2">
        <div className="dev-editor">
          <div className="row dev-editor-tools">
            <strong className="grow">{from}输入</strong>
            <input
              hidden
              type="file"
              ref={fileInput}
              accept={
                from === 'YAML'
                  ? '.yaml,.yml,.txt,application/yaml,text/yaml'
                  : '.json,.txt,.csv,.tsv,text/*'
              }
              onChange={(event) => {
                void load(event.target.files?.[0])
                event.target.value = ''
              }}
            />
            <button className="ghost" onClick={() => fileInput.current?.click()}>
              <FileInput size={15} />
              导入
            </button>
            <button className="ghost" onClick={loadSample}>
              示例
            </button>
            <button
              className="ghost"
              disabled={!input}
              onClick={() => {
                setInput('')
                editor.current?.focus()
              }}
            >
              清空
            </button>
          </div>
          <textarea
            ref={editor}
            className="mono"
            aria-label={from + '输入'}
            rows={11}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={`粘贴${from}，或点击「示例」试用`}
          />
        </div>
        <div className="dev-editor">
          <div className="row dev-editor-tools">
            <strong className="grow">{to}输出</strong>
            {!formatOnly && (
              <button
                className="ghost"
                title="将输出作为输入并切换方向"
                aria-label="反向转换"
                disabled={!result.text}
                onClick={() => {
                  setInput(result.text)
                  setReverse(!reverse)
                }}
              >
                <ArrowLeftRight size={16} />
              </button>
            )}
            <button
              className="ghost"
              aria-label="下载结果"
              title="下载结果"
              disabled={!result.text}
              onClick={save}
            >
              <Download size={16} />
            </button>
            <CopyButton text={result.text} />
          </div>
          <textarea
            className="mono"
            aria-label={to + '输出'}
            rows={11}
            spellCheck={false}
            readOnly
            value={result.text}
            placeholder={result.error ? '请先修正输入内容' : '转换结果将实时显示在这里'}
          />
        </div>
      </div>
      {result.pending ? (
        <p className="muted" role="status">
          转换中…
        </p>
      ) : result.error ? (
        <div className="row error" role="alert">
          <TriangleAlert size={17} />
          <span className="grow">{result.error}</span>
          {result.offset !== undefined && <button onClick={locateError}>定位错误</button>}
        </div>
      ) : (
        <div className="row muted">
          {input && (
            <span className="dev-ok">
              <CheckCircle2 size={15} />
              {formatOnly ? 'JSON 验证通过' : '转换成功'}
            </span>
          )}
          <span>{hint(reverse)}</span>
        </div>
      )}
    </div>
  )
}

function Json() {
  const [indent, setIndent] = useState('  ')
  return (
    <Workbench
      modes={['格式化', '压缩']}
      names={['JSON', 'JSON']}
      formatOnly
      sample={
        '{"name":"示例项目","active":true,"id":9007199254740993,"tags":["前端","设计"],"stats":{"visits":128}}'
      }
      convert={(text, compact) => formatJson(text, compact ? '' : indent)}
      hint={() => '实时校验语法，保留原始键顺序和长整数精度。'}
      options={(compact) => (
        <select
          className="dev-select"
          aria-label="缩进"
          value={indent}
          disabled={compact}
          onChange={(e) => setIndent(e.target.value)}
        >
          <option value="  ">2 个空格</option>
          <option value="    ">4 个空格</option>
          <option value={'\t'}>制表符</option>
        </select>
      )}
    />
  )
}

function Base64() {
  const [urlSafe, setUrlSafe] = useState(false)
  return (
    <Workbench
      modes={['编码', '解码']}
      names={['文本', 'Base64']}
      sample="你好，世界！🌏"
      convert={(text, reverse) => base64(text, reverse, urlSafe)}
      hint={() =>
        urlSafe ? 'URL 安全模式使用 - 和 _，编码时省略末尾的 =。' : '支持中文、换行与表情等 UTF-8 文本。'
      }
      options={() => (
        <label className="check">
          <input type="checkbox" checked={urlSafe} onChange={(e) => setUrlSafe(e.target.checked)} />
          URL 安全模式
        </label>
      )}
    />
  )
}

function Url() {
  const [kind, setKind] = useState('part')
  return (
    <Workbench
      modes={['编码', '解码']}
      names={['文本', 'URL 编码']}
      sample="https://example.com/search?q=夏日 海岸&lang=中文"
      convert={(text, reverse) => url(text, reverse, kind)}
      hint={() =>
        kind === 'part'
          ? '适用于单个参数值，保留空格的 %20 编码。'
          : kind === 'form'
            ? '用于表单参数值，空格编码为 +，加号编码为 %2B。'
            : '使用 encodeURI 和 decodeURI，保留网址中的 : / ? & 等分隔符。'
      }
      options={() => (
        <select
          className="dev-select"
          aria-label="编码范围"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="part">单个参数</option>
          <option value="whole">完整网址</option>
          <option value="form">表单参数</option>
        </select>
      )}
    />
  )
}

function CsvJson() {
  const [delimiter, setDelimiter] = useState(',')
  const [safe, setSafe] = useState(true)
  return (
    <Workbench
      modes={['CSV → JSON', 'JSON → CSV']}
      names={['CSV', 'JSON']}
      sample={
        ['城市', '天气', '气温'].join(delimiter) +
        '\n' +
        ['上海', '多云', '22'].join(delimiter) +
        '\n' +
        ['杭州', '晴', '25'].join(delimiter)
      }
      convert={(text, reverse) => csvJson(text, reverse, delimiter, safe)}
      hint={(reverse) =>
        reverse
          ? '输入对象数组。开启防公式注入时，疑似公式的单元格会添加单引号前缀。'
          : '首行作为列名，所有值均以字符串保存，避免丢失开头的零。'
      }
      options={(reverse) => (
        <>
          {reverse && (
            <label className="check">
              <input type="checkbox" checked={safe} onChange={(e) => setSafe(e.target.checked)} />
              防公式注入
            </label>
          )}
          <select
            className="dev-select"
            aria-label="分隔符"
            value={delimiter}
            onChange={(e) => setDelimiter(e.target.value)}
          >
            <option value=",">逗号</option>
            <option value=";">分号</option>
            <option value={'\t'}>制表符</option>
          </select>
        </>
      )}
    />
  )
}

const yamlConversion = {
  worker: () => new Worker(new URL('./yaml.worker.ts', import.meta.url), { type: 'module' }),
  limit: 150_000,
  reverseSample: JSON.stringify(
    { project: '海岸', active: true, tags: ['前端', '设计'], version: '1.0' },
    null,
    2,
  ),
}

function YamlJson() {
  return (
    <Workbench
      modes={['YAML → JSON', 'JSON → YAML']}
      names={['YAML', 'JSON']}
      sample={'project: 海岸\nactive: true\ntags:\n  - 前端\n  - 设计\nversion: "1.0"'}
      convert={yamlConversion}
      options={() => <span className="muted">YAML 1.2 · 最多 15 万字符</span>}
      hint={(reverse) =>
        reverse
          ? '使用两个空格缩进，保留字符串、数字、布尔值与空值的类型。'
          : '仅转换单份文档。别名将展开，注释不会写入 JSON。编号等文本请加引号。'
      }
    />
  )
}

export const tools: Record<string, ComponentType> = {
  json: Json,
  regex: RegexTool,
  base64: Base64,
  url: Url,
  timestamp: Timestamp,
  'csv-json': CsvJson,
  'yaml-json': YamlJson,
}
