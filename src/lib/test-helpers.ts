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
export const apiFailure = (status: number, code: string, message = '실패') =>
  Response.json({ error: { code, message } }, { status })
