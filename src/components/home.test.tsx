import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { baseContent, db, loadContent, resetEdit } from '@/lib/db'
import { getApiKey, setApiKey } from '@/lib/api-key'
import { exportBackup } from '@/lib/backup'
import { localDate } from '@/lib/review'
import { HomeScreen } from './HomeScreen'
import { ReviewScreen } from './ReviewScreen'
import { QuestionEditor, StoryEditor } from './ScriptEditor'
import { SettingsScreen } from './SettingsScreen'
import { TopicScreen } from './TopicScreen'

beforeEach(async () => {
  sessionStorage.clear()
  localStorage.clear()
  await Promise.all(db.tables.map((t) => t.clear()))
})
const story2 = baseContent.stories[1]

it('홈: 모든 주제를 연습한 질문 수와 함께 보여준다', async () => {
  await db.attempts.bulkPut([
    { id: 'a', questionId: '06-4', createdAt: 1, status: 'done' },
    { id: 'b', questionId: '06-4', createdAt: 2, status: 'done' },
  ])
  render(<HomeScreen />)
  const selected = await screen.findByRole('region', { name: '선택주제' })
  expect(within(selected).getAllByRole('link')).toHaveLength(12)
  expect(within(screen.getByRole('region', { name: '돌발주제' })).getAllByRole('link')).toHaveLength(8)
  expect(within(selected).getByRole('link', { name: /공원가기/ })).toHaveTextContent('1/4')
  expect(screen.getByRole('link', { name: /시작하기/ })).toHaveAttribute('href', '/question/01-1/listen')
})

it('주제: 별표 높은 순이고 이야기 이름이 보인다', () => {
  render(<TopicScreen content={baseContent} topic={baseContent.topics[0]} attempts={[]} />)
  const items = screen.getAllByRole('listitem')
  expect(items.map((i) => within(i).getByRole('heading').textContent)).toEqual(['묘사', '습관', '경험', '변화'])
  expect(items[2]).toHaveTextContent('검정치마 공연')
  expect(items[0]).toHaveTextContent('준비 우선순위')
})

it('이야기 편집: 함께 바뀌는 질문을 알려주고 저장한다', async () => {
  render(<StoryEditor content={baseContent} story={story2} />)
  expect(screen.getByText(/질문 3개/)).toBeVisible()
  const box = screen.getAllByRole('textbox')[0]
  await userEvent.clear(box)
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('빈 문장')
  expect(await db.storyEdits.count()).toBe(0)
  await userEvent.type(box, 'I was at my favorite park.')
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  await waitFor(async () => expect((await loadContent()).stories[1].sentences[0]).toBe('I was at my favorite park.'))
  await userEvent.click(screen.getByRole('button', { name: '기본 대본으로 되돌리기' }))
  await waitFor(() => expect(screen.getAllByRole('textbox')[0]).toHaveValue(story2.sentences[0]))
  expect((await loadContent()).stories[1]).toEqual(story2)
})

it('대본 편집: 일반 문장만 고치고 이야기 문장은 그대로 둔다', async () => {
  const q = baseContent.questions.find((q) => q.id === '06-4')!
  render(<QuestionEditor content={baseContent} question={q} />)
  const first = screen.getAllByRole('textbox', { name: /답변/ })[0]
  await userEvent.clear(first)
  await userEvent.type(first, 'Here is my story.')
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  await waitFor(async () => expect(await db.questionEdits.count()).toBe(1))
  const saved = (await loadContent()).questions.find((x) => x.id === q.id)!
  expect(saved.parts[0]).toEqual({ type: 'text', en: 'Here is my story.' })
  expect(saved.parts.filter((p) => p.type === 'core')).toEqual(q.parts.filter((p) => p.type === 'core'))
  await resetEdit(q.id)
})

it('대본 편집: 분석할 수 없게 긴 문장은 이유를 알려준다', async () => {
  const q = baseContent.questions[0]
  render(<QuestionEditor content={baseContent} question={q} />)
  const box = screen.getAllByRole('textbox', { name: /답변/ })[0]
  await userEvent.clear(box)
  await userEvent.click(box)
  await userEvent.paste('a '.repeat(310) + '.')
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('600자')
  expect(await db.questionEdits.count()).toBe(0)
})

it('복습: 원래 표현을 먼저 보여주고 확인 뒤에 고친 표현을 보여준다', async () => {
  const today = localDate(new Date())
  const item = { id: 'r', attemptId: 'a', original: 'I go', improved: 'I went', reason: '과거', step: 0, dueDate: today }
  await db.reviews.bulkPut([item, { ...item, id: 'later', original: 'Later', dueDate: '2999-01-01' }])
  render(<ReviewScreen />)
  expect(await screen.findByText('I go')).toBeVisible()
  expect(screen.queryByText('I went')).toBeNull()
  expect(screen.queryByRole('button', { name: '맞음' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: '확인' }))
  expect(screen.getByText('I went')).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: '맞음' }))
  expect(await screen.findByText(/오늘 복습을 마쳤어요/)).toBeVisible()
  expect((await db.reviews.get('r'))?.step).toBe(1)
  expect(screen.queryByText('Later')).toBeNull()
})

it('복습: 앱을 켜 둔 채 날짜가 바뀌면 다시 열 때 나온다', async () => {
  vi.useFakeTimers({ now: new Date(2027, 0, 1, 22), toFake: ['Date'] })
  await db.reviews.put({ id: 'r', attemptId: 'a', original: 'I go', improved: 'I went', reason: '과거', step: 0, dueDate: '2027-01-02' })
  render(<ReviewScreen />)
  expect(await screen.findByText(/오늘 복습을 마쳤어요/)).toBeVisible()
  vi.setSystemTime(new Date(2027, 0, 2, 7))
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(await screen.findByText('I go')).toBeVisible()
  vi.useRealTimers()
})

it('편집: 저장하지 않고 나갔다 와도 쓰던 내용이 남는다', async () => {
  const q = baseContent.questions[0]
  const { unmount } = render(<QuestionEditor content={baseContent} question={q} />)
  await userEvent.type(screen.getAllByRole('textbox', { name: /답변/ })[0], ' More words.')
  unmount()
  render(<QuestionEditor content={baseContent} question={q} />)
  expect((screen.getAllByRole('textbox', { name: /답변/ })[0] as HTMLTextAreaElement).value).toMatch(/More words\.$/)
  expect(screen.getByText(/저장하지 않은 내용/)).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: '저장' }))
  expect(await screen.findByText('저장했어요.')).toBeVisible()
  expect(screen.queryByText(/저장하지 않은 내용/)).toBeNull()
})

it('주제: 이전 녹음도 모두 열 수 있다', () => {
  const attempts = [
    { id: 'old', questionId: '01-1', createdAt: 1, status: 'failed' as const },
    { id: 'new', questionId: '01-1', createdAt: 2, status: 'done' as const },
  ]
  render(<TopicScreen content={baseContent} topic={baseContent.topics[0]} attempts={attempts} />)
  const links = screen.getAllByRole('link', { hidden: true }).map((l) => l.getAttribute('href'))
  expect(links.filter((h) => h?.startsWith('/attempt?'))).toEqual(['/attempt?id=new', '/attempt?id=old'])
})

it('설정: 잘못된 백업 파일이면 이유를 알려준다', async () => {
  render(<SettingsScreen />)
  expect(screen.getByText(/이 기기에만 저장됩니다/)).toBeVisible()
  await userEvent.upload(screen.getByLabelText('백업 가져오기'), new File(['{oops'], 'b.json', { type: 'application/json' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('백업 파일')
})

it('설정: API 키를 저장하고 지운다', async () => {
  render(<SettingsScreen />)
  const input = screen.getByLabelText('Gemini API 키')
  expect(input).toHaveAttribute('type', 'password')
  await userEvent.type(input, '한글')
  await userEvent.click(screen.getByRole('button', { name: '키 저장' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('API 키')
  await userEvent.clear(input)
  await userEvent.type(input, 'AIza1')
  await userEvent.click(screen.getByRole('button', { name: '키 저장' }))
  expect(getApiKey()).toBe('AIza1')
  expect(document.body.innerHTML).not.toContain('AIza1')
  await userEvent.click(screen.getByRole('button', { name: '키 지우기' }))
  expect(getApiKey()).toBeNull()
})

it('설정: 백업에 API 키가 들어가지 않는다', async () => {
  setApiKey('AIza1')
  expect(await exportBackup()).not.toContain('AIza1')
})

it('홈: 키가 없을 때만 설정으로 안내한다', async () => {
  const { unmount } = render(<HomeScreen />)
  expect(await screen.findByRole('link', { name: 'API 키 넣기' })).toHaveAttribute('href', '/settings')
  unmount()
  setApiKey('AIza1')
  render(<HomeScreen />)
  await screen.findByRole('region', { name: '선택주제' })
  expect(screen.queryByRole('link', { name: 'API 키 넣기' })).toBeNull()
})
