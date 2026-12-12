import { useSyncExternalStore } from 'react'

type OfflineState = 'unavailable' | 'installing' | 'ready' | 'failed'
let state: OfflineState = 'unavailable'
const listeners = new Set<() => void>()
function publish(value: OfflineState) {
  state = value
  listeners.forEach((listener) => listener())
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useOfflineState() {
  return useSyncExternalStore(subscribe, () => state)
}

export async function registerOffline() {
  if (!('serviceWorker' in navigator)) return
  publish('installing')
  try {
    const registration = await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')
    const first = registration.installing
    if (first) {
      first.addEventListener('statechange', () => {
        if (first.state === 'redundant' && !registration.active) publish('failed')
      })
    }
    await navigator.serviceWorker.ready
    publish('ready')
  } catch {
    publish('failed')
  }
}
