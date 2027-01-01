'use client'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { api } from '@/lib/api'
import { errorMessage } from '@/lib/error-message'
import { Shell } from './Shell'

/** 이 앱 안의 경로만 허용한다. */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : '/')

export function LoginForm() {
  const router = useRouter()
  const [passcode, setPasscode] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await api.login(passcode)
      router.replace(safeNext(new URLSearchParams(window.location.search).get('next')))
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <Shell title="오픽 돌려쓰기" back="/">
      <form className="editor" onSubmit={submit}>
        <p>음성과 피드백을 쓰려면 접속 암호가 필요해요.</p>
        <label>
          접속 암호
          <input type="password" autoComplete="current-password" required value={passcode} onChange={(e) => setPasscode(e.target.value)} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          들어가기
        </button>
      </form>
    </Shell>
  )
}
