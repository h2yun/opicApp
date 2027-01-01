import { ApiError } from './api-error'
import { getApiKey } from './api-key'
import { createClient } from './gemini/client'
import { analyzeLine, analyzeSpeech, normalizeAudioMime, synthesize } from './gemini/requests'
import type { Feedback, LineAnalysis } from './schema'

export type Voice = 'A' | 'B'

function client() {
  const key = getApiKey()
  if (!key) throw new ApiError('no_key')
  return createClient(key)
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export const api = {
  async analyze(sentence: string, question: string): Promise<LineAnalysis> {
    return analyzeLine(client(), { sentence, question })
  },
  async speech(text: string, voice: Voice, emotion: string): Promise<Blob> {
    const { data, mimeType } = await synthesize(client(), text, voice, emotion)
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
    return new Blob([bytes], { type: mimeType === 'audio/mp3' ? 'audio/mpeg' : mimeType })
  },
  async feedback({ audio, ...context }: { audio: Blob; question: string; skeleton: string[]; script: string }): Promise<Feedback> {
    const gemini = client()
    const mimeType = normalizeAudioMime(audio.type)
    if (!mimeType) throw new ApiError('unsupported_audio')
    return analyzeSpeech(gemini, { audio: await toBase64(audio), mimeType, ...context })
  },
}
