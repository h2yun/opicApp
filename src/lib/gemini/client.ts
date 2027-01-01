import { ApiError, type ApiErrorCode } from '../api-error'

const URL = 'https://generativelanguage.googleapis.com/v1/interactions'
const TIMEOUT = 120_000

type Content = { type: string; text?: string; data?: string; mime_type?: string }
type Interaction = { steps?: { type: string; content?: Content[] }[] }

export type GeminiClient = {
  interactions: {
    create(req: Record<string, unknown>): Promise<{ output_text?: string; output_audio?: { data?: string; mime_type?: string } }>
  }
}

async function errorCode(res: Response): Promise<ApiErrorCode> {
  if (res.status === 429) return 'rate_limited'
  if (res.status === 401 || res.status === 403) return 'bad_key'
  // 틀린 키는 400으로 오고, 이유는 본문에만 있다.
  return (await res.text().catch(() => '')).includes('API_KEY_INVALID') ? 'bad_key' : 'upstream'
}

/** 공식 SDK가 보내는 요청과 같은 모양으로 앱에서 바로 부른다. */
export function createClient(apiKey: string): GeminiClient {
  const create = async (req: Record<string, unknown>) => {
    let res: Response
    let body: string
    try {
      res = await fetch(URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(req),
        signal: AbortSignal.timeout(TIMEOUT),
      })
      if (!res.ok) throw new ApiError(await errorCode(res))
      body = await res.text()
    } catch (e) {
      if (e instanceof ApiError) throw e
      throw new ApiError((e as Error).name === 'TimeoutError' ? 'timeout' : 'network')
    }
    let content: Content[]
    try {
      const { steps = [] } = JSON.parse(body) as Interaction
      content = steps.filter((s) => s.type === 'model_output').flatMap((s) => s.content ?? [])
    } catch {
      throw new ApiError('bad_response')
    }
    return {
      output_text: content.filter((c) => c.type === 'text').map((c) => c.text ?? '').join(''),
      output_audio: content.find((c) => c.type === 'audio'),
    }
  }
  return { interactions: { create } }
}
