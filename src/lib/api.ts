import { feedbackSchema, lineAnalysisSchema, type Feedback, type LineAnalysis } from './schema'

export type Voice = 'A' | 'B'

export class ApiError extends Error {
  constructor(public code: string, message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn
}

async function post(path: string, body: FormData | object): Promise<Response> {
  const isForm = body instanceof FormData
  let res: Response
  try {
    res = await fetch(path, {
      method: 'POST',
      body: isForm ? body : JSON.stringify(body),
      headers: isForm ? undefined : { 'content-type': 'application/json' },
    })
  } catch {
    throw new ApiError('network', '인터넷 연결을 확인하고 다시 시도해 주세요.')
  }
  if (res.ok) return res
  const error = (await res.json().catch(() => null))?.error
  if (error?.code === 'unauthorized') onUnauthorized()
  throw new ApiError(error?.code ?? 'unknown', error?.message ?? '문제가 생겼습니다. 다시 시도해 주세요.')
}

export const api = {
  async login(passcode: string): Promise<void> {
    await post('/api/login', { passcode })
  },
  async analyze(sentence: string, question: string): Promise<LineAnalysis> {
    return lineAnalysisSchema.parse(await (await post('/api/analyze', { sentence, question })).json())
  },
  async speech(text: string, voice: Voice, emotion: string): Promise<Blob> {
    return (await post('/api/speech', { text, voice, emotion })).blob()
  },
  async feedback(args: { audio: Blob; question: string; skeleton: string[]; script: string }): Promise<Feedback> {
    const form = new FormData()
    form.set('audio', args.audio, 'answer')
    form.set('question', args.question)
    form.set('skeleton', JSON.stringify(args.skeleton))
    form.set('script', args.script)
    return feedbackSchema.parse(await (await post('/api/feedback', form)).json())
  },
}
