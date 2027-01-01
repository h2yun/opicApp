'use client'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { setUnauthorizedHandler } from '@/lib/api'

/** 서버가 암호를 요구하면 로그인 화면으로 보내고, 끝나면 원래 화면으로 돌아오게 한다. */
export function AuthRedirect() {
  const router = useRouter()
  useEffect(() => {
    setUnauthorizedHandler(() => router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`))
    return () => setUnauthorizedHandler(() => {})
  }, [router])
  return null
}
