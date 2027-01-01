'use client'
import { useParams } from 'next/navigation'
import type { ComponentType } from 'react'
import type { Content, Question } from '@/lib/schema'
import { useContent } from '@/lib/use-content'
import { Shell } from './Shell'

export function QuestionPage({ screen: Screen }: { screen: ComponentType<{ content: Content; question: Question }> }) {
  const { id } = useParams<{ id: string }>()
  const content = useContent()
  if (!content) return null
  const question = content.questions.find((q) => q.id === id)
  if (!question)
    return (
      <Shell title="질문" back="/">
        <p>없는 질문이에요.</p>
      </Shell>
    )
  return <Screen key={id} content={content} question={question} />
}
