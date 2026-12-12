import { catalog, toolById, type Section, type Tool } from './catalog'

// The small, fixed set of names does not need a general pinyin library at runtime.
const readings: Record<string, string> = {
  json: 'JSON ge shi hua',
  'image-compress': 'tu pian ya suo',
  'pdf-merge': 'PDF he bing',
  qrcode: 'er wei ma sheng cheng',
  timestamp: 'shi jian chuo zhuan huan',
  markdown: 'Markdown bian ji qi',
  color: 'yan se zhuan huan',
  password: 'mi ma sheng cheng qi',
  'image-stitch': 'tu pian pin jie',
  'qr-scan': 'er wei ma shi bie',
  'pdf-organize': 'PDF ye mian zheng li',
  'world-clock': 'shi jie shi zhong',
  'table-md': 'biao ge zhuan Markdown',
  'yaml-json': 'YAML yu JSON hu zhuan',
  base64: 'Base64 bian jie ma',
  'image-convert': 'tu pian ge shi zhuan huan',
  'text-diff': 'wen ben dui bi',
  regex: 'zheng ze biao da shi',
  'pdf-split': 'PDF chai fen',
  'image-resize': 'tu pian suo fang',
  units: 'dan wei huan suan',
  palette: 'tu pian qu se',
  url: 'URL bian jie ma',
  'csv-json': 'CSV yu JSON hu zhuan',
  'images-pdf': 'tu pian zhuan PDF',
  'pdf-images': 'PDF zhuan tu pian',
  'pdf-rotate': 'PDF xuan zhuan',
  zip: 'ZIP ya suo',
  'image-crop': 'tu pian cai jian',
  watermark: 'tu pian jia shui yin',
  'image-base64': 'tu pian yu Base64 hu zhuan',
  'word-count': 'zi shu tong ji',
  case: 'da xiao xie zhuan huan',
  lines: 'wen ben hang chu li',
  replace: 'cha zhao ti huan',
  gradient: 'jian bian se sheng cheng',
  contrast: 'yan se dui bi du',
  favicon: 'wang zhan tu biao sheng cheng',
  uuid: 'UUID sheng cheng qi',
  date: 'ri qi ji suan',
  timer: 'zhuan zhu ji shi qi',
  calculator: 'ke xue ji suan qi',
}
const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
const index = catalog.map((tool) => {
  const words = (readings[tool.id] ?? '').split(' ')
  return {
    tool,
    name: normalize(tool.name),
    id: normalize(tool.id),
    full: normalize(words.join('')),
    initials: normalize(words.map((w) => (/^[A-Z]/.test(w) ? w : w[0])).join('')),
    extra: [tool.desc, tool.category, ...tool.keys.split(' ')].map(normalize),
  }
})

function score(entry: (typeof index)[number], term: string) {
  if (entry.name === term || entry.id === term) return 12
  if (entry.name.startsWith(term)) return 10
  if (entry.name.includes(term)) return 8
  if (entry.full === term || entry.initials === term) return 7
  if (entry.id.startsWith(term) || entry.extra.includes(term)) return 6
  if (entry.id.includes(term) || entry.extra.some((key) => key.includes(term))) return 5
  if (term.length >= 2 && (entry.full.includes(term) || entry.initials.startsWith(term))) return 4
  return 0
}

export const sortOptions = ['默认排序', '名称排序', '最近使用', '新工具优先'] as const
export function filterTools(
  query: string,
  section: Section,
  favorites: string[],
  recent: string[],
  sort: string,
) {
  let tools: Tool[]
  if (query.trim()) {
    const terms = [...new Set(query.trim().split(/\s+/).map(normalize).filter(Boolean))]
    tools = index
      .map((entry) => {
        const scores = terms.map((t) => score(entry, t))
        return {
          tool: entry.tool,
          rank: scores.every(Boolean) ? scores.reduce<number>((n, s) => n + s, 0) : 0,
        }
      })
      .filter((match) => match.rank > 0)
      .sort((a, b) => b.rank - a.rank)
      .map((match) => match.tool)
  } else if (section === 'favorite' || section === 'recent') {
    tools = (section === 'recent' ? recent : favorites).map((id) => toolById.get(id)!).filter(Boolean)
  } else {
    tools = catalog.filter((t) => section === 'all' || t.group === section)
  }
  if (sort === sortOptions[1]) tools.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  if (sort === sortOptions[2]) {
    const order = new Map(recent.map((id, i) => [id, i]))
    tools.sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity))
  }
  if (sort === sortOptions[3]) tools.sort((a, b) => Number(b.added) - Number(a.added))
  return tools
}
