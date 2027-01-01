// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { geminiAudio, geminiFailure, geminiJson } from '../test-helpers'
import { createClient } from './client'

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
const run = () => createClient('SECRET').interactions.create({ model: 'm' })

it('키는 헤더로만 보낸다', async () => {
  fetchMock.mockResolvedValue(geminiJson({ a: 1 }))
  await run()
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('https://generativelanguage.googleapis.com/v1/interactions')
  expect(init.headers).toEqual({ 'content-type': 'application/json', 'x-goog-api-key': 'SECRET' })
  expect(init.body).toBe('{"model":"m"}')
})

it('생각 단계는 빼고 글과 음성을 꺼낸다', async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] }] }),
  )
  expect((await run()).output_text).toBe('ab')
  fetchMock.mockResolvedValueOnce(geminiAudio('abc'))
  expect((await run()).output_audio).toEqual({ type: 'audio', data: btoa('abc'), mime_type: 'audio/mp3' })
})

it.each([
  [400, 'API_KEY_INVALID', 'bad_key'],
  [401, 'UNAUTHENTICATED', 'bad_key'],
  [403, 'PERMISSION_DENIED', 'bad_key'],
  [429, 'RESOURCE_EXHAUSTED', 'rate_limited'],
  [400, 'INVALID_ARGUMENT', 'upstream'],
  [503, 'UNAVAILABLE', 'upstream'],
])('%i %s 오류는 %s', async (status, reason, code) => {
  fetchMock.mockResolvedValue(geminiFailure(status, reason))
  const error = await run().catch((e) => e)
  expect(error).toMatchObject({ name: 'ApiError', code })
  expect(error.message).toMatch(/[가-힣]/)
  expect(JSON.stringify(error) + error.message + error.stack).not.toContain('SECRET')
})

it('연결 실패와 너무 늦은 답을 구분한다', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await expect(run()).rejects.toMatchObject({ code: 'network' })
  fetchMock.mockRejectedValueOnce(new DOMException('late', 'TimeoutError'))
  await expect(run()).rejects.toMatchObject({ code: 'timeout' })
  expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
})

it('읽을 수 없는 응답은 bad_response', async () => {
  fetchMock.mockResolvedValue(new Response('<html>'))
  await expect(run()).rejects.toMatchObject({ code: 'bad_response' })
})
