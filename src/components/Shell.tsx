import Link from 'next/link'
import type { ReactNode } from 'react'

const STEPS = [
  ['listen', '듣기'],
  ['shadow', '따라하기'],
  ['speak', '말하기'],
  ['feedback', '피드백'],
] as const
export type Step = (typeof STEPS)[number][0]

export function Shell({ title, back, action, children }: { title: string; back?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="top">
        {back && (
          <Link className="back" href={back} aria-label="뒤로">
            ‹
          </Link>
        )}
        <h1>{title}</h1>
        {action}
      </header>
      <main>{children}</main>
    </>
  )
}

export function StepNav({ questionId, current }: { questionId: string; current: Step }) {
  return (
    <nav className="steps" aria-label="학습 단계">
      {STEPS.map(([step, label]) =>
        step === 'feedback' || step === current ? (
          <span key={step} aria-current={step === current ? 'step' : undefined}>
            {label}
          </span>
        ) : (
          <Link key={step} href={`/question/${questionId}/${step}`}>
            {label}
          </Link>
        ),
      )}
    </nav>
  )
}
