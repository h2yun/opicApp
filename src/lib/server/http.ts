import { z } from 'zod'
import { authMode, isAuthorized } from './auth'
import { GeminiError } from './gemini'

const ERRORS = {
  bad_request: [400, '요청 내용이 올바르지 않습니다.'],
  unauthorized: [401, '접속 암호를 입력해 주세요.'],
  wrong_passcode: [401, '암호가 맞지 않습니다.'],
  too_large: [413, '녹음이 너무 큽니다. 짧게 다시 녹음해 주세요.'],
  unsupported_audio: [415, '이 기기의 녹음 형식은 분석할 수 없습니다.'],
  rate_limited: [429, 'Gemini 사용 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요.'],
  bad_response: [502, 'AI 응답을 읽지 못했습니다. 다시 시도해 주세요.'],
  upstream: [502, 'Gemini에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'],
  no_key: [503, '서버에 GEMINI_API_KEY가 없습니다.'],
  not_configured: [503, '서버에 APP_PASSCODE가 없습니다.'],
} as const

export class HttpError extends Error {
  constructor(public code: keyof typeof ERRORS) {
    super(code)
  }
}

export function errorResponse(code: keyof typeof ERRORS): Response {
  const [status, message] = ERRORS[code]
  return Response.json({ error: { code, message } }, { status })
}

export async function readJson<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => undefined))
  if (!parsed.success) throw new HttpError('bad_request')
  return parsed.data
}

/** 암호를 확인하고, 오류를 한국어 안내가 있는 응답으로 바꾼다. */
export function protectedRoute(handler: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (authMode() === 'not_configured') return errorResponse('not_configured')
    if (!isAuthorized(req)) return errorResponse('unauthorized')
    try {
      return await handler(req)
    } catch (e) {
      if (e instanceof HttpError) return errorResponse(e.code)
      if (e instanceof GeminiError) {
        console.error('Gemini 오류', e.code, e.cause instanceof Error ? e.cause.message : '')
        return errorResponse(e.code)
      }
      throw e
    }
  }
}
