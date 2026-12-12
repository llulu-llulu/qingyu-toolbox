import type { Format } from './shared'

// Keep bitmap decoding and encoding off the UI thread on modern browsers.
// Jobs arrive sequentially so that at most one full-size canvas is allocated.
self.onmessage = async ({ data }: MessageEvent<{ file: File; format: Format; quality: number }>) => {
  let image: ImageBitmap | undefined
  let canvas: OffscreenCanvas | undefined
  try {
    image = await createImageBitmap(data.file)
    canvas = new OffscreenCanvas(image.width, image.height)
    const c = canvas.getContext('2d')
    if (!c) throw new Error()
    if (data.format === 'jpeg') {
      c.fillStyle = '#ffffff'
      c.fillRect(0, 0, image.width, image.height)
    }
    c.drawImage(image, 0, 0)
    const type = 'image/' + data.format
    const result = await canvas.convertToBlob({ type, quality: data.quality })
    self.postMessage(result.type === type ? result : null)
  } catch {
    // Some browsers support a codec on the main thread only.
    self.postMessage(null)
  } finally {
    image?.close()
    if (canvas) canvas.width = canvas.height = 0
  }
}
