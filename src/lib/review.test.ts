import { expect, it } from 'vitest'
import { gradeReview, isDue, newReviewItem } from './review'

const point = { original: 'I go', improved: 'I went', reason: '과거' }
const now = new Date(2027, 0, 1, 0, 30) // UTC로는 전날

it('1, 3, 7, 14일 간격이며 마지막은 14일을 유지한다', () => {
  let item = newReviewItem('a', point, now)
  const due = [item.dueDate]
  for (let i = 0; i < 4; i++) {
    item = gradeReview(item, true, now)
    due.push(item.dueDate)
  }
  expect(due).toEqual(['2027-01-02', '2027-01-04', '2027-01-08', '2027-01-15', '2027-01-15'])
})

it('틀리면 1일로 돌아간다', () => {
  const item = gradeReview({ ...newReviewItem('a', point, now), step: 3 }, false, now)
  expect([item.step, item.dueDate]).toEqual([0, '2027-01-02'])
})

it('기기 날짜가 되면 바로 나온다', () => {
  const item = newReviewItem('a', point, now)
  expect(isDue(item, new Date(2027, 0, 1, 23, 59))).toBe(false)
  expect(isDue(item, new Date(2027, 0, 2, 0, 1))).toBe(true)
})

it('같은 시도의 같은 표현은 같은 id를 갖는다', () =>
  expect(newReviewItem('a', point, now).id).toBe(newReviewItem('a', point, now).id))
