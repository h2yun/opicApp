'use client'
import { useParams } from 'next/navigation'
import { AttemptScreen } from '@/components/AttemptScreen'

export default function Page() {
  const { id } = useParams<{ id: string }>()
  return <AttemptScreen key={id} id={id} />
}
