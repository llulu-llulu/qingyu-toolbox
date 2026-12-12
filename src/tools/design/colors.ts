export type Triplet = [number, number, number]

export function hexFromRgb(rgb: Triplet) {
  return (
    '#' +
    rgb
      .map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}

export function parseHex(input: string): string | undefined {
  const value = input.trim().replace(/^#/, '')
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return
  const hex = value.length === 3 ? value.replace(/./g, '$&$&') : value
  return '#' + hex.toUpperCase()
}

export function rgbFromHex(hex: string): Triplet {
  const n = Number.parseInt(hex.slice(1), 16)
  return [n >>> 16, (n >>> 8) & 255, n & 255]
}

export function hslFromRgb([red, green, blue]: Triplet): Triplet {
  const r = red / 255,
    g = green / 255,
    b = blue / 255
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b)
  const l = (max + min) / 2,
    d = max - min
  if (!d) return [0, 0, l * 100]
  const factor = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(factor * 60 + 360) % 360, (d / (1 - Math.abs(2 * l - 1))) * 100, l * 100]
}

export function rgbFromHsl([h, s, l]: Triplet): Triplet {
  const lightness = l / 100
  const a = (s / 100) * Math.min(lightness, 1 - lightness)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    return 255 * (lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  }
  return [channel(0), channel(8), channel(4)]
}

export function parseFunction(value: string, mode: 'RGB' | 'HSL') {
  const clean = value.trim()
  const inner = clean.match(new RegExp('^' + mode + '[(]([^()]*)[)]$', 'i'))?.[1]?.trim() ?? clean
  const parts = inner.includes(',') ? inner.split(',').map((s) => s.trim()) : inner.split(/\s+/)
  if (parts.length !== 3) return
  const values: number[] = []
  for (let i = 0; i < 3; i++) {
    const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(%|deg|°)?$/i.exec(parts[i])
    if (!match) return
    const [, raw, unit] = match
    let n = Number(raw)
    if (!Number.isFinite(n)) return
    if (mode === 'RGB') {
      if (unit && unit !== '%') return
      if (unit === '%') n = (n * 255) / 100
      if (n < 0 || n > 255) return
    } else if (i === 0) {
      if (unit === '%') return
      n = ((n % 360) + 360) % 360
    } else if ((unit && unit !== '%') || n < 0 || n > 100) return
    values.push(n)
  }
  return hexFromRgb(mode === 'RGB' ? (values as Triplet) : rgbFromHsl(values as Triplet))
}

function luminance(hex: string) {
  const [r, g, b] = rgbFromHex(hex).map((channel) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(text: string, bg: string) {
  const a = luminance(text),
    b = luminance(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

export function textOn(bg: string) {
  return contrastRatio('#FFFFFF', bg) > contrastRatio('#000000', bg) ? '#FFFFFF' : '#000000'
}

export function improveTextColor(text: string, bg: string) {
  const rgb = rgbFromHex(text)
  for (let i = 1; i <= 100; i++) {
    for (const target of [0, 255]) {
      const candidate = hexFromRgb(rgb.map((c) => c + ((target - c) * i) / 100) as Triplet)
      if (contrastRatio(candidate, bg) >= 4.5) return candidate
    }
  }
  return textOn(bg)
}

type Swatch = { color: Triplet; weight: number }
function distance(a: Triplet, b: Triplet) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
}

function accumulate(sum: Swatch, rgb: Triplet, weight: number) {
  sum.weight += weight
  for (let c = 0; c < 3; c++) sum.color[c] += rgb[c] * weight
}

function average(sum: Swatch) {
  for (let c = 0; c < 3; c++) sum.color[c] /= sum.weight
}

// Downsampled image → alpha-weighted histogram → deterministic k-means.
export function paletteFrom(data: Uint8ClampedArray, count: number) {
  const bins = new Map<number, Swatch>()
  let total = 0
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255
    if (!alpha) continue
    const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3)
    let bin = bins.get(key)
    if (!bin) {
      bin = { color: [0, 0, 0], weight: 0 }
      bins.set(key, bin)
    }
    accumulate(bin, [data[i], data[i + 1], data[i + 2]], alpha)
    total += alpha
  }
  if (!total) return []
  const samples = [...bins.values()].sort((a, b) => b.weight - a.weight)
  samples.forEach(average)
  const centers = [samples[0].color]
  const distances = new Float64Array(samples.length).fill(Infinity)
  while (centers.length < count) {
    let score = 0,
      next = 0
    const last = centers[centers.length - 1]
    for (let i = 0; i < samples.length; i++) {
      distances[i] = Math.min(distances[i], distance(samples[i].color, last))
      const candidate = distances[i] * Math.sqrt(samples[i].weight)
      if (candidate > score) {
        score = candidate
        next = i
      }
    }
    if (!score) break
    centers.push(samples[next].color)
  }
  let sums: Swatch[] = []
  for (let pass = 0; pass < 12; pass++) {
    sums = centers.map(() => ({ color: [0, 0, 0], weight: 0 }))
    for (const { color, weight } of samples) {
      let index = 0,
        min = Infinity
      for (let i = 0; i < centers.length; i++) {
        const diff = distance(centers[i], color)
        if (diff < min) {
          min = diff
          index = i
        }
      }
      accumulate(sums[index], color, weight)
    }
    let done = true
    sums.forEach((bin, i) => {
      if (!bin.weight) return
      average(bin)
      if (distance(centers[i], bin.color) > 0.01) done = false
      centers[i] = bin.color
    })
    if (done) break
  }
  return sums
    .filter((bin) => bin.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .map((bin) => ({ hex: hexFromRgb(bin.color), percent: (bin.weight / total) * 100 }))
}
