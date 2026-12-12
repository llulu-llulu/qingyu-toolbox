import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { CopyButton, download } from '../../ui'
import { detect, ext, message, Single, size, stem, usePhoto, type Photo } from './shared'

function Preview({ photo }: { photo: Photo }) {
  return (
    <div className="im-stage">
      <img className="im-thumbnail" src={photo.url} alt="图片预览" />
    </div>
  )
}

function Encode({ photo }: { photo: Photo }) {
  const [value, setValue] = useState('')
  const [prefix, setPrefix] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    const reader = new FileReader()
    reader.onload = () => setValue(String(reader.result))
    reader.onerror = () => setError('读取失败，请重新选择图片')
    reader.readAsDataURL(photo.file)
    return () => reader.abort()
  }, [photo])
  const text = prefix ? value : value.slice(value.indexOf(',') + 1)
  const preview = text.length > 8000 ? text.slice(0, 8000) + '…' : text
  return (
    <>
      <Preview photo={photo} />
      <div className="row">
        <label className="check grow">
          <input type="checkbox" checked={prefix} onChange={(e) => setPrefix(e.target.checked)} />
          包含 Data URL 前缀
        </label>
        <span className="muted">{text.length.toLocaleString()} 字符</span>
      </div>
      <textarea readOnly aria-label="Base64 结果" className="mono" value={preview} rows={5} />
      {preview !== text && <p className="muted">仅预览前 8,000 个字符。下方按钮可复制或下载完整内容。</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <CopyButton text={text} />
        <button disabled={!text} onClick={() => download(text, stem(photo) + '.txt')}>
          <Download size={16} />
          下载 TXT
        </button>
      </div>
    </>
  )
}

function Decode() {
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const version = useRef(0)
  const { photo, error: readError, busy, load, clear } = usePhoto()
  function reset(text: string) {
    version.current++
    setReading(false)
    setError('')
    clear()
    setInput(text)
  }
  async function convert() {
    const id = ++version.current
    setError('')
    setReading(true)
    try {
      const body = input
        .trim()
        .replace(/^data:[^,]*;base64,/i, '')
        .replace(/\s/g, '')
      if (body.length > 55924056) throw new Error('图片请勿超过 40 MB')
      if (!body || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) throw new Error('Base64 格式错误，请检查输入内容')
      let bytes: Uint8Array<ArrayBuffer>
      try {
        if (typeof Uint8Array.fromBase64 === 'function') bytes = Uint8Array.fromBase64(body)
        else {
          const raw = atob(body)
          bytes = new Uint8Array(raw.length)
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
        }
      } catch {
        throw new Error('Base64 格式错误，请检查输入内容')
      }
      const blob = new Blob([bytes])
      const type = await detect(blob)
      if (version.current === id)
        await load(new File([blob], 'image.' + ext(type), { type: 'image/' + type }))
    } catch (e) {
      if (version.current === id) setError(message(e))
    } finally {
      if (version.current === id) setReading(false)
    }
  }
  return (
    <>
      <label>
        Base64 内容
        <textarea
          className="mono"
          value={input}
          placeholder="粘贴 Base64 字符串或 data:image/... 开头的图片地址"
          rows={5}
          onChange={(e) => reset(e.target.value)}
        />
      </label>
      <div className="row">
        <button className="primary" disabled={!input.trim() || reading || busy} onClick={convert}>
          解析图片
        </button>
        <button onClick={() => reset('')}>清空</button>
      </div>
      {(error || readError) && (
        <p className="error" role="alert">
          {error || readError}
        </p>
      )}
      {photo && (
        <>
          <Preview photo={photo} />
          <div className="row">
            <strong className="grow">
              {photo.type.toUpperCase()} · {photo.width} × {photo.height} px · {size(photo.file.size)}
            </strong>
            <button className="primary" onClick={() => download(photo.file, photo.file.name)}>
              <Download size={16} />
              下载图片
            </button>
          </div>
        </>
      )}
    </>
  )
}

export function Base64() {
  const [reverse, setReverse] = useState(false)
  return (
    <div className="stack">
      <div className="row im-presets">
        <button aria-pressed={!reverse} onClick={() => setReverse(false)}>
          图片转 Base64
        </button>
        <button aria-pressed={reverse} onClick={() => setReverse(true)}>
          Base64 转图片
        </button>
      </div>
      {reverse ? <Decode /> : <Single>{(photo) => <Encode photo={photo} />}</Single>}
    </div>
  )
}
