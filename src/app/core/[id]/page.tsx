'use client'
import { useParams } from 'next/navigation'
import { StoryEditor } from '@/components/ScriptEditor'
import { Shell } from '@/components/Shell'
import { useContent } from '@/lib/use-content'

export default function Page() {
  const { id } = useParams<{ id: string }>()
  const content = useContent()
  if (!content) return null
  const story = content.stories.find((s) => s.id === id)
  if (!story)
    return (
      <Shell title="이야기" back="/">
        <p>없는 이야기예요.</p>
      </Shell>
    )
  return <StoryEditor key={id} content={content} story={story} />
}
