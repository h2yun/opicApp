import type { Feedback } from './schema'

export const sampleFeedback: Feedback = {
  heardSpeech: true,
  transcript: 'I go to the park yesterday.',
  points: [{ original: 'I go', improved: 'I went', reason: '어제 일이라 과거형을 쓴다.' }],
  criteria: { tense: '과거형이 빠졌어요.', flow: '짧아요.', expression: '자연스러워요.', relevance: '맞아요.', memorized: '자연스러워요.' },
  pronunciationNote: 'park의 r이 약해요.',
}
export const silentFeedback: Feedback = {
  heardSpeech: false,
  transcript: '',
  points: [],
  criteria: { tense: '', flow: '', expression: '', relevance: '', memorized: '' },
  pronunciationNote: '',
}
const gemini = (content: object) => Response.json({ steps: [{ type: 'model_output', content: [content] }] })
export const geminiJson = (value: unknown) => gemini({ type: 'text', text: JSON.stringify(value) })
export const geminiAudio = (data: string) => gemini({ type: 'audio', data: btoa(data), mime_type: 'audio/mp3' })
export const geminiFailure = (status: number, reason = 'UNAVAILABLE') =>
  Response.json([{ error: { code: status, details: [{ reason }] } }], { status })
