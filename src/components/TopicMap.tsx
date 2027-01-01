import Link from 'next/link'
import type { Attempt } from '@/lib/db'
import type { Content, Group } from '@/lib/schema'

const GROUPS: [Group, string][] = [
  ['selected', '선택주제'],
  ['surprise', '돌발주제'],
  ['roleplay', '롤플레이 11~13번'],
  ['advanced', '고난도 14~15번'],
  ['intro', '자기소개 1번'],
]

export function TopicMap({ content, attempts }: { content: Content; attempts: Attempt[] }) {
  const practiced = new Set(attempts.map((a) => a.questionId))
  return GROUPS.map(([group, label]) => (
    <section key={group} aria-labelledby={`g-${group}`}>
      <h2 id={`g-${group}`}>{label}</h2>
      <div className="map">
        {content.topics
          .filter((t) => t.group === group)
          .map((t) => {
            const questions = content.questions.filter((q) => q.topicId === t.id)
            const done = questions.filter((q) => practiced.has(q.id)).length
            return (
              <Link key={t.id} href={`/topic/${t.id}`}>
                <span>{t.name}</span>
                <span className="pips" aria-hidden="true">
                  {questions.map((q) => (
                    <i key={q.id} className={practiced.has(q.id) ? 'on' : undefined} />
                  ))}
                </span>
                <span className="count">
                  {done}/{questions.length}
                </span>
              </Link>
            )
          })}
      </div>
    </section>
  ))
}
