'use client'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { AttemptScreen } from '@/components/AttemptScreen'

function Attempt() {
  const id = useSearchParams().get('id') ?? ''
  return <AttemptScreen key={id} id={id} />
}

export default function Page() {
  return (
    <Suspense>
      <Attempt />
    </Suspense>
  )
}
