'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import { useParams } from 'next/navigation'
import { Shell } from '@/components/Shell'
import { TopicScreen } from '@/components/TopicScreen'
import { db } from '@/lib/db'
import { useContent } from '@/lib/use-content'

export default function Page() {
  const { id } = useParams<{ id: string }>()
  const content = useContent()
  const attempts = useLiveQuery(() => db.attempts.toArray())
  if (!content || !attempts) return null
  const topic = content.topics.find((t) => t.id === id)
  if (!topic)
    return (
      <Shell title="주제" back="/">
        <p>없는 주제예요.</p>
      </Shell>
    )
  return <TopicScreen content={content} topic={topic} attempts={attempts} />
}
