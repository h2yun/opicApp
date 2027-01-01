import { z } from 'zod'
import { analyzeSpeech, getClient, normalizeAudioMime } from '@/lib/server/gemini'
import { HttpError, protectedRoute } from '@/lib/server/http'

const MAX_AUDIO = 4 * 1024 * 1024
const fields = z.object({
  audio: z.instanceof(Blob),
  question: z.string().trim().min(1).max(600),
  skeleton: z.string().max(2000).transform((s, ctx): string[] => {
    try {
      return z.array(z.string()).parse(JSON.parse(s))
    } catch {
      ctx.addIssue({ code: 'custom', message: 'skeleton' })
      return z.NEVER
    }
  }),
  script: z.string().max(6000),
})

export const maxDuration = 60
export const POST = protectedRoute(async (req) => {
  const form = await req.formData().catch(() => null)
  const parsed = fields.safeParse(form && Object.fromEntries(form))
  if (!parsed.success) throw new HttpError('bad_request')
  const { audio, ...context } = parsed.data
  if (audio.size > MAX_AUDIO) throw new HttpError('too_large')
  const mimeType = normalizeAudioMime(audio.type)
  if (!mimeType) throw new HttpError('unsupported_audio')
  const data = Buffer.from(await audio.arrayBuffer()).toString('base64')
  return Response.json(await analyzeSpeech(getClient(), { audio: data, mimeType, ...context }))
})
