import type { ComponentType } from 'react'
import { Batch } from './Batch'
import { Crop, Resize } from './Geometry'
import { Watermark } from './Watermark'
import { Base64 } from './Base64'
import { Stitch } from './Stitch'
import { Single } from './shared'
import './image.css'

export const tools: Record<string, ComponentType> = {
  'image-compress': () => <Batch compress />,
  'image-convert': () => <Batch />,
  'image-resize': () => <Single>{(photo) => <Resize photo={photo} />}</Single>,
  'image-crop': () => <Single>{(photo) => <Crop photo={photo} />}</Single>,
  watermark: () => <Single>{(photo) => <Watermark photo={photo} />}</Single>,
  'image-base64': Base64,
  'image-stitch': Stitch,
}
