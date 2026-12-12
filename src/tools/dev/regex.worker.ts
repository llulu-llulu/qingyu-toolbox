export type Match = {
  start: number
  end: number
  groups: { name: string; value?: string }[]
  more: boolean
}
export type RegexResult = {
  matches: Match[]
  limited?: boolean
  error?: string
}
type Request = { pattern: string; flags: string; text: string }

function run({ pattern, flags, text }: Request): RegexResult {
  const re = new RegExp(pattern, flags)
  // matchAll advances correctly even for zero-width matches in Unicode mode.
  const stream = re.global ? text.matchAll(re) : [re.exec(text)]
  const matches: Match[] = []
  const limit = 250
  for (const hit of stream) {
    if (!hit || hit.index === undefined) break
    if (matches.length === limit) return { matches, limited: true }
    const groups = hit.slice(1, 17).map((value, i) => ({ name: '$' + (i + 1), value: shorten(value) }))
    const named = Object.entries(hit.groups ?? {})
    for (const [key, value] of named.slice(0, 16)) groups.push({ name: key, value: shorten(value) })
    matches.push({
      start: hit.index,
      end: hit.index + hit[0].length,
      groups,
      more: hit.length > 17 || named.length > 16,
    })
  }
  return { matches }
}

function shorten(value?: string) {
  return value && value.length > 150 ? value.slice(0, 150) + '…' : value
}

self.onmessage = (event: MessageEvent<Request>) => {
  try {
    self.postMessage(run(event.data))
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 350) : ''
    self.postMessage({ matches: [], error: '正则表达式无效 · ' + message })
  }
}
