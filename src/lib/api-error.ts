const MESSAGES = {
  no_key: '설정에서 Gemini API 키를 먼저 넣어 주세요.',
  bad_key: 'API 키가 맞지 않거나 쓸 수 없는 키예요. 설정에서 확인해 주세요.',
  rate_limited: 'Gemini 사용 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요.',
  bad_response: 'AI 응답을 읽지 못했습니다. 다시 시도해 주세요.',
  upstream: 'Gemini에서 오류가 났습니다. 잠시 뒤 다시 시도해 주세요.',
  network: '인터넷 연결을 확인하고 다시 시도해 주세요.',
  timeout: '답이 너무 늦어 멈췄습니다. 다시 시도해 주세요.',
  unsupported_audio: '이 기기의 녹음 형식은 분석할 수 없습니다.',
} as const
export type ApiErrorCode = keyof typeof MESSAGES

export class ApiError extends Error {
  constructor(public code: ApiErrorCode) {
    super(MESSAGES[code])
    this.name = 'ApiError'
  }
}

export const errorMessage = (e: unknown, fallback = '문제가 생겼습니다. 다시 시도해 주세요.') =>
  e instanceof ApiError ? e.message : fallback

export const isKeyError = (e: unknown) => e instanceof ApiError && (e.code === 'no_key' || e.code === 'bad_key')
