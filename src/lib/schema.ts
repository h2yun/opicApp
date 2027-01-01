import { z } from 'zod'

const text = z.string().trim().min(1)

export const groupSchema = z.enum(['selected', 'surprise', 'roleplay', 'advanced', 'intro'])

export const coreStorySchema = z.object({
  id: text,
  title: text,
  keywords: z.array(text),
  sentences: z.array(text).min(1),
})

export const topicSchema = z.object({ id: text, name: text, group: groupSchema })

export const partSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), en: text }),
  z.object({ type: z.literal('core'), storyId: text, index: z.number().int().min(0) }),
])

export const questionSchema = z.object({
  id: text,
  topicId: text,
  kind: text,
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  question: text,
  skeleton: z.array(text).min(1),
  parts: z.array(partSchema).min(1),
})

export const contentSchema = z.object({
  stories: z.array(coreStorySchema),
  topics: z.array(topicSchema),
  questions: z.array(questionSchema),
})

export const lineAnalysisSchema = z.object({
  ko: text,
  tense: text,
  grammar: text,
  whyGood: text,
  howToReuse: text,
})

export const feedbackPointSchema = z.object({ original: text, improved: text, reason: text })

export const feedbackSchema = z.object({
  heardSpeech: z.boolean(),
  transcript: z.string(),
  points: z.array(feedbackPointSchema).max(3),
  criteria: z.object({
    tense: z.string(),
    flow: z.string(),
    expression: z.string(),
    relevance: z.string(),
    memorized: z.string(),
  }),
  pronunciationNote: z.string(),
})

export type Group = z.infer<typeof groupSchema>
export type CoreStory = z.infer<typeof coreStorySchema>
export type Topic = z.infer<typeof topicSchema>
export type Part = z.infer<typeof partSchema>
export type Question = z.infer<typeof questionSchema>
export type Content = z.infer<typeof contentSchema>
export type LineAnalysis = z.infer<typeof lineAnalysisSchema>
export type FeedbackPoint = z.infer<typeof feedbackPointSchema>
export type Feedback = z.infer<typeof feedbackSchema>
export type Sentence = { en: string; storyId?: string }
