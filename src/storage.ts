import { useEffect, useState } from 'react'
import { toast } from './ui'
import { toolById } from './catalog'

function read<T>(key: string, fallback: T, isValid: (v: unknown) => v is T) {
  try {
    const saved = JSON.parse(localStorage.getItem('qingyu:' + key) ?? 'null')
    if (isValid(saved)) return saved
  } catch {
    /* The browser may block local storage. */
  }
  return fallback
}

function useStored<T>(key: string, fallback: T, isValid: (v: unknown) => v is T) {
  const [value, update] = useState<T>(() => read(key, fallback, isValid))
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (!e.key || e.key === 'qingyu:' + key) update(read(key, fallback, isValid))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key, fallback, isValid])
  return [
    value,
    (v: T) => {
      update(v)
      try {
        localStorage.setItem('qingyu:' + key, JSON.stringify(v))
      } catch {
        toast('浏览器已禁用本地存储，设置仅在本次访问生效', 'info')
      }
    },
  ] as const
}

const empty: string[] = []
const isList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((id) => toolById.has(id)) && new Set(v).size === v.length
export const useList = (key: string) => useStored(key, empty, isList)
export const useFlag = (key: string, initial: boolean) =>
  useStored(key, initial, (v): v is boolean => typeof v === 'boolean')
export const useChoice = <T extends string>(key: string, choices: readonly T[]) =>
  useStored(key, choices[0], (v): v is T => choices.includes(v as T))
