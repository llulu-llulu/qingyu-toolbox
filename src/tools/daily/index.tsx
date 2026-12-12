import type { ComponentType } from 'react'
import { Password, UUID } from './generators'
import { Units, Dates } from './conversions'
import { Timer } from './Timer'
import { WorldClock } from './WorldClock'
import { Calculator } from './Calculator'
import './daily.css'

export const tools: Record<string, ComponentType> = {
  password: Password,
  uuid: UUID,
  units: Units,
  date: Dates,
  timer: Timer,
  'world-clock': WorldClock,
  calculator: Calculator,
}
