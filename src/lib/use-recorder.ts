'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

export const MAX_SECONDS = 180
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']

export type RecorderState = 'idle' | 'recording' | 'stopped' | 'denied' | 'unsupported'

export function useRecorder() {
  const [state, setState] = useState<RecorderState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [blob, setBlob] = useState<Blob>()
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const starting = useRef(false)
  const mounted = useRef(true)

  const release = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }, [])

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }, [])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      stop()
      release()
    }
  }, [stop, release])

  useEffect(() => {
    if (state !== 'recording') return
    const startedAt = Date.now()
    const timer = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt) / 1000)
      setSeconds(Math.min(s, MAX_SECONDS))
      if (s >= MAX_SECONDS) stop()
    }, 250)
    return () => clearInterval(timer)
  }, [state, stop])

  const start = useCallback(async () => {
    if (starting.current || recorder.current?.state === 'recording') return
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setState('unsupported')
      return
    }
    starting.current = true
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.current = media
      if (!mounted.current) return release()
      const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t))
      const rec = new MediaRecorder(media, { mimeType, audioBitsPerSecond: 32000 })
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => {
        release()
        if (!mounted.current) return
        setBlob(new Blob(chunks, { type: rec.mimeType || mimeType }))
        setState('stopped')
      }
      recorder.current = rec
      rec.start()
      setBlob(undefined)
      setSeconds(0)
      setState('recording')
    } catch (e) {
      release()
      const name = (e as DOMException).name
      setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unsupported')
    } finally {
      starting.current = false
    }
  }, [release])

  return { state, seconds, blob, start, stop }
}
