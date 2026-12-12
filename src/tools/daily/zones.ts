// City names stay separate from IANA identifiers so cities sharing a zone are searchable.
export const cities: Record<string, [zone: string, aliases: string]> = {
  北京: ['Asia/Shanghai', 'beijing 中国'],
  纽约: ['America/New_York', 'new york 美国'],
  伦敦: ['Europe/London', 'london 英国'],
  东京: ['Asia/Tokyo', 'tokyo 日本'],
  悉尼: ['Australia/Sydney', 'sydney 澳大利亚'],
  洛杉矶: ['America/Los_Angeles', 'los angeles 美国'],
  新加坡: ['Asia/Singapore', 'singapore'],
  巴黎: ['Europe/Paris', 'paris 法国'],
  本地: [Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', 'local 系统'],
  UTC: ['UTC', '协调世界时 gmt'],
  上海: ['Asia/Shanghai', 'shanghai 中国'],
  广州: ['Asia/Shanghai', 'guangzhou 中国'],
  深圳: ['Asia/Shanghai', 'shenzhen 中国'],
  香港: ['Asia/Hong_Kong', 'hong kong 中国'],
  澳门: ['Asia/Macau', 'macau macao 中国'],
  台北: ['Asia/Taipei', 'taipei 中国'],
  首尔: ['Asia/Seoul', 'seoul 韩国'],
  吉隆坡: ['Asia/Kuala_Lumpur', 'kuala lumpur 马来西亚'],
  曼谷: ['Asia/Bangkok', 'bangkok 泰国'],
  河内: ['Asia/Ho_Chi_Minh', 'hanoi 越南'],
  胡志明市: ['Asia/Ho_Chi_Minh', 'ho chi minh 越南'],
  雅加达: ['Asia/Jakarta', 'jakarta 印度尼西亚 印尼'],
  马尼拉: ['Asia/Manila', 'manila 菲律宾'],
  新德里: ['Asia/Kolkata', 'new delhi 印度'],
  孟买: ['Asia/Kolkata', 'mumbai 印度'],
  加德满都: ['Asia/Kathmandu', 'kathmandu 尼泊尔'],
  迪拜: ['Asia/Dubai', 'dubai 阿联酋'],
  利雅得: ['Asia/Riyadh', 'riyadh 沙特'],
  伊斯坦布尔: ['Europe/Istanbul', 'istanbul 土耳其'],
  莫斯科: ['Europe/Moscow', 'moscow 俄罗斯'],
  柏林: ['Europe/Berlin', 'berlin 德国'],
  法兰克福: ['Europe/Berlin', 'frankfurt 德国'],
  马德里: ['Europe/Madrid', 'madrid 西班牙'],
  罗马: ['Europe/Rome', 'rome 意大利'],
  苏黎世: ['Europe/Zurich', 'zurich 瑞士'],
  阿姆斯特丹: ['Europe/Amsterdam', 'amsterdam 荷兰'],
  里斯本: ['Europe/Lisbon', 'lisbon 葡萄牙'],
  都柏林: ['Europe/Dublin', 'dublin 爱尔兰'],
  布鲁塞尔: ['Europe/Brussels', 'brussels 比利时'],
  哥本哈根: ['Europe/Copenhagen', 'copenhagen 丹麦'],
  斯德哥尔摩: ['Europe/Stockholm', 'stockholm 瑞典'],
  奥斯陆: ['Europe/Oslo', 'oslo 挪威'],
  赫尔辛基: ['Europe/Helsinki', 'helsinki 芬兰'],
  维也纳: ['Europe/Vienna', 'vienna 奥地利'],
  雅典: ['Europe/Athens', 'athens 希腊'],
  华沙: ['Europe/Warsaw', 'warsaw 波兰'],
  开罗: ['Africa/Cairo', 'cairo 埃及'],
  内罗毕: ['Africa/Nairobi', 'nairobi 肯尼亚'],
  约翰内斯堡: ['Africa/Johannesburg', 'johannesburg 南非'],
  拉各斯: ['Africa/Lagos', 'lagos 尼日利亚'],
  墨尔本: ['Australia/Melbourne', 'melbourne 澳大利亚'],
  布里斯班: ['Australia/Brisbane', 'brisbane 澳大利亚'],
  阿德莱德: ['Australia/Adelaide', 'adelaide 澳大利亚'],
  珀斯: ['Australia/Perth', 'perth 澳大利亚'],
  奥克兰: ['Pacific/Auckland', 'auckland 新西兰'],
  檀香山: ['Pacific/Honolulu', 'honolulu 夏威夷 美国 hawaii'],
  旧金山: ['America/Los_Angeles', 'san francisco 美国 三藩市'],
  西雅图: ['America/Los_Angeles', 'seattle 美国'],
  波士顿: ['America/New_York', 'boston 美国'],
  华盛顿: ['America/New_York', 'washington 美国'],
  芝加哥: ['America/Chicago', 'chicago 美国'],
  丹佛: ['America/Denver', 'denver 美国'],
  凤凰城: ['America/Phoenix', 'phoenix 美国'],
  迈阿密: ['America/New_York', 'miami 美国'],
  温哥华: ['America/Vancouver', 'vancouver 加拿大'],
  多伦多: ['America/Toronto', 'toronto 加拿大'],
  蒙特利尔: ['America/Toronto', 'montreal 加拿大'],
  墨西哥城: ['America/Mexico_City', 'mexico city 墨西哥'],
  圣保罗: ['America/Sao_Paulo', 'sao paulo 巴西'],
  布宜诺斯艾利斯: ['America/Argentina/Buenos_Aires', 'buenos aires 阿根廷'],
  利马: ['America/Lima', 'lima 秘鲁'],
  圣地亚哥: ['America/Santiago', 'santiago 智利'],
}

export const minute = 60_000
const day = minute * 1440
const formats = new Map<string, Intl.DateTimeFormat>()

export function localTime(city: string, instant: number) {
  const zone = cities[city][0]
  let formatter = formats.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('zh-CN', {
      timeZone: zone,
      timeZoneName: 'long',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formats.set(zone, formatter)
  }
  const p = Object.fromEntries(formatter.formatToParts(instant).map(({ type, value }) => [type, value]))
  const date = [p.year, p.month, p.day].join('-')
  const time = p.hour + ':' + p.minute
  const midnight = Date.UTC(+p.year, +p.month - 1, +p.day)
  const clock = +p.hour * 60 + +p.minute
  const offset = Math.round((midnight + clock * minute + +p.second * 1000 - instant) / minute)
  return { city, date, time, seconds: p.second, midnight, clock, offset, zoneName: p.timeZoneName }
}

// A clock reading can map to zero or two instants around a DST transition.
// Probe offsets on both sides, then round-trip all candidates against the requested civil time.
export function resolveTime(city: string, date: string, time: string) {
  const wall = Date.parse(date + 'T' + time + ':00Z')
  if (!Number.isFinite(wall)) return []
  const offsets = new Set([-day, 0, day].map((delta) => localTime(city, wall + delta).offset))
  return [...offsets]
    .map((offset) => wall - offset * minute)
    .filter((instant) => {
      const reading = localTime(city, instant)
      return reading.date === date && reading.time === time
    })
    .sort((a, b) => a - b)
}

export function utcLabel(minutes: number) {
  const abs = Math.abs(minutes)
  const pad = (n: number) => String(n).padStart(2, '0')
  return 'UTC' + (minutes < 0 ? '−' : '+') + pad(Math.floor(abs / 60)) + ':' + pad(abs % 60)
}

export function compareClock(city: ReturnType<typeof localTime>, base: ReturnType<typeof localTime>) {
  const days = (city.midnight - base.midnight) / day
  const delta = city.offset - base.offset
  const gap = Math.abs(delta)
  const dateShift =
    days === 0
      ? ''
      : days === -1
        ? '前一天'
        : days === 1
          ? '后一天'
          : (days > 0 ? '后' : '前') + Math.abs(days) + ' 天'
  const amount = [gap >= 60 && Math.floor(gap / 60) + ' 小时', gap % 60 !== 0 && (gap % 60) + ' 分钟']
    .filter(Boolean)
    .join(' ')
  const difference = delta === 0 ? '无时差' : (delta > 0 ? '快 ' : '慢 ') + amount
  return { dateShift, difference }
}
