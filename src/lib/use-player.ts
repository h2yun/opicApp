'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Voice } from './api'
import { getSpeech } from './db'
import { keepAwake } from './native'

export type PlayerLine = { en: string; voice: Voice; emotion: string }

// 짧은 무음 WAV. iPhone은 탭한 순간에 재생을 시작해야 그 뒤의 재생도 허용한다.
const SILENCE = 'data:audio/wav;base64,' + 'UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAA'.padEnd(272, 'A')

export function usePlayer(lines: PlayerLine[]) {
  const [index, setIndex] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>()
  const audio = useRef<HTMLAudioElement | null>(null)
  const run = useRef(0)
  const release = useRef(() => {})

  const halt = useCallback(() => {
    run.current++
    audio.current?.pause()
    release.current()
  }, [])

  const stop = useCallback(() => {
    halt()
    setIndex(null)
    setLoading(false)
  }, [halt])

  useEffect(() => halt, [halt])
  const active = index !== null
  useEffect(() => {
    if (!active) return
    keepAwake(true)
    return () => keepAwake(false)
  }, [active])

  const play = useCallback(
    async (from: number, to: number) => {
      halt()
      const id = run.current
      const el = (audio.current ??= new Audio())
      el.src = SILENCE
      void el.play()?.catch(() => {})
      setError(undefined)
      try {
        for (let i = from; i < to; i++) {
          setIndex(i)
          setLoading(true)
          const { en, voice, emotion } = lines[i]
          const blob = await getSpeech(en, voice, emotion)
          if (run.current !== id) return
          setLoading(false)
          const next = i + 1 < to ? lines[i + 1] : undefined
          if (next) void getSpeech(next.en, next.voice, next.emotion).catch(() => {})
          await playBlob(el, blob, release)
          if (run.current !== id) return
        }
      } catch (e) {
        if (run.current !== id) return
        setError(e)
      }
      setIndex(null)
      setLoading(false)
    },
    [lines, halt],
  )

  return {
    index,
    loading,
    error,
    playAll: () => void play(0, lines.length),
    playOne: (i: number) => void play(i, i + 1),
    stop,
  }
}

function playBlob(el: HTMLAudioElement, blob: Blob, release: { current: () => void }): Promise<void> {
  const url = URL.createObjectURL(blob)
  return new Promise<void>((resolve, reject) => {
    release.current = resolve
    el.onended = () => resolve()
    el.onerror = () => reject(new Error('audio'))
    el.src = url
    el.play()?.catch(reject)
  }).finally(() => {
    el.onended = null
    el.onerror = null
    release.current = () => {}
    URL.revokeObjectURL(url)
  })
}
