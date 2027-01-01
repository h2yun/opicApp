import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { AuthRedirect } from '@/components/AuthRedirect'
import './globals.css'

export const metadata: Metadata = { title: '오픽 돌려쓰기', description: '이야기 몇 개로 오픽 질문에 답하는 연습' }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <AuthRedirect />
        {children}
      </body>
    </html>
  )
}
