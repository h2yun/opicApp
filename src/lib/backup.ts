import { z } from 'zod'
import { db } from './db'
import { coreStorySchema, feedbackPointSchema, feedbackSchema, lineAnalysisSchema, questionSchema } from './schema'

const backupSchema = z.object({
  version: z.literal(1),
  storyEdits: z.array(coreStorySchema),
  questionEdits: z.array(questionSchema),
  attempts: z.array(
    z.object({
      id: z.string().min(1),
      questionId: z.string().min(1),
      createdAt: z.number(),
      status: z.enum(['pending', 'done', 'failed']),
      feedback: feedbackSchema.optional(),
    }),
  ),
  reviews: z.array(
    feedbackPointSchema.extend({
      id: z.string().min(1),
      attemptId: z.string().min(1),
      step: z.number().int().min(0).max(3),
      dueDate: z.iso.date(),
    }),
  ),
  analyses: z.array(lineAnalysisSchema.extend({ sentence: z.string().min(1) })),
})

export async function exportBackup(): Promise<string> {
  const [storyEdits, questionEdits, attempts, reviews, analyses] = await Promise.all([
    db.storyEdits.toArray(),
    db.questionEdits.toArray(),
    db.attempts.toArray(),
    db.reviews.toArray(),
    db.analyses.toArray(),
  ])
  return JSON.stringify({
    version: 1,
    storyEdits,
    questionEdits,
    attempts: attempts.map(({ audio: _, ...rest }) => rest),
    reviews,
    analyses,
  })
}

/** 전체를 검증한 뒤에만 쓴다. 같은 id는 덮어쓰고 나머지는 그대로 둔다. 이 기기의 녹음과 이미 받은 피드백은 지우지 않는다. */
export async function importBackup(json: string): Promise<void> {
  const data = backupSchema.parse(JSON.parse(json))
  await db.transaction('rw', [db.storyEdits, db.questionEdits, db.attempts, db.reviews, db.analyses], async () => {
    await db.storyEdits.bulkPut(data.storyEdits)
    await db.questionEdits.bulkPut(data.questionEdits)
    for (const a of data.attempts) {
      const mine = await db.attempts.get(a.id)
      if (mine?.status === 'done' && a.status !== 'done') continue
      await db.attempts.put(mine?.audio ? { ...a, audio: mine.audio } : a)
    }
    await db.reviews.bulkPut(data.reviews)
    await db.analyses.bulkPut(data.analyses)
  })
}
