'use client'
import { useCallback, useEffect, useState } from 'react'
import { getAnalysis } from '@/lib/db'
import type { LineAnalysis as Analysis } from '@/lib/schema'
import { ErrorNote } from './ErrorNote'

const FIELDS: [keyof Analysis, string][] = [
  ['ko', '해석'],
  ['tense', '시제'],
  ['grammar', '문법 포인트'],
  ['whyGood', '좋은 이유'],
  ['howToReuse', '실전 응용'],
]

export function LineAnalysis({ sentence, question }: { sentence: string; question: string }) {
  const [result, setResult] = useState<Analysis>()
  const [error, setError] = useState<unknown>()

  const load = useCallback(() => {
    let active = true
    setError(undefined)
    getAnalysis(sentence, question).then(
      (r) => active && setResult(r),
      (e) => active && setError(e),
    )
    return () => {
      active = false
    }
  }, [sentence, question])
  useEffect(() => load(), [load])

  if (error)
    return (
      <ErrorNote error={error}>
        <button onClick={() => load()}>다시 시도</button>
      </ErrorNote>
    )
  if (!result) return <p className="muted">문장을 분석하고 있어요…</p>
  return (
    <dl className="analysis">
      {FIELDS.map(([key, label]) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>{result[key]}</dd>
        </div>
      ))}
    </dl>
  )
}
