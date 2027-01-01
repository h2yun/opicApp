import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MAX_SECONDS, useRecorder } from './use-recorder'

const stopTrack = vi.fn()
const getUserMedia = vi.fn()
class FakeRecorder {
  static isTypeSupported = (t: string) => t.startsWith('audio/mp4')
  static last: FakeRecorder
  state = 'inactive'
  mimeType: string
  ondataavailable?: (e: { data: Blob }) => void
  onstop?: () => void
  constructor(_s: unknown, public options: { mimeType?: string; audioBitsPerSecond: number }) {
    this.mimeType = options.mimeType ?? ''
    FakeRecorder.last = this
  }
  start() { this.state = 'recording' }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['abc']) })
    this.onstop?.()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  stopTrack.mockReset()
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] })
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
})
afterEach(() => vi.useRealTimers())

it('녹음을 멈추면 기기가 지원하는 형식의 파일이 나온다', async () => {
  const { result } = renderHook(() => useRecorder())
  await act(() => result.current.start())
  expect(result.current.state).toBe('recording')
  expect(FakeRecorder.last.options.audioBitsPerSecond).toBe(32000)
  act(() => vi.advanceTimersByTime(3000))
  expect(result.current.seconds).toBe(3)
  act(() => result.current.stop())
  expect(result.current.state).toBe('stopped')
  expect(result.current.blob?.type).toBe('audio/mp4')
  expect(stopTrack).toHaveBeenCalled()
})

it('3분이 되면 저절로 멈춘다', async () => {
  const { result } = renderHook(() => useRecorder())
  await act(() => result.current.start())
  act(() => vi.advanceTimersByTime(MAX_SECONDS * 1000))
  expect(MAX_SECONDS).toBe(180)
  expect(result.current.state).toBe('stopped')
})

it('마이크를 거부하면 denied다', async () => {
  getUserMedia.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
  const { result } = renderHook(() => useRecorder())
  await act(() => result.current.start())
  expect(result.current.state).toBe('denied')
})

it('마이크나 녹음 기능이 없으면 unsupported다', async () => {
  getUserMedia.mockRejectedValue(new DOMException('no', 'NotFoundError'))
  const { result } = renderHook(() => useRecorder())
  await act(() => result.current.start())
  expect(result.current.state).toBe('unsupported')
})

it('화면을 떠나면 마이크를 끈다', async () => {
  const { result, unmount } = renderHook(() => useRecorder())
  await act(() => result.current.start())
  unmount()
  expect(stopTrack).toHaveBeenCalled()
})
