'use client'
import { useCallback, useState } from 'react'

/** 저장하지 않고 화면을 나가도 쓰던 내용을 앱을 닫기 전까지 남긴다. */
export function useDraft<T>(key: string, initial: T) {
  const name = `draft:${key}`
  const [restored] = useState<T | undefined>(() => {
    try {
      const saved = sessionStorage.getItem(name)
      return saved ? (JSON.parse(saved) as T) : undefined
    } catch {
      return undefined
    }
  })
  const [value, setValue] = useState<T>(restored ?? initial)
  const [dirty, setDirty] = useState(restored !== undefined)

  const change = useCallback(
    (next: T) => {
      setValue(next)
      setDirty(true)
      try {
        sessionStorage.setItem(name, JSON.stringify(next))
      } catch {
        // 임시 저장은 없어도 편집은 계속할 수 있다.
      }
    },
    [name],
  )
  const settle = useCallback(
    (next: T) => {
      setValue(next)
      setDirty(false)
      sessionStorage.removeItem(name)
    },
    [name],
  )
  return { value, dirty, change, settle }
}
