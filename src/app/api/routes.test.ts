// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as gemini from '@/lib/server/gemini'
import { createSession, isAuthorized } from '@/lib/server/auth'
import { POST as analyze } from './analyze/route'
import { POST as feedback } from './feedback/route'
import { POST as login } from './login/route'
import { POST as speech } from './speech/route'

const create = vi.fn()
const analysis = { ko: '안녕', tense: '현재', grammar: '인사', whyGood: '자연', howToReuse: '첫인사' }

beforeEach(() => {
  vi.stubEnv('APP_PASSCODE', 'open-sesame')
  create.mockReset()
  vi.spyOn(gemini, 'getClient').mockReturnValue({ interactions: { create } })
})
afterEach(() => vi.unstubAllEnvs())

const cookie = () => `opic_session=${createSession('open-sesame')}`
const post = (body: unknown, c: string | null = cookie()) =>
  new Request('http://x/api', { method: 'POST', headers: c ? { cookie: c } : {}, body: typeof body === 'string' ? body : JSON.stringify(body) })
const form = (audio: Blob, c: string | null = cookie()) => {
  const f = new FormData()
  f.set('audio', audio, 'a')
  f.set('question', 'Q')
  f.set('skeleton', JSON.stringify(['공원']))
  f.set('script', 'I was in the park.')
  return new Request('http://x/api', { method: 'POST', headers: c ? { cookie: c } : {}, body: f })
}
const webm = new Blob(['abc'], { type: 'audio/webm;codecs=opus' })
const line = { sentence: 'Hi.', question: 'Q' }
const talk = { text: 'Hi.', voice: 'A', emotion: 'casual' }

it('쿠키가 없으면 401이고 Gemini를 부르지 않는다', async () => {
  const res = await Promise.all([analyze(post(line, null)), speech(post(talk, null)), feedback(form(webm, null))])
  expect(res.map((r) => r.status)).toEqual([401, 401, 401])
  expect(create).not.toHaveBeenCalled()
})

it('틀린 암호는 401, 맞는 암호는 쿠키를 준다', async () => {
  expect((await login(post({ passcode: 'nope' }, null))).status).toBe(401)
  const ok = await login(post({ passcode: 'open-sesame' }, null))
  expect(ok.status).toBe(204)
  const set = ok.headers.get('set-cookie')!
  expect(set).toMatch(/^opic_session=/)
  expect(set).toMatch(/HttpOnly/)
  expect(set).toMatch(/SameSite=Strict/)
  expect(set).not.toContain('open-sesame')
  expect(isAuthorized(post(line, set.split(';')[0]))).toBe(true)
})

it('만료되거나 고친 쿠키는 받지 않는다', () => {
  const session = createSession('open-sesame')
  const [exp, mac] = session.split('.')
  expect(isAuthorized(post(line, `opic_session=${Number(exp) + 1}.${mac}`))).toBe(false)
  expect(isAuthorized(post(line, 'opic_session=garbage'))).toBe(false)
  vi.useFakeTimers({ now: Date.now() + 91 * 86400_000 })
  expect(isAuthorized(post(line, `opic_session=${session}`))).toBe(false)
  vi.useRealTimers()
})

it('운영 환경에 암호가 없으면 503, 개발 환경에서는 통과한다', async () => {
  vi.stubEnv('APP_PASSCODE', '')
  create.mockResolvedValue({ output_text: JSON.stringify(analysis) })
  expect((await analyze(post(line, null))).status).toBe(200)
  vi.stubEnv('NODE_ENV', 'production')
  const res = await analyze(post(line, null))
  expect(res.status).toBe(503)
  expect((await res.json()).error.code).toBe('not_configured')
  expect((await login(post({ passcode: '' }, null))).status).toBe(503)
})

it('잘못된 본문은 400이다', async () => {
  const long = 'a'.repeat(601)
  const res = await Promise.all([
    analyze(post('{oops')), analyze(post({ sentence: '' })), analyze(post({ ...line, sentence: long })),
    speech(post({ ...talk, text: long })), speech(post({ ...talk, voice: 'C' })), feedback(post('x')),
  ])
  expect(res.map((r) => r.status)).toEqual([400, 400, 400, 400, 400, 400])
  expect(create).not.toHaveBeenCalled()
})

it('너무 큰 녹음은 413, 모르는 형식은 415다', async () => {
  const big = new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: 'audio/webm' })
  expect((await feedback(form(big))).status).toBe(413)
  expect((await feedback(form(new Blob(['a'], { type: 'video/mp4' })))).status).toBe(415)
})

it('정상 요청은 분석, 음성, 피드백을 돌려준다', async () => {
  create.mockResolvedValueOnce({ output_text: JSON.stringify(analysis) })
  expect(await (await analyze(post(line))).json()).toEqual(analysis)

  create.mockResolvedValueOnce({ output_audio: { data: btoa('mp3!'), mime_type: 'audio/mp3' } })
  const audio = await speech(post(talk))
  expect(audio.headers.get('content-type')).toBe('audio/mpeg')
  expect(await audio.text()).toBe('mp3!')

  const silent = { heardSpeech: false, transcript: '', points: [], criteria: { tense: '', flow: '', expression: '', relevance: '', memorized: '' }, pronunciationNote: '' }
  create.mockResolvedValueOnce({ output_text: JSON.stringify(silent) })
  expect(await (await feedback(form(new Blob(['abc'], { type: 'audio/mp4' })))).json()).toEqual(silent)
  expect(create.mock.calls.at(-1)![0].input).toContainEqual({ type: 'audio', data: btoa('abc'), mime_type: 'audio/m4a' })
})

it.each([['no_key', 503], ['rate_limited', 429], ['bad_response', 502], ['upstream', 502]] as const)(
  '%s 오류는 %i과 한국어 안내를 준다',
  async (code, status) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    create.mockRejectedValue(new gemini.GeminiError(code))
    vi.spyOn(gemini, 'getClient').mockImplementation(() => {
      if (code === 'no_key') throw new gemini.GeminiError(code)
      return { interactions: { create: async () => { throw Object.assign(new Error(), { status: code === 'rate_limited' ? 429 : 500 }) } } }
    })
    if (code === 'bad_response') vi.spyOn(gemini, 'getClient').mockReturnValue({ interactions: { create: async () => ({}) } })
    const res = await analyze(post(line))
    expect(res.status).toBe(status)
    const { error } = await res.json()
    expect(error.code).toBe(code)
    expect(error.message).toMatch(/[가-힣]/)
  },
)
