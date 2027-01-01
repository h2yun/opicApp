import Link from 'next/link'
import type { Attempt } from '@/lib/db'
import type { Content, Question, Topic } from '@/lib/schema'
import { byPriority } from '@/lib/today'
import { Shell } from './Shell'

const storyIds = (q: Question) => [...new Set(q.parts.flatMap((p) => (p.type === 'core' ? [p.storyId] : [])))]

export function TopicScreen({ content, topic, attempts }: { content: Content; topic: Topic; attempts: Attempt[] }) {
  const questions = byPriority(content.questions.filter((q) => q.topicId === topic.id))
  return (
    <Shell title={topic.name} back="/">
      <ul className="questions">
        {questions.map((q) => {
          const mine = attempts.filter((a) => a.questionId === q.id).sort((a, b) => b.createdAt - a.createdAt)
          return (
            <li key={q.id}>
              <div className="q-head">
                <h2>{q.kind}</h2>
                <span className="muted small">
                  준비 우선순위 {'★'.repeat(q.priority)}
                  {'☆'.repeat(3 - q.priority)}
                </span>
              </div>
              <p className="en">{q.question}</p>
              {storyIds(q).map((id) => (
                <Link key={id} className="story-tag" href={`/core/${id}`}>
                  {content.stories.find((s) => s.id === id)?.title}
                </Link>
              ))}
              <div className="actions">
                <Link className="button primary" href={`/question/${q.id}/listen`}>
                  듣기
                </Link>
                <Link className="button" href={`/question/${q.id}/speak`}>
                  말하기
                </Link>
                <Link className="button" href={`/question/${q.id}/edit`}>
                  대본 고치기
                </Link>
              </div>
              {mine.length > 0 && (
                <p className="small">
                  {mine.length}번 연습함 · <Link href={`/attempt/${mine[0].id}`}>최근 피드백 보기</Link>
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </Shell>
  )
}
