import { useEffect, useMemo, useState } from 'react'
import { JsonIssue } from './codecs'

type BackgroundConversion = {
  worker: () => Worker
  limit: number
  reverseSample: string
}
export type Conversion = ((input: string, reverse: boolean) => string) | BackgroundConversion
export type Result = { text: string; error?: string; offset?: number; pending?: boolean }

export function useConversion(convert: Conversion, input: string, reverse: boolean): Result {
  const [last, setLast] = useState<{ input: string; reverse: boolean; result: Result }>()
  useEffect(() => {
    if (!input || typeof convert === 'function' || input.length > convert.limit) return
    let worker: Worker | undefined
    let timeout: number | undefined
    let stopped = false
    function stop() {
      stopped = true
      window.clearTimeout(timeout)
      worker?.terminate()
    }
    function finish(result: Result) {
      if (stopped) return
      stop()
      setLast({ input, reverse, result })
    }
    const delay = window.setTimeout(() => {
      const failure = { text: '', error: '暂时无法启动转换，请刷新后重试。' }
      try {
        worker = convert.worker()
        worker.onmessage = (event: MessageEvent<Result>) => finish(event.data)
        worker.onerror = () => finish(failure)
        timeout = window.setTimeout(
          () => finish({ text: '', error: '转换超时，已停止处理。请减少内容或简化嵌套。' }),
          3000,
        )
        worker.postMessage({ input, reverse })
      } catch {
        finish(failure)
      }
    }, 200)
    return () => {
      window.clearTimeout(delay)
      stop()
    }
  }, [convert, input, reverse])

  return useMemo(() => {
    if (!input) return { text: '' }
    const limit = typeof convert === 'function' ? 2_000_000 : convert.limit
    if (input.length > limit) return { text: '', error: `单次最多处理 ${limit / 10000} 万字符，请拆分内容` }
    if (typeof convert !== 'function') {
      return last?.input === input && last.reverse === reverse ? last.result : { text: '', pending: true }
    }
    try {
      return { text: convert(input, reverse) }
    } catch (error) {
      return {
        text: '',
        error: error instanceof Error ? error.message : '请检查输入内容',
        offset: error instanceof JsonIssue ? error.offset : undefined,
      }
    }
  }, [convert, input, reverse, last])
}
