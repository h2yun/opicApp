import { z } from 'zod'
import { authMode, checkPasscode, createSession, SESSION_COOKIE, SESSION_SECONDS } from '@/lib/server/auth'
import { errorResponse } from '@/lib/server/http'

const body = z.object({ passcode: z.string().max(200) })

export async function POST(req: Request): Promise<Response> {
  const mode = authMode()
  if (mode === 'not_configured') return errorResponse('not_configured')
  if (mode === 'open') return new Response(null, { status: 204 })

  const parsed = body.safeParse(await req.json().catch(() => undefined))
  if (!parsed.success) return errorResponse('bad_request')
  if (!checkPasscode(parsed.data.passcode)) {
    await new Promise((r) => setTimeout(r, 500)) // 연속 추측을 늦춘다.
    return errorResponse('wrong_passcode')
  }
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return new Response(null, {
    status: 204,
    headers: {
      'set-cookie': `${SESSION_COOKIE}=${createSession(process.env.APP_PASSCODE!)}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; SameSite=Strict${secure}`,
    },
  })
}
