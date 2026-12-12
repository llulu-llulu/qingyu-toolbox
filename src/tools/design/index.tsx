import type { ComponentType } from 'react'
import { ColorConverter, Contrast } from './ColorTools'
import { Gradient } from './Gradient'
import { Palette, Favicon } from './ImageTools'
import { QRGenerator } from './QRCode'
import { QRScanner } from './QRScanner'
import './design.css'

export const tools: Record<string, ComponentType> = {
  qrcode: QRGenerator,
  'qr-scan': QRScanner,
  color: ColorConverter,
  palette: Palette,
  gradient: Gradient,
  contrast: Contrast,
  favicon: Favicon,
}
