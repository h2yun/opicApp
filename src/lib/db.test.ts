// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import base from '@/content/content.json'
import { ApiError } from './api-error'
import { answerSentences, questionsUsing } from './content'
import { db, getAnalysis, getSpeech, loadContent, requestFeedback, resetEdit, saveAttempt, saveQuestionEdit, saveStoryEdit } from './db'
import type { Content } from './schema'
import { geminiAudio, geminiFailure, geminiJson, sampleFeedback } from './test-helpers'

const content = base as Content
const audio = new Blob(['abc'], { type: 'audio/webm' })
const fetchMock = vi.fn()
const story2 = content.stories[1]
const edited = { ...story2, sentences: ['I was at my favorite park.', ...story2.sentences.slice(1)] }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('localStorage', { getItem: () => 'KEY' })
})

it('피드백이 실패해도 녹음이 남고 다시 요청할 수 있다', async () => {
  const id = await saveAttempt({ questionId: '06-4', audio })
  fetchMock.mockResolvedValueOnce(geminiFailure(503))
  await expect(requestFeedback(id)).rejects.toBeInstanceOf(ApiError)
  const saved = await db.attempts.get(id)
  expect(saved?.status).toBe('failed')
  expect(await saved?.audio?.text()).toBe('abc')
  fetchMock.mockResolvedValueOnce(geminiJson(sampleFeedback))
  expect(await requestFeedback(id)).toMatchObject({ status: 'done', feedback: sampleFeedback })
})

it('연결이 끊겨도 실패로 남는다', async () => {
  const id = await saveAttempt({ questionId: '06-4', audio })
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await expect(requestFeedback(id)).rejects.toMatchObject({ code: 'network' })
  expect((await db.attempts.get(id))?.status).toBe('failed')
})

it('같은 시도를 동시에 분석해도 요청은 한 번이다', async () => {
  const id = await saveAttempt({ questionId: '06-4', audio })
  fetchMock.mockResolvedValue(geminiJson(sampleFeedback))
  await Promise.all([requestFeedback(id), requestFeedback(id)])
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('같은 문장은 음성을 한 번만 요청한다', async () => {
  fetchMock.mockImplementation(async () => geminiAudio('abc'))
  await Promise.all([getSpeech('Hi', 'A', 'casual'), getSpeech('Hi', 'A', 'casual')])
  await getSpeech('Hi', 'A', 'casual')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await getSpeech('Hi', 'B', 'casual')
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it('저장 공간이 없어도 받은 음성은 들려준다', async () => {
  fetchMock.mockResolvedValue(geminiAudio('abc'))
  const put = vi.spyOn(db.speech, 'put').mockRejectedValue(new Error('QuotaExceededError'))
  expect(await (await getSpeech('Hi', 'A', 'casual')).text()).toBe('abc')
  put.mockRestore()
})

it('문장 분석은 기기에 저장해 다시 쓴다', async () => {
  const analysis = { ko: '안녕', tense: '현재', grammar: '인사', whyGood: '자연', howToReuse: '첫인사' }
  fetchMock.mockResolvedValue(geminiJson(analysis))
  expect(await getAnalysis('Hi.', 'Q')).toEqual(analysis)
  expect(await getAnalysis('Hi.', 'Q')).toEqual(analysis)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('이야기 문장을 고치면 그 문장을 쓰는 답변이 모두 바뀐다', async () => {
  await saveStoryEdit(edited)
  const c = await loadContent()
  for (const q of questionsUsing(c, '2')) expect(answerSentences(c, q).map((s) => s.en)).toContain('I was at my favorite park.')
  await resetEdit('2')
  expect((await loadContent()).stories[1]).toEqual(story2)
})

it('이야기 문장 수는 바꿀 수 없고 빈 문장은 거부한다', async () => {
  await expect(saveStoryEdit({ ...story2, sentences: story2.sentences.slice(1) })).rejects.toThrow()
  await expect(saveStoryEdit({ ...story2, sentences: story2.sentences.map(() => ' ') })).rejects.toThrow()
  expect(await db.storyEdits.count()).toBe(0)
})

it('질문을 고치고 되돌릴 수 있다', async () => {
  const q = content.questions[0]
  await saveQuestionEdit({ ...q, parts: [{ type: 'text', en: 'I love music.' }] })
  expect(answerSentences(await loadContent(), (await loadContent()).questions[0])).toEqual([{ en: 'I love music.' }])
  await resetEdit(q.id)
  expect((await loadContent()).questions[0]).toEqual(q)
})
