'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { answerLines, questionLine } from '@/lib/lines'
import type { Content, Question } from '@/lib/schema'
import { usePlayer } from '@/lib/use-player'
import { LineAnalysis } from './LineAnalysis'
import { ErrorNote } from './ErrorNote'
import { Shell, StepNav } from './Shell'

export function ListenScreen({ content, question }: { content: Content; question: Question }) {
  const lines = useMemo(() => [questionLine(question), ...answerLines(content, question)], [content, question])
  const { index, loading, error, playAll, playOne, stop } = usePlayer(lines)
  const [open, setOpen] = useState<number | null>(null)
  const active = useRef<HTMLLIElement>(null)

  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [index])

  return (
    <Shell title="듣기" back={`/topic/${question.topicId}`}>
      <StepNav questionId={question.id} current="listen" />
      <p className="hint">문장을 탭하면 해석과 문법이 나와요. 형광펜 문장은 여러 질문에 돌려쓰는 문장이에요.</p>
      <ol className="lines">
        {lines.map((line, i) => (
          <li key={i} ref={i === index ? active : undefined} className={i === index ? 'playing' : undefined}>
            <button
              className={`en line${i === 0 ? ' ask' : ''}${'storyId' in line && line.storyId ? ' core' : ''}`}
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
            >
              {line.en}
            </button>
            {open === i && (
              <div className="detail">
                <button onClick={() => playOne(i)}>이 문장 듣기</button>
                <LineAnalysis sentence={line.en} question={question.question} />
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="dock">
        {!!error && <ErrorNote error={error} fallback="음성을 재생하지 못했습니다. 다시 시도해 주세요." />}
        {index === null ? (
          <button className="primary" onClick={playAll}>
            전체 듣기
          </button>
        ) : (
          <button className="primary" onClick={stop}>
            {loading ? '음성 만드는 중… 멈추기' : '멈추기'}
          </button>
        )}
        <Link className="button" href={`/question/${question.id}/shadow`}>
          따라하기로
        </Link>
      </div>
    </Shell>
  )
}
