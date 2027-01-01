// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import base from '@/content/content.json'
import { exportBackup, importBackup } from './backup'
import { db, loadContent, saveAttempt, saveStoryEdit } from './db'
import { sampleFeedback } from './test-helpers'
import { newReviewItem } from './review'
import type { Content } from './schema'

const story2 = (base as Content).stories[1]
const edited = { ...story2, sentences: ['I was at my favorite park.', ...story2.sentences.slice(1)] }
const audio = new Blob(['abc'], { type: 'audio/webm' })
const review = newReviewItem('a', { original: 'I go', improved: 'I went', reason: '과거' }, new Date())

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())))

it.each(['{"version":1,"storyEdits":[{}]}', '{oops', '{"version":2}', '[]'])('잘못된 백업 %s은 기존 기록을 바꾸지 않는다', async (json) => {
  await saveStoryEdit(edited)
  await expect(importBackup(json)).rejects.toThrow()
  expect(await db.storyEdits.toArray()).toEqual([edited])
})

it('내보낸 백업을 다시 가져올 수 있고 음성은 빠진다', async () => {
  await saveStoryEdit(edited)
  await saveAttempt({ questionId: '06-4', audio })
  await db.reviews.put(review)
  const json = await exportBackup()
  await Promise.all(db.tables.map((t) => t.clear()))
  await importBackup(json)
  expect((await loadContent()).stories[1]).toEqual(edited)
  expect(await db.reviews.toArray()).toEqual([review])
  const [attempt] = await db.attempts.toArray()
  expect(attempt.questionId).toBe('06-4')
  expect(attempt.audio).toBeUndefined()
})

it('가져오기는 이 기기에 남은 녹음과 다른 기록을 지우지 않는다', async () => {
  const id = await saveAttempt({ questionId: '06-4', audio })
  const json = await exportBackup()
  const later = await saveAttempt({ questionId: '01-1', audio })
  await importBackup(json)
  expect(await (await db.attempts.get(id))?.audio?.text()).toBe('abc')
  expect(await db.attempts.get(later)).toBeDefined()
})

it('오래된 백업이 나중에 받은 피드백을 지우지 않는다', async () => {
  const id = await saveAttempt({ questionId: '06-4', audio })
  const old = await exportBackup()
  await db.attempts.update(id, { status: 'done', feedback: sampleFeedback })
  await importBackup(old)
  expect(await db.attempts.get(id)).toMatchObject({ status: 'done', feedback: sampleFeedback })
})
