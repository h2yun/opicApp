'use client'
import { useCallback, useEffect, useState } from 'react'
import { getAnalysis } from '@/lib/db'
import { errorMessage } from '@/lib/error-message'
import type { LineAnalysis as Analysis } from '@/lib/schema'

const FIELDS: [keyof Analysis, string][] = [
  ['ko', '해석'],
  ['tense', '시제'],
  ['grammar', '문법 포인트'],
  ['whyGood', '좋은 이유'],
  ['howToReuse', '실전 응용'],
]

export function LineAnalysis({ sentence, question }: { sentence: string; question: string }) {
  const [result, setResult] = useState<Analysis>()
  const [error, setError] = useState<string>()

  const load = useCallback(() => {
    let active = true
    setError(undefined)
    getAnalysis(sentence, question).then(
      (r) => active && setResult(r),
      (e) => active && setError(errorMessage(e)),
    )
    return () => {
      active = false
    }
  }, [sentence, question])
  useEffect(() => load(), [load])

  if (error)
    return (
      <div className="error" role="alert">
        <p>{error}</p>
        <button onClick={() => load()}>다시 시도</button>
      </div>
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
