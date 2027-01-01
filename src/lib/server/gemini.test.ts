import { expect, it, vi } from 'vitest'
import { analyzeLine, analyzeSpeech, getClient, normalizeAudioMime, synthesize, type GeminiClient } from './gemini'

const client = (...results: (object | Error)[]) => {
  const create = vi.fn(async (_req: Record<string, any>) => {
    const r = results[Math.min(create.mock.calls.length, results.length) - 1]
    if (r instanceof Error) throw r
    return r
  })
  return { interactions: { create } } satisfies GeminiClient
}
const json = (v: unknown) => ({ output_text: JSON.stringify(v) })
const analysis = { ko: '안녕', tense: '현재', grammar: '인사', whyGood: '자연스럽다', howToReuse: '첫인사' }
const point = { original: 'I go', improved: 'I went', reason: '과거' }
const feedback = {
  heardSpeech: true,
  transcript: 'I go to the park yesterday',
  points: [point],
  criteria: { tense: 'a', flow: 'b', expression: 'c', relevance: 'd', memorized: 'e' },
  pronunciationNote: 'f',
}
const args = { audio: 'AAAA', mimeType: 'audio/webm', question: 'Q', skeleton: ['공원'], script: 'I was in the park.' }

it('녹음 형식을 Gemini 형식으로 바꾼다', () => {
  expect(normalizeAudioMime('audio/webm;codecs=opus')).toBe('audio/webm')
  expect(normalizeAudioMime('audio/mp4')).toBe('audio/m4a')
  expect(normalizeAudioMime('video/mp4')).toBeNull()
})

it('문장 분석을 돌려준다', async () => {
  const c = client(json(analysis))
  expect(await analyzeLine(c, { sentence: 'Hi.', question: 'Q' })).toEqual(analysis)
  expect(c.interactions.create.mock.calls[0][0]).toMatchObject({ store: false, model: 'gemini-3.8-flash' })
})

it('깨진 JSON이면 한 번만 더 요청한다', async () => {
  const bad = client({ output_text: '{oops' })
  await expect(analyzeLine(bad, { sentence: 'Hi.', question: 'Q' })).rejects.toMatchObject({ code: 'bad_response' })
  expect(bad.interactions.create).toHaveBeenCalledTimes(2)
  expect(await analyzeLine(client({ output_text: '{oops' }, json(analysis)), { sentence: 'Hi.', question: 'Q' })).toEqual(analysis)
})

it('녹음과 질문을 함께 보내고 피드백을 돌려준다', async () => {
  const c = client(json(feedback))
  expect(await analyzeSpeech(c, args)).toEqual(feedback)
  const req = c.interactions.create.mock.calls[0][0]
  expect(req.store).toBe(false)
  expect(req.input).toContainEqual({ type: 'audio', data: 'AAAA', mime_type: 'audio/webm' })
})

it('말소리가 없으면 모델이 지어낸 내용도 비운다', async () => {
  const r = await analyzeSpeech(client(json({ ...feedback, heardSpeech: false })), args)
  expect(r).toMatchObject({ heardSpeech: false, transcript: '', points: [] })
  expect(Object.values(r.criteria).join('')).toBe('')
})

it('전사문에 없는 표현을 지적하면 그 항목을 뺀다', async () => {
  const fake = { ...point, original: 'I eated pizza' }
  expect((await analyzeSpeech(client(json({ ...feedback, points: [fake, point] })), args)).points).toEqual([point])
})

it('고칠 점이 모두 전사문과 다르면 고칠 점이 없다고 하지 않는다', async () => {
  const fake = { ...point, original: 'I eated pizza' }
  const wrong = json({ ...feedback, points: [fake] })
  expect((await analyzeSpeech(client(wrong, json(feedback)), args)).points).toEqual([point])
  await expect(analyzeSpeech(client(wrong), args)).rejects.toMatchObject({ code: 'bad_response' })
  expect((await analyzeSpeech(client(json({ ...feedback, points: [] })), args)).points).toEqual([])
})

it('같은 표현을 두 번 지적하면 하나만 남긴다', async () =>
  expect((await analyzeSpeech(client(json({ ...feedback, points: [point, point] })), args)).points).toEqual([point]))

it('음성은 목소리를 나눠 만든다', async () => {
  const c = client({ output_audio: { data: 'QUJD', mime_type: 'audio/mp3' } })
  expect(await synthesize(c, 'Hi', 'B', 'casual')).toEqual({ data: 'QUJD', mimeType: 'audio/mp3' })
  const req = c.interactions.create.mock.calls[0][0]
  expect(req).toMatchObject({ store: false, model: 'gemini-3.8-flash-tts' })
  expect(JSON.stringify(req.generation_config)).toContain('Puck')
})

it('Gemini 오류를 구분한다', async () => {
  const limited = Object.assign(new Error('x'), { status: 429 })
  await expect(synthesize(client(limited), 'Hi', 'A', 'casual')).rejects.toMatchObject({ code: 'rate_limited' })
  await expect(synthesize(client(new Error('boom')), 'Hi', 'A', 'casual')).rejects.toMatchObject({ code: 'upstream' })
  await expect(synthesize(client({}), 'Hi', 'A', 'casual')).rejects.toMatchObject({ code: 'bad_response' })
})

it('키가 없으면 no_key 오류를 낸다', () => {
  vi.stubEnv('GEMINI_API_KEY', '')
  expect(() => getClient()).toThrow(expect.objectContaining({ code: 'no_key' }))
  vi.unstubAllEnvs()
})
