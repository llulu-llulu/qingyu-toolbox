export type Mode =
  'pdf-merge' | 'pdf-split' | 'pdf-rotate' | 'images-pdf' | 'pdf-images' | 'zip' | 'pdf-organize'
export type Layout = 'auto' | 'portrait' | 'landscape' | 'original'
export type Quality = 0 | 1 | 6 | 9
export type Sheet = { index: number; angle: number; removed: boolean }
export const originalOrder = (count: number): Sheet[] =>
  Array.from({ length: count }, (_, index) => ({ index, angle: 0, removed: false }))

export type Job =
  | { op: 'inspect' | 'pdf-merge'; files: File[] }
  | { op: 'pdf-organize'; file: File; pages: Sheet[] }
  | { op: 'pdf-split'; file: File; pages: number[]; separate: boolean }
  | { op: 'pdf-rotate'; file: File; pages: number[]; angle: number }
  | { op: 'images-pdf'; files: File[]; layout: Layout; margin: number }
  | { op: 'zip'; files: File[]; level: Quality }

export type Reply =
  | { kind: 'progress'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'inspected'; counts: number[] }
  | { kind: 'done'; blob: Blob }

export function sizeLabel(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  const i = Math.min(3, Math.floor(Math.log(bytes) / Math.log(1024)))
  return (bytes / 1024 ** i).toFixed(1) + ' ' + ['B', 'KB', 'MB', 'GB'][i]
}

export function safeName(name: string) {
  return name
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim()
    .replace(/[. ]+$/g, '')
}

export function pageName(index: number, count: number) {
  return '第' + String(index + 1).padStart(Math.max(2, String(count).length), '0') + '页'
}

/** Select in input order. The returned indices are zero-based for pdf-lib. */
export function parsePages(value: string, total: number): { pages: number[]; error?: string } {
  const normalized = value
    .normalize('NFKC')
    .trim()
    .replace(/[—–~至]/g, '-')
  if (!normalized) return { pages: Array.from({ length: total }, (_, index) => index) }
  const indices = new Set<number>()
  for (const part of normalized.split(/[,、;]/)) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part)
    if (!match) return { pages: [], error: '请输入页码或连续范围，用逗号分隔，如 1, 3-5' }
    const first = Number(match[1])
    const last = Number(match[2] ?? match[1])
    if (first < 1 || last < 1 || first > total || last > total) {
      return { pages: [], error: '页码超出范围，这份 PDF 共 ' + total + ' 页' }
    }
    if (last < first) return { pages: [], error: '请将范围内较小的页码写在前面' }
    for (let i = first; i <= last; i++) indices.add(i - 1)
  }
  return { pages: Array.from(indices) }
}
