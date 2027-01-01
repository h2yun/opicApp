import Dexie, { type EntityTable } from 'dexie'
import base from '@/content/content.json'
import { api, type Voice } from './api'
import { answerSentences } from './content'
import type { ReviewItem } from './review'
import { coreStorySchema, questionSchema, type Content, type CoreStory, type Feedback, type LineAnalysis, type Question } from './schema'

export type Attempt = {
  id: string
  questionId: string
  createdAt: number
  /** 백업에서 가져온 기록에는 녹음이 없다. */
  audio?: Blob
  status: 'pending' | 'done' | 'failed'
  feedback?: Feedback
}

export const baseContent = base as Content

export const db = new Dexie('opic') as Dexie & {
  storyEdits: EntityTable<CoreStory, 'id'>
  questionEdits: EntityTable<Question, 'id'>
  attempts: EntityTable<Attempt, 'id'>
  reviews: EntityTable<ReviewItem, 'id'>
  speech: EntityTable<{ key: string; audio: Blob }, 'key'>
  analyses: EntityTable<LineAnalysis & { sentence: string }, 'sentence'>
}
db.version(1).stores({
  storyEdits: 'id',
  questionEdits: 'id',
  attempts: 'id, questionId, createdAt',
  reviews: 'id, dueDate',
  speech: 'key',
  analyses: 'sentence',
})

/** 같은 작업이 진행 중이면 새로 시작하지 않고 그 결과를 함께 쓴다. */
function once<T>(running: Map<string, Promise<T>>, key: string, run: () => Promise<T>): Promise<T> {
  const current = running.get(key)
  if (current) return current
  const next = run().finally(() => running.delete(key))
  running.set(key, next)
  return next
}

// 대본

export async function loadContent(): Promise<Content> {
  const [stories, questions] = await Promise.all([db.storyEdits.toArray(), db.questionEdits.toArray()])
  return {
    ...baseContent,
    stories: baseContent.stories.map((s) => {
      const edit = stories.find((e) => e.id === s.id)
      // 기본 대본이 업데이트되어 문장이 늘어도 빈 곳이 생기지 않게 한다.
      return edit ? { ...edit, sentences: s.sentences.map((en, i) => edit.sentences[i] ?? en) } : s
    }),
    questions: baseContent.questions.map((q) => questions.find((e) => e.id === q.id) ?? q),
  }
}

export async function saveStoryEdit(story: CoreStory): Promise<void> {
  const parsed = coreStorySchema.parse(story)
  if (parsed.sentences.length !== baseContent.stories.find((s) => s.id === story.id)?.sentences.length)
    throw new Error('이야기 문장 수는 바꿀 수 없습니다.')
  await db.storyEdits.put(parsed)
}

export async function saveQuestionEdit(question: Question): Promise<void> {
  await db.questionEdits.put(questionSchema.parse(question))
}

export async function resetEdit(id: string): Promise<void> {
  await Promise.all([db.storyEdits.delete(id), db.questionEdits.delete(id)])
}

// 녹음과 피드백

export async function saveAttempt(a: { questionId: string; audio: Blob }): Promise<string> {
  const id = crypto.randomUUID()
  await db.attempts.add({ ...a, id, createdAt: Date.now(), status: 'pending' })
  // 저장 공간이 부족해도 브라우저가 기록을 지우지 않도록 요청한다.
  void globalThis.navigator?.storage?.persist?.().catch(() => {})
  return id
}

const feedbackRuns = new Map<string, Promise<Attempt>>()

export function requestFeedback(attemptId: string): Promise<Attempt> {
  return once(feedbackRuns, attemptId, async () => {
    const attempt = await db.attempts.get(attemptId)
    if (!attempt?.audio) throw new Error('녹음이 없습니다.')
    const content = await loadContent()
    const question = content.questions.find((q) => q.id === attempt.questionId)
    if (!question) throw new Error('질문이 없습니다.')
    await db.attempts.update(attemptId, { status: 'pending' })
    try {
      const feedback = await api.feedback({
        audio: attempt.audio,
        question: question.question,
        skeleton: question.skeleton,
        script: answerSentences(content, question).map((s) => s.en).join(' '),
      })
      await db.attempts.update(attemptId, { status: 'done', feedback })
      return { ...attempt, status: 'done', feedback }
    } catch (e) {
      await db.attempts.update(attemptId, { status: 'failed' })
      throw e
    }
  })
}

// 음성과 문장 분석

/** 다시 쓰려고 저장하는 것이라, 저장 공간이 없어도 받은 결과는 그대로 쓴다. */
const keep = (write: PromiseLike<unknown>) => Promise.resolve(write).catch(() => {})

const speechRuns = new Map<string, Promise<Blob>>()

export function getSpeech(text: string, voice: Voice, emotion: string): Promise<Blob> {
  const key = [voice, emotion, text].join('|')
  return once(speechRuns, key, async () => {
    const saved = await db.speech.get(key)
    if (saved) return saved.audio
    const audio = await api.speech(text, voice, emotion)
    await keep(db.speech.put({ key, audio }))
    return audio
  })
}

const analysisRuns = new Map<string, Promise<LineAnalysis>>()

export function getAnalysis(sentence: string, question: string): Promise<LineAnalysis> {
  return once(analysisRuns, sentence, async () => {
    const saved = await db.analyses.get(sentence)
    const result = saved ?? (await api.analyze(sentence, question))
    if (!saved) await keep(db.analyses.put({ ...result, sentence }))
    const { ko, tense, grammar, whyGood, howToReuse } = result
    return { ko, tense, grammar, whyGood, howToReuse }
  })
}
