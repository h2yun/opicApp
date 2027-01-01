'use client'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { answerLines } from '@/lib/lines'
import type { Content, Question } from '@/lib/schema'
import { usePlayer } from '@/lib/use-player'
import { Blank } from './Blank'
import { ErrorNote } from './ErrorNote'
import { Shell, StepNav } from './Shell'

export function ShadowScreen({ content, question }: { content: Content; question: Question }) {
  const lines = useMemo(() => answerLines(content, question), [content, question])
  const { index, loading, error, playOne, stop } = usePlayer(lines)
  const [hidden, setHidden] = useState(false)
  const hasCore = lines.some((l) => l.storyId)
  const title = (id: string) => content.stories.find((s) => s.id === id)?.title ?? '이야기'

  return (
    <Shell title="따라하기" back={`/topic/${question.topicId}`}>
      <StepNav questionId={question.id} current="shadow" />
      <p className="hint">한 문장씩 듣고 소리 내어 따라 말해 보세요.</p>
      {hasCore && (
        <button className="switch" role="switch" aria-checked={hidden} onClick={() => setHidden(!hidden)}>
          이야기 문장 가리기
        </button>
      )}
      <ol className="lines shadow">
        {lines.map((line, i) => (
          <li key={i} className={i === index ? 'playing' : undefined}>
            <button
              className="play"
              aria-label={i === index ? '멈추기' : `${i + 1}번째 문장 듣기`}
              onClick={() => (i === index ? stop() : playOne(i))}
            >
              {i === index ? (loading ? '…' : '■') : '▶'}
            </button>
            {hidden && line.storyId ? (
              <Blank text={line.en} hint={title(line.storyId)} />
            ) : (
              <p className={`en${line.storyId ? ' core' : ''}`}>{line.en}</p>
            )}
          </li>
        ))}
      </ol>
      <div className="dock">
        {!!error && <ErrorNote error={error} fallback="음성을 재생하지 못했습니다. 다시 시도해 주세요." />}
        <Link className="button primary" href={`/question/${question.id}/speak`}>
          이제 뼈대만 보고 말하기
        </Link>
      </div>
    </Shell>
  )
}
