import { z } from 'zod'
import { getClient, synthesize } from '@/lib/server/gemini'
import { protectedRoute, readJson } from '@/lib/server/http'

const body = z.object({
  text: z.string().trim().min(1).max(600),
  voice: z.enum(['A', 'B']),
  emotion: z.string().max(40),
})

export const maxDuration = 60
export const POST = protectedRoute(async (req) => {
  const { text, voice, emotion } = await readJson(req, body)
  const audio = await synthesize(getClient(), text, voice, emotion)
  const type = audio.mimeType === 'audio/mp3' ? 'audio/mpeg' : audio.mimeType
  return new Response(Buffer.from(audio.data, 'base64'), { headers: { 'content-type': type } })
})
