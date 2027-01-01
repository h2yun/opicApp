import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { answerSentences, questionsUsing } from '@/lib/content'
import { parseScripts } from './build-content.ts'

const md = readFileSync('content/scripts.md', 'utf8')
const c = parseScripts(md)

it('주제 23개, 질문 62개, 이야기 7개를 읽는다', () => {
  expect([c.topics.length, c.questions.length, c.stories.length]).toEqual([23, 62, 7])
  expect(c.topics.filter((t) => t.group === 'selected')).toHaveLength(12)
  expect(c.topics.filter((t) => t.group === 'surprise')).toHaveLength(8)
})

it('질문, 유형, 별표, 뼈대를 읽는다', () => {
  const q = c.questions.find((q) => q.id === '06-4')!
  expect(q).toMatchObject({ kind: '경험', priority: 3, skeleton: ['조깅하러 감', '버스킹', '끝까지 들음', '지금도 기대'] })
  expect(q.question).toBe('Tell me about a memorable experience you had at a park.')
})

it('굵은 문장은 이야기 문장 참조가 된다', () => {
  const q = c.questions.find((q) => q.id === '01-4')!
  expect(q.parts.filter((p) => p.type === 'core')).toHaveLength(3)
  expect(answerSentences(c, q).some((s) => s.en === c.stories[0].sentences[0])).toBe(true)
})

it('이야기 2는 공원, 걷기, 조깅 질문에 쓰인다', () =>
  expect(questionsUsing(c, '2').map((q) => q.id)).toEqual(['06-4', '07-3', '08-3']))

it('이야기에 없는 굵은 문장은 질문 id와 함께 오류를 낸다', () => {
  const at = md.indexOf('**A couple of years ago')
  const broken = md.slice(0, at) + '**Years ago' + md.slice(at + '**A couple of years ago'.length)
  expect(() => parseScripts(broken)).toThrow(/01-4/)
})

it('주제를 중간에 넣거나 순서를 바꿔도 기존 번호는 그대로다', () => {
  const extra = '## 24. 도서관\n\n### Q1. 묘사 ★★\n\n**질문:** Describe a library.\n\n**뼈대:** 조용함\n\nIt is quiet.\n\n'
  const next = parseScripts(md.replace('## 13. 집\n', extra + '## 13. 집\n'))
  expect(next.questions.find((q) => q.id === '13-1')).toEqual(c.questions.find((q) => q.id === '13-1'))
  expect(next.questions.find((q) => q.id === '24-1')?.question).toBe('Describe a library.')
})

it('이야기 문장은 적힌 번호를 따른다', () => {
  const [a, b] = c.stories[1].sentences
  const next = parseScripts(md.replace(`1. ${a}\n2. ${b}`, `2. ${b}\n1. ${a}`))
  expect(next.stories[1]).toEqual(c.stories[1])
})

it('번호가 겹치거나 빠지면 오류를 낸다', () => {
  expect(() => parseScripts(md.replace('## 13. 집\n', '## 12. 집\n'))).toThrow(/12/)
  expect(() => parseScripts(md.replace('## 이야기 3.', '## 이야기 2.'))).toThrow(/이야기 2/)
  expect(() => parseScripts(md.replace(`1. ${c.stories[1].sentences[0]}`, `9. ${c.stories[1].sentences[0]}`))).toThrow(/이야기 2/)
  expect(() => parseScripts(md.replace('### Q2. 습관', '### Q1. 습관'))).toThrow(/01-1/)
})

it('모든 답변을 이어 붙이면 원본 글자와 같다', () => {
  const original = md.slice(md.indexOf('# 선택주제')).replaceAll('**', '').replace(/\s+/g, ' ')
  for (const q of c.questions)
    expect(original).toContain(answerSentences(c, q).map((s) => s.en).join(' '))
})
