'use client'
import Link from 'next/link'
import { useState, type FormEvent, type ReactNode } from 'react'
import { questionsUsing, splitSentences } from '@/lib/content'
import { baseContent, resetEdit, saveQuestionEdit, saveStoryEdit } from '@/lib/db'
import type { Content, CoreStory, Question } from '@/lib/schema'
import { useDraft } from '@/lib/use-draft'
import { Shell } from './Shell'

// 서버가 한 번에 받는 길이와 같다.
const MAX_SENTENCE = 600
const MAX_SCRIPT = 6000

type Message = { kind: 'saved' | 'error'; text: string }

type EditorFormProps = { onSave: () => void; onReset: () => void; message?: Message; dirty: boolean; children: ReactNode }

function EditorForm({ onSave, onReset, message, dirty, children }: EditorFormProps) {
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSave()
  }
  return (
    <form className="editor" onSubmit={submit}>
      {children}
      <div className="dock">
        {dirty && message?.kind !== 'error' && <p className="muted small">저장하지 않은 내용이 있어요.</p>}
        {message && (message.kind === 'error' || !dirty) && (
          <p className={message.kind} role={message.kind === 'error' ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}
        <button className="primary">저장</button>
        <button type="button" onClick={onReset}>
          기본 대본으로 되돌리기
        </button>
      </div>
    </form>
  )
}

function useSaver() {
  const [message, setMessage] = useState<Message>()
  const run = async (work: () => Promise<void>, done: string) => {
    try {
      await work()
      setMessage({ kind: 'saved', text: done })
    } catch {
      setMessage({ kind: 'error', text: '저장하지 못했어요. 다시 시도해 주세요.' })
    }
  }
  return { message, run, fail: (text: string) => setMessage({ kind: 'error', text }) }
}

export function StoryEditor({ content, story }: { content: Content; story: CoreStory }) {
  const { value: sentences, dirty, change: setSentences, settle } = useDraft(`story-${story.id}`, story.sentences)
  const { message, run, fail } = useSaver()
  const used = questionsUsing(content, story.id)
  const topicName = (q: Question) => content.topics.find((t) => t.id === q.topicId)?.name

  const save = () => {
    if (sentences.some((s) => !s.trim())) return fail('빈 문장이 있어요. 모두 채워 주세요.')
    void run(async () => {
      await saveStoryEdit({ ...story, sentences })
      settle(sentences)
    }, '저장했어요.')
  }
  const reset = () =>
    void run(async () => {
      await resetEdit(story.id)
      settle(baseContent.stories.find((s) => s.id === story.id)!.sentences)
    }, '기본 대본으로 되돌렸어요.')

  return (
    <Shell title={story.title} back="/">
      <p className="hint">{story.keywords.join(' → ')}</p>
      <p>
        저장하면 질문 {used.length}개의 답변이 함께 바뀝니다: {used.map(topicName).join(', ')}
      </p>
      <EditorForm onSave={save} onReset={reset} message={message} dirty={dirty}>
        {sentences.map((s, i) => (
          <label key={i}>
            {i + 1}번째 문장
            <textarea
              className="en"
              rows={3}
              maxLength={MAX_SENTENCE}
              value={s}
              onChange={(e) => setSentences(sentences.map((x, j) => (j === i ? e.target.value : x)))}
            />
          </label>
        ))}
      </EditorForm>
    </Shell>
  )
}

export function QuestionEditor({ content, question }: { content: Content; question: Question }) {
  const initial = (q: Question) => ({ question: q.question, skeleton: q.skeleton.join('\n'), parts: q.parts })
  const { value: draft, dirty, change: setDraft, settle } = useDraft(`question-${question.id}`, initial(question))
  const { message, run, fail } = useSaver()
  const coreText = (storyId: string, index: number) => content.stories.find((s) => s.id === storyId)?.sentences[index]

  const save = () => {
    const items = draft.skeleton.split('\n').map((s) => s.trim()).filter(Boolean)
    const parts = draft.parts.filter((p) => p.type === 'core' || p.en.trim())
    if (!draft.question.trim() || !items.length || !parts.length) return fail('질문, 뼈대, 답변을 모두 채워 주세요.')
    const texts = parts.flatMap((p) => (p.type === 'text' ? [p.en] : []))
    if (texts.flatMap(splitSentences).some((s) => s.length > MAX_SENTENCE))
      return fail(`한 문장은 ${MAX_SENTENCE}자까지예요. 마침표로 나눠 주세요.`)
    if (texts.join(' ').length > MAX_SCRIPT - 1500) return fail('답변이 너무 길어요. 줄여 주세요.')
    void run(async () => {
      const next = { ...question, question: draft.question, skeleton: items, parts }
      await saveQuestionEdit(next)
      settle(initial(next))
    }, '저장했어요.')
  }
  const reset = () =>
    void run(async () => {
      await resetEdit(question.id)
      settle(initial(baseContent.questions.find((q) => q.id === question.id)!))
    }, '기본 대본으로 되돌렸어요.')

  return (
    <Shell title="대본 고치기" back={`/topic/${question.topicId}`}>
      <EditorForm onSave={save} onReset={reset} message={message} dirty={dirty}>
        <label>
          질문
          <textarea
            className="en"
            rows={3}
            maxLength={MAX_SENTENCE}
            value={draft.question}
            onChange={(e) => setDraft({ ...draft, question: e.target.value })}
          />
        </label>
        <label>
          뼈대 (한 줄에 하나)
          <textarea rows={4} maxLength={300} value={draft.skeleton} onChange={(e) => setDraft({ ...draft, skeleton: e.target.value })} />
        </label>
        {draft.parts.map((p, i) =>
          p.type === 'core' ? (
            <p key={i} className="en">
              <span className="core">{coreText(p.storyId, p.index)}</span>{' '}
              <Link className="small" href={`/core/${p.storyId}`}>
                이야기에서 고치기
              </Link>
            </p>
          ) : (
            <label key={i}>
              답변 {i + 1}
              <textarea
                className="en"
                rows={Math.max(3, Math.ceil(p.en.length / 38))}
                value={p.en}
                onChange={(e) =>
                  setDraft({ ...draft, parts: draft.parts.map((x, j) => (j === i ? { type: 'text', en: e.target.value } : x)) })
                }
              />
            </label>
          ),
        )}
      </EditorForm>
    </Shell>
  )
}
