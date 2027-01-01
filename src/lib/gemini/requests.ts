import { z } from 'zod'
import { feedbackSchema, lineAnalysisSchema, type Feedback, type FeedbackPoint, type LineAnalysis } from '@/lib/schema'
import { ApiError } from '../api-error'
import type { GeminiClient } from './client'
import { ANALYZE_PROMPT, FEEDBACK_PROMPT } from './prompts'

const TEXT_MODEL = 'gemini-3.8-flash'
const TTS_MODEL = 'gemini-3.8-flash-tts'
const VOICES = { A: 'Kore', B: 'Puck' } as const

const call = (client: GeminiClient, req: Record<string, unknown>) => client.interactions.create({ ...req, store: false })

async function callJson<T, R = T>(
  client: GeminiClient,
  schema: z.ZodType<T>,
  system: string,
  input: unknown[],
  refine: (value: T) => R = (value) => value as unknown as R,
): Promise<R> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await call(client, {
      model: TEXT_MODEL,
      system_instruction: system,
      input,
      response_format: { type: 'text', mime_type: 'application/json', schema: z.toJSONSchema(schema, { io: 'input' }) },
    })
    try {
      return refine(schema.parse(JSON.parse(res.output_text ?? '')))
    } catch {
      // 형식이 틀린 답은 한 번만 다시 요청한다.
    }
  }
  throw new ApiError('bad_response')
}

export function analyzeLine(client: GeminiClient, args: { sentence: string; question: string }): Promise<LineAnalysis> {
  return callJson(client, lineAnalysisSchema, ANALYZE_PROMPT, [{ type: 'text', text: JSON.stringify(args) }])
}

export async function synthesize(client: GeminiClient, text: string, voice: 'A' | 'B', emotion: string) {
  const res = await call(client, {
    model: TTS_MODEL,
    input: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: emotion }] }],
    response_format: { type: 'audio', mime_type: 'audio/mp3' },
    generation_config: { speech_config: [{ voice: VOICES[voice], language: 'en-US' }] },
  })
  const audio = res.output_audio
  if (!audio?.data) throw new ApiError('bad_response')
  return { data: audio.data, mimeType: audio.mime_type ?? 'audio/mp3' }
}

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// 모델이 빈 항목이나 4개 이상을 보내도 버리지 않고 cleanFeedback에서 정리한다.
const looseFeedbackSchema = feedbackSchema.extend({
  points: z.array(z.object({ original: z.string(), improved: z.string(), reason: z.string() })),
})

function cleanFeedback(r: z.infer<typeof looseFeedbackSchema>): Feedback {
  const transcript = r.transcript.trim()
  if (!r.heardSpeech || !transcript) {
    return {
      heardSpeech: false,
      transcript: '',
      points: [],
      criteria: { tense: '', flow: '', expression: '', relevance: '', memorized: '' },
      pronunciationNote: '',
    }
  }
  const spoken = normalize(transcript)
  const points = new Map<string, FeedbackPoint>()
  for (const p of r.points) {
    const original = normalize(p.original)
    if (original && spoken.includes(original) && p.improved.trim() && p.reason.trim() && !points.has(original))
      points.set(original, p)
  }
  // 지적은 있었는데 쓸 수 있는 것이 없으면 "고칠 점 없음"으로 보이지 않게 다시 요청한다.
  if (r.points.length > 0 && points.size === 0) throw new Error('고칠 점이 전사문과 맞지 않습니다')
  return { ...r, transcript, points: [...points.values()].slice(0, 3) }
}

export function analyzeSpeech(
  client: GeminiClient,
  args: { audio: string; mimeType: string; question: string; skeleton: string[]; script: string },
): Promise<Feedback> {
  const { audio, mimeType, ...context } = args
  const input = [
    { type: 'text', text: JSON.stringify(context) },
    { type: 'audio', data: audio, mime_type: mimeType },
  ]
  return callJson(client, looseFeedbackSchema, FEEDBACK_PROMPT, input, cleanFeedback)
}

const MIMES = {
  'audio/webm': 'audio/webm',
  'audio/mp4': 'audio/m4a',
  'audio/m4a': 'audio/m4a',
  'audio/x-m4a': 'audio/m4a',
  'audio/ogg': 'audio/ogg',
  'audio/wav': 'audio/wav',
} as const

export function normalizeAudioMime(mime: string): (typeof MIMES)[keyof typeof MIMES] | null {
  return MIMES[mime.split(';')[0].trim().toLowerCase() as keyof typeof MIMES] ?? null
}
