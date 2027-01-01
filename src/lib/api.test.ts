import { beforeEach, expect, it, vi } from 'vitest'
import { api } from './api'
import { setApiKey } from './api-key'
import { geminiAudio, geminiJson, sampleFeedback } from './test-helpers'

const fetchMock = vi.fn()
const args = { audio: new Blob(['abc'], { type: 'audio/webm;codecs=opus' }), question: 'Q', skeleton: ['공원'], script: 'S' }
beforeEach(() => {
  setApiKey('KEY')
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

it('키가 없으면 요청하지 않고 알려준다', async () => {
  setApiKey('')
  await expect(api.feedback(args)).rejects.toMatchObject({ code: 'no_key', message: expect.stringContaining('API 키') })
  await expect(api.speech('Hi', 'A', 'casual')).rejects.toMatchObject({ code: 'no_key' })
  expect(fetchMock).not.toHaveBeenCalled()
})

it('녹음을 base64로 보내고 피드백을 받는다', async () => {
  fetchMock.mockResolvedValue(geminiJson(sampleFeedback))
  expect(await api.feedback(args)).toEqual(sampleFeedback)
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).input).toContainEqual({ type: 'audio', data: btoa('abc'), mime_type: 'audio/webm' })
})

it('지원하지 않는 녹음 형식은 보내지 않는다', async () => {
  await expect(api.feedback({ ...args, audio: new Blob(['a'], { type: 'video/mp4' }) })).rejects.toMatchObject({ code: 'unsupported_audio' })
  expect(fetchMock).not.toHaveBeenCalled()
})

it('음성을 재생할 수 있는 파일로 바꾼다', async () => {
  fetchMock.mockResolvedValue(geminiAudio('abc'))
  const blob = await api.speech('Hi', 'A', 'casual')
  expect(blob.type).toBe('audio/mpeg')
  expect(blob.size).toBe(3)
})
