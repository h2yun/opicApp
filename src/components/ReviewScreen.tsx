'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { useState } from 'react'
import { db } from '@/lib/db'
import { gradeReview, isDue, type ReviewItem } from '@/lib/review'
import { useToday } from '@/lib/use-today'
import { Shell } from './Shell'

function Card({ item }: { item: ReviewItem }) {
  const [shown, setShown] = useState(false)
  const grade = (correct: boolean) => void db.reviews.put(gradeReview(item, correct, new Date()))
  return (
    <section className="card">
      <p className="muted">이 표현을 어떻게 고칠까요? 소리 내어 말해 보세요.</p>
      <p className="en before">{item.original}</p>
      {shown ? (
        <>
          <p className="en after">{item.improved}</p>
          <p>{item.reason}</p>
          <div className="actions">
            <button className="primary" onClick={() => grade(true)}>
              맞음
            </button>
            <button onClick={() => grade(false)}>틀림</button>
          </div>
        </>
      ) : (
        <button className="primary" onClick={() => setShown(true)}>
          확인
        </button>
      )}
    </section>
  )
}

export function ReviewScreen() {
  const date = useToday()
  const items = useLiveQuery(async () => (await db.reviews.orderBy('dueDate').toArray()).filter((r) => isDue(r, date)), [date])
  if (!items) return null
  return (
    <Shell title="복습" back="/">
      {items.length > 0 ? (
        <>
          <p className="hint">{items.length}개 남았어요.</p>
          <Card key={items[0].id} item={items[0]} />
        </>
      ) : (
        <section className="notice">
          <h2>오늘 복습을 마쳤어요</h2>
          <p>피드백에서 저장한 표현은 1일, 3일, 7일, 14일 뒤에 다시 나와요.</p>
          <Link className="button primary" href="/">
            홈으로
          </Link>
        </section>
      )}
    </Shell>
  )
}
