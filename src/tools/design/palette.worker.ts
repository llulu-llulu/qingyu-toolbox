import { paletteFrom } from './colors'

self.onmessage = ({ data }: MessageEvent<{ pixels: Uint8ClampedArray; count: number }>) => {
  self.postMessage(paletteFrom(data.pixels, data.count))
}
