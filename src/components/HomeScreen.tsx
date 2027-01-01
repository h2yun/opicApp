'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { getApiKey } from '@/lib/api-key'
import { questionsUsing } from '@/lib/content'
import { db } from '@/lib/db'
import { isDue } from '@/lib/review'
import { todayQuestion } from '@/lib/today'
import { useToday } from '@/lib/use-today'
import { useContent } from '@/lib/use-content'
import { Shell } from './Shell'
import { TopicMap } from './TopicMap'

export function HomeScreen() {
  const content = useContent()
  const attempts = useLiveQuery(() => db.attempts.toArray())
  const date = useToday()
  const due = useLiveQuery(async () => (await db.reviews.toArray()).filter((r) => isDue(r, date)).length, [date])
  if (!content || !attempts) return null
  const today = todayQuestion(content, attempts)

  return (
    <Shell title="오픽 돌려쓰기" action={<Link href="/settings">설정</Link>}>
      {!getApiKey() && (
        <section className="key-note">
          <p>Gemini API 키를 넣으면 음성 듣기, 문장 분석, 말하기 피드백을 쓸 수 있어요.</p>
          <Link className="button" href="/settings">
            API 키 넣기
          </Link>
        </section>
      )}
      {today && (
        <section className="today" aria-labelledby="today">
          <h2 id="today">
            오늘의 질문 <span>{content.topics.find((t) => t.id === today.topicId)?.name}</span>
          </h2>
          <p className="en">{today.question}</p>
          <Link className="button primary" href={`/question/${today.id}/listen`}>
            듣기부터 시작하기
          </Link>
        </section>
      )}
      <Link className="row" href="/review">
        <span>오늘 복습할 표현</span>
        <strong>{due ?? 0}개</strong>
      </Link>
      <TopicMap content={content} attempts={attempts} />
      <section aria-labelledby="stories">
        <h2 id="stories">돌려쓰는 이야기 {content.stories.length}개</h2>
        <div className="rows">
          {content.stories.map((s) => (
            <Link key={s.id} className="row" href={`/core/${s.id}`}>
              <span>{s.title}</span>
              <span className="count">질문 {questionsUsing(content, s.id).length}개</span>
            </Link>
          ))}
        </div>
      </section>
    </Shell>
  )
}
