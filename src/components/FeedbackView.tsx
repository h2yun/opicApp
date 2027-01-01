'use client'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/lib/db'
import { newReviewItem } from '@/lib/review'
import type { Feedback, FeedbackPoint } from '@/lib/schema'

const CRITERIA: [keyof Feedback['criteria'], string][] = [
  ['tense', '시제'],
  ['flow', '길이와 연결'],
  ['expression', '표현'],
  ['relevance', '질문에 맞는지'],
  ['memorized', '외운 티'],
]

async function saveToReview(attemptId: string, point: FeedbackPoint) {
  const item = newReviewItem(attemptId, point, new Date())
  await db.transaction('rw', db.reviews, async () => {
    // 이미 복습 중인 표현의 진도를 처음으로 되돌리지 않는다.
    if (!(await db.reviews.get(item.id))) await db.reviews.add(item)
  })
}

export function FeedbackView({ attemptId, feedback }: { attemptId: string; feedback: Feedback }) {
  const saved = useLiveQuery(
    async () => new Set((await db.reviews.toArray()).filter((r) => r.attemptId === attemptId).map((r) => r.original)),
    [attemptId],
  )
  const [failed, setFailed] = useState(false)
  const save = async (p: FeedbackPoint) => {
    setFailed(false)
    await saveToReview(attemptId, p).catch(() => setFailed(true))
  }
  return (
    <>
      <section>
        <h2>고칠 점</h2>
        {feedback.points.length === 0 && <p>이번 답변에서는 꼭 고칠 점이 없어요.</p>}
        <ul className="points">
          {feedback.points.map((p) => (
            <li key={p.original}>
              <p className="en before">{p.original}</p>
              <p className="en after">{p.improved}</p>
              <p>{p.reason}</p>
              {saved?.has(p.original) ? (
                <p className="saved">저장됨</p>
              ) : (
                <button onClick={() => void save(p)}>복습에 저장</button>
              )}
            </li>
          ))}
        </ul>
        {failed && (
          <p className="error" role="alert">
            저장하지 못했어요. 기기 저장 공간을 확인해 주세요.
          </p>
        )}
      </section>
      <section>
        <h2>항목별로 보면</h2>
        <dl className="analysis">
          {CRITERIA.map(([key, label]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{feedback.criteria[key]}</dd>
            </div>
          ))}
          <div>
            <dt>발음 (참고용)</dt>
            <dd>{feedback.pronunciationNote}</dd>
          </div>
        </dl>
      </section>
      <section>
        <h2>내가 한 말</h2>
        <p className="en">{feedback.transcript}</p>
      </section>
    </>
  )
}
