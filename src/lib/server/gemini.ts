import { GoogleGenAI } from '@google/genai'
import { z } from 'zod'
import { feedbackSchema, lineAnalysisSchema, type Feedback, type LineAnalysis } from '@/lib/schema'
import { ANALYZE_PROMPT, FEEDBACK_PROMPT } from './prompts'

export type GeminiClient = {
  interactions: {
    create(req: Record<string, unknown>): Promise<{
      output_text?: string
      output_audio?: { data?: string; mime_type?: string }
    }>
  }
}
export type GeminiErrorCode = 'no_key' | 'bad_response' | 'rate_limited' | 'upstream'

export class GeminiError extends Error {
  constructor(public code: GeminiErrorCode, cause?: unknown) {
    super(code, { cause })
    this.name = 'GeminiError'
  }
}

const textModel = () => process.env.GEMINI_TEXT_MODEL || 'gemini-3.8-flash'
const ttsModel = () => process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts'
const VOICES = { A: 'Kore', B: 'Puck' } as const

export function getClient(): GeminiClient {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new GeminiError('no_key')
  return new GoogleGenAI({ apiKey }) as unknown as GeminiClient
}

async function call(client: GeminiClient, req: Record<string, unknown>) {
  try {
    return await client.interactions.create({ ...req, store: false })
  } catch (e) {
    const status = (e as { status?: number; statusCode?: number }).status ?? (e as { statusCode?: number }).statusCode
    throw new GeminiError(status === 429 ? 'rate_limited' : 'upstream', e)
  }
}

async function callJson<T>(client: GeminiClient, schema: z.ZodType<T>, system: string, input: unknown[]): Promise<T> {
  let cause: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await call(client, {
      model: textModel(),
      system_instruction: system,
      input,
      response_format: { type: 'text', mime_type: 'application/json', schema: z.toJSONSchema(schema, { io: 'input' }) },
    })
    try {
      return schema.parse(JSON.parse(res.output_text ?? ''))
    } catch (e) {
      cause = e
    }
  }
  throw new GeminiError('bad_response', cause)
}

export function analyzeLine(client: GeminiClient, args: { sentence: string; question: string }): Promise<LineAnalysis> {
  return callJson(client, lineAnalysisSchema, ANALYZE_PROMPT, [{ type: 'text', text: JSON.stringify(args) }])
}

export async function synthesize(client: GeminiClient, text: string, voice: 'A' | 'B', emotion: string) {
  const res = await call(client, {
    model: ttsModel(),
    input: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: emotion }] }],
    response_format: { type: 'audio', mime_type: 'audio/mp3' },
    generation_config: { speech_config: [{ voice: VOICES[voice], language: 'en-US' }] },
  })
  const audio = res.output_audio
  if (!audio?.data) throw new GeminiError('bad_response')
  return { data: audio.data, mimeType: audio.mime_type ?? 'audio/mp3' }
}

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

// 모델이 빈 항목이나 4개 이상을 보내도 버리지 않고 analyzeSpeech에서 정리한다.
const looseFeedbackSchema = feedbackSchema.extend({
  points: z.array(z.object({ original: z.string(), improved: z.string(), reason: z.string() })),
})

export async function analyzeSpeech(
  client: GeminiClient,
  args: { audio: string; mimeType: string; question: string; skeleton: string[]; script: string },
): Promise<Feedback> {
  const { audio, mimeType, ...context } = args
  const r = await callJson(client, looseFeedbackSchema, FEEDBACK_PROMPT, [
    { type: 'text', text: JSON.stringify(context) },
    { type: 'audio', data: audio, mime_type: mimeType },
  ])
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
  const points = r.points
    .filter((p) => normalize(p.original) && p.improved.trim() && p.reason.trim() && spoken.includes(normalize(p.original)))
    .slice(0, 3)
  return { ...r, transcript, points }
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
