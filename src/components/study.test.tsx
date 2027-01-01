import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { answerSentences } from '@/lib/content'
import { baseContent, db } from '@/lib/db'
import * as dbModule from '@/lib/db'
import { ApiError } from '@/lib/api-error'
import { canLeave } from '@/lib/leave-guard'
import { sampleFeedback, silentFeedback } from '@/lib/test-helpers'
import { AttemptScreen } from './AttemptScreen'
import { ListenScreen } from './ListenScreen'
import { ShadowScreen } from './ShadowScreen'
import { SpeakScreen } from './SpeakScreen'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const question = baseContent.questions.find((q) => q.id === '06-4')!
const sentences = answerSentences(baseContent, question)
const core = sentences.find((s) => s.storyId)!.en
const props = { content: baseContent, question }
const audio = new Blob(['abc'], { type: 'audio/webm' })

beforeEach(async () => {
  push.mockReset()
  await Promise.all(db.tables.map((t) => t.clear()))
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) {
    if (this.src.startsWith('blob:')) setTimeout(() => this.dispatchEvent(new Event('ended')))
  })
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
})

it('듣기: 문장을 탭하면 다섯 가지 분석이 보인다', async () => {
  vi.spyOn(dbModule, 'getAnalysis').mockResolvedValue({ ko: '해석값', tense: '시제값', grammar: '문법값', whyGood: '이유값', howToReuse: '응용값' })
  render(<ListenScreen {...props} />)
  await userEvent.click(screen.getByRole('button', { name: core }))
  for (const t of ['해석', '시제', '문법 포인트', '좋은 이유', '실전 응용']) expect(await screen.findByText(t)).toBeVisible()
  for (const t of ['해석값', '시제값', '문법값', '이유값', '응용값']) expect(screen.getByText(t)).toBeVisible()
})

it('듣기: 질문은 B, 답변은 A 목소리로 차례로 재생한다', async () => {
  const speech = vi.spyOn(dbModule, 'getSpeech').mockResolvedValue(audio)
  render(<ListenScreen {...props} />)
  await userEvent.click(screen.getByRole('button', { name: '전체 듣기' }))
  await waitFor(() => expect(screen.getByRole('button', { name: '전체 듣기' })).toBeInTheDocument())
  const order = [...new Map(speech.mock.calls.map(([t, v]) => [t, v]))]
  expect(order).toEqual([[question.question, 'B'], ...sentences.map((s) => [s.en, 'A'])])
})

it('듣기: 음성을 만들지 못하면 이유를 보여준다', async () => {
  vi.spyOn(dbModule, 'getSpeech').mockRejectedValue(new ApiError('no_key'))
  render(<ListenScreen {...props} />)
  await userEvent.click(screen.getByRole('button', { name: '전체 듣기' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('API 키')
  expect(screen.getByRole('link', { name: '설정 열기' })).toHaveAttribute('href', '/settings')
})

it('따라하기: 가리면 이야기 문장이 사라지고 탭하면 보인다', async () => {
  render(<ShadowScreen {...props} />)
  expect(screen.getByText(core)).toBeVisible()
  await userEvent.click(screen.getByRole('switch', { name: '이야기 문장 가리기' }))
  expect(screen.queryByText(core)).toBeNull()
  await userEvent.click(screen.getAllByRole('button', { name: /가린 문장/ })[0])
  expect(screen.getByText(core)).toBeVisible()
})

it('말하기: 질문과 뼈대만 있고 답변은 없다', () => {
  const { container } = render(<SpeakScreen {...props} />)
  expect(screen.getByText(question.question)).toBeVisible()
  for (const s of question.skeleton) expect(screen.getByText(s)).toBeVisible()
  for (const s of sentences) expect(container).not.toHaveTextContent(s.en)
  expect(screen.getByText(/Gemini로 전송됩니다/)).toBeVisible()
})

it('말하기: 마이크를 거부하면 허용 방법을 알려준다', async () => {
  vi.stubGlobal('MediaRecorder', class { static isTypeSupported = () => true })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: async () => { throw new DOMException('no', 'NotAllowedError') } }, configurable: true,
  })
  render(<SpeakScreen {...props} />)
  await userEvent.click(screen.getByRole('button', { name: '녹음 시작' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/마이크.*허용/)
})

it('말하기: 녹음 중에 나가려 하면 먼저 묻는다', async () => {
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported = () => true
    state = 'inactive'
    start() { this.state = 'recording' }
    stop() { this.state = 'inactive' }
  })
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [] }) }, configurable: true })
  const confirm = vi.fn(() => false)
  vi.stubGlobal('confirm', confirm)
  render(<SpeakScreen {...props} />)
  expect(canLeave()).toBe(true)
  await userEvent.click(screen.getByRole('button', { name: '녹음 시작' }))
  await screen.findByRole('button', { name: /녹음 끝내기/ })
  const click = new MouseEvent('click', { bubbles: true, cancelable: true })
  screen.getByRole('link', { name: '뒤로' }).dispatchEvent(click)
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('녹음'))
  expect(click.defaultPrevented).toBe(true)
  expect(canLeave()).toBe(false)
})

const attempt = (over: object) => db.attempts.put({ id: 'a1', questionId: '06-4', createdAt: 1, status: 'done', audio, ...over })

it('피드백: 저장을 두 번 눌러도 복습 항목은 하나고 진도를 지우지 않는다', async () => {
  await attempt({ feedback: sampleFeedback })
  render(<AttemptScreen id="a1" />)
  const save = await screen.findByRole('button', { name: /복습에 저장/ })
  await act(async () => { save.click(); save.click() })
  await waitFor(async () => expect(await db.reviews.count()).toBe(1))
  expect(await screen.findByText('저장됨')).toBeVisible()
  expect(screen.getByText(/참고용/)).toBeVisible()
  expect(document.body).not.toHaveTextContent(/\b(AL|IH|IM\d?)\b/)
})

it('피드백: 말소리가 없으면 안내와 다시 녹음만 보인다', async () => {
  await attempt({ feedback: silentFeedback })
  render(<AttemptScreen id="a1" />)
  expect(await screen.findByText('말소리를 듣지 못했어요')).toBeVisible()
  const main = screen.getByRole('main')
  expect(within(main).getByRole('link', { name: '다시 녹음' })).toHaveAttribute('href', '/question/06-4/speak')
  expect(within(main).queryByText('고칠 점')).toBeNull()
})

it('피드백: 실패한 녹음은 다시 듣고 다시 분석할 수 있다', async () => {
  await attempt({ status: 'failed' })
  const run = vi.spyOn(dbModule, 'requestFeedback').mockRejectedValue(new ApiError('upstream'))
  render(<AttemptScreen id="a1" />)
  const again = await screen.findByRole('button', { name: '다시 분석' })
  expect(screen.getByLabelText('내 녹음')).toBeInTheDocument()
  expect(run).not.toHaveBeenCalled()
  await userEvent.click(again)
  expect(await screen.findByRole('alert')).toHaveTextContent('Gemini')
})

it('피드백: 분석 중에 새로고침했으면 이어서 분석한다', async () => {
  await attempt({ status: 'pending' })
  const run = vi.spyOn(dbModule, 'requestFeedback').mockReturnValue(new Promise(() => {}))
  render(<AttemptScreen id="a1" />)
  expect(await screen.findByText(/분석하고 있어요/)).toBeVisible()
  expect(run).toHaveBeenCalledWith('a1')
})
