import Link from 'next/link'
import type { ReactNode } from 'react'
import { errorMessage, isKeyError } from '@/lib/api-error'

export function ErrorNote({ error, fallback, children }: { error: unknown; fallback?: string; children?: ReactNode }) {
  return (
    <div className="error" role="alert">
      <p>{errorMessage(error, fallback)}</p>
      {isKeyError(error) && <Link href="/settings">설정 열기</Link>}
      {children}
    </div>
  )
}
