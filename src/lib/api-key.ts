// 키는 앱 전용 저장소에만 둔다. 백업은 IndexedDB만 내보내므로 키가 들어가지 않는다.
const NAME = 'gemini-api-key'

export const getApiKey = (): string | null => localStorage.getItem(NAME) || null

/** 빈 값을 넣으면 키를 지운다. */
export function setApiKey(key: string): void {
  const value = key.trim()
  if (!value) return localStorage.removeItem(NAME)
  if (!/^[\x21-\x7e]+$/.test(value)) throw new Error('API 키 형식이 아닙니다.')
  localStorage.setItem(NAME, value)
}
