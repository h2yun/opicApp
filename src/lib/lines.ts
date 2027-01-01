import { answerSentences } from './content'
import type { Content, Question, Sentence } from './schema'
import type { PlayerLine } from './use-player'

const ASK = { voice: 'B', emotion: 'friendly and curious' } as const
const ANSWER = { voice: 'A', emotion: 'casual and conversational' } as const

export const questionLine = (q: Question): PlayerLine => ({ en: q.question, ...ASK })

export const answerLines = (content: Content, q: Question): (PlayerLine & Sentence)[] =>
  answerSentences(content, q).map((s) => ({ ...s, ...ANSWER }))
