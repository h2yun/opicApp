import type { Content, Question, Sentence } from './schema.ts'

const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })

export function splitSentences(text: string): string[] {
  return [...segmenter.segment(text)].map((s) => s.segment.trim()).filter(Boolean)
}

export function answerSentences(content: Content, question: Question): Sentence[] {
  return question.parts.flatMap((part): Sentence[] => {
    if (part.type === 'text') return splitSentences(part.en).map((en) => ({ en }))
    const en = content.stories.find((s) => s.id === part.storyId)?.sentences[part.index]
    return en ? [{ en, storyId: part.storyId }] : []
  })
}

export function questionsUsing(content: Content, storyId: string): Question[] {
  return content.questions.filter((q) => q.parts.some((p) => p.type === 'core' && p.storyId === storyId))
}
