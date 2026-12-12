import type { Job, Reply } from './model'

export async function runWorker(job: Job, signal: AbortSignal, progress: (text: string) => void) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./files.worker.ts', import.meta.url), { type: 'module' })
  let stop: () => void = () => {}
  try {
    return await new Promise<Blob | number[]>((resolve, reject) => {
      stop = () => reject(signal.reason)
      signal.addEventListener('abort', stop, { once: true })
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        switch (data.kind) {
          case 'done':
            return resolve(data.blob)
          case 'inspected':
            return resolve(data.counts)
          case 'progress':
            return progress(data.message)
          case 'error':
            return reject(new Error(data.message))
        }
      }
      worker.onerror = worker.onmessageerror = () =>
        reject(new Error('后台处理程序不可用，请刷新页面后重试'))
      worker.postMessage(job)
    })
  } finally {
    signal.removeEventListener('abort', stop)
    worker.terminate()
  }
}
