import { createHmac, timingSafeEqual } from 'node:crypto'

export const SESSION_COOKIE = 'opic_session'
export const SESSION_SECONDS = 90 * 24 * 60 * 60

const sign = (value: string, passcode: string) => createHmac('sha256', passcode).update(value).digest('base64url')

function safeEqual(a: string, b: string): boolean {
  // 길이가 달라도 비교 시간이 같도록 해시끼리 비교한다.
  const hash = (s: string) => createHmac('sha256', 'compare').update(s).digest()
  return timingSafeEqual(hash(a), hash(b))
}

/** 개발 환경에서만 암호 없이 쓸 수 있다. */
export function authMode(): 'passcode' | 'open' | 'not_configured' {
  if (process.env.APP_PASSCODE) return 'passcode'
  return process.env.NODE_ENV === 'production' ? 'not_configured' : 'open'
}

export const checkPasscode = (input: string) => safeEqual(input, process.env.APP_PASSCODE ?? '')

export function createSession(passcode: string): string {
  const expires = String(Date.now() + SESSION_SECONDS * 1000)
  return `${expires}.${sign(expires, passcode)}`
}

export function isAuthorized(req: Request): boolean {
  const mode = authMode()
  if (mode !== 'passcode') return mode === 'open'
  const cookie = req.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`))
  const [expires, mac] = cookie?.slice(SESSION_COOKIE.length + 1).split('.') ?? []
  if (!expires || !mac || !(Number(expires) > Date.now())) return false
  return safeEqual(mac, sign(expires, process.env.APP_PASSCODE!))
}
