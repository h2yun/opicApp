import { expect, it } from 'vitest'
import { baseContent, type Attempt } from './db'
import { todayQuestion } from './today'

const did = (questionId: string, createdAt: number): Attempt => ({ id: questionId + createdAt, questionId, createdAt, status: 'done' })

it('기록이 없으면 첫 질문이다', () => expect(todayQuestion(baseContent, [])?.id).toBe('01-1'))

it('연습한 질문은 건너뛴다', () => expect(todayQuestion(baseContent, [did('01-1', 1)])?.id).toBe('01-2'))

it('별표가 높은 질문이 먼저다', () => {
  // 01-3은 별 2개라서 01-4보다 뒤로 간다.
  expect(todayQuestion(baseContent, [did('01-1', 1), did('01-2', 2)])?.id).toBe('01-4')
})

it('모두 연습했으면 마지막 연습이 가장 오래된 질문이다', () => {
  const all = baseContent.questions.map((q, i) => did(q.id, i + 10))
  expect(todayQuestion(baseContent, [...all, did('01-1', 999)])?.id).toBe('01-2')
})

it('질문이 없으면 undefined다', () => expect(todayQuestion({ stories: [], topics: [], questions: [] }, [])).toBeUndefined())
