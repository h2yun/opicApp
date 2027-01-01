import type { FeedbackPoint } from './schema'

const INTERVALS = [1, 3, 7, 14]

/** dueDate는 기기 시간대 기준 YYYY-MM-DD다. */
export type ReviewItem = FeedbackPoint & { id: string; attemptId: string; step: number; dueDate: string }

export function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function dueAfter(step: number, now: Date): string {
  const d = new Date(now)
  d.setDate(d.getDate() + INTERVALS[step])
  return localDate(d)
}

/** id가 시도와 표현으로 정해지므로 같은 표현을 두 번 저장해도 하나만 남는다. */
export function newReviewItem(attemptId: string, point: FeedbackPoint, now: Date): ReviewItem {
  return { ...point, id: `${attemptId}:${point.original}`, attemptId, step: 0, dueDate: dueAfter(0, now) }
}

export function gradeReview(item: ReviewItem, correct: boolean, now: Date): ReviewItem {
  const step = correct ? Math.min(item.step + 1, INTERVALS.length - 1) : 0
  return { ...item, step, dueDate: dueAfter(step, now) }
}

export function isDue(item: ReviewItem, now: Date | string): boolean {
  return item.dueDate <= (typeof now === 'string' ? now : localDate(now))
}
