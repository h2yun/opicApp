import type { Attempt } from './db'
import type { Content, Question } from './schema'

/** 준비 우선순위가 높은 순, 같으면 대본 순서다. */
export const byPriority = (questions: Question[]) => questions.toSorted((a, b) => b.priority - a.priority)

export function todayQuestion(content: Content, attempts: Attempt[]): Question | undefined {
  const last = new Map<string, number>()
  for (const a of attempts) last.set(a.questionId, Math.max(last.get(a.questionId) ?? 0, a.createdAt))
  const ordered = byPriority(content.questions)
  return (
    ordered.find((q) => !last.has(q.id)) ?? ordered.toSorted((a, b) => last.get(a.id)! - last.get(b.id)!)[0]
  )
}
