'use client'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { saveAttempt } from '@/lib/db'
import { questionLine } from '@/lib/lines'
import type { Content, Question } from '@/lib/schema'
import { usePlayer } from '@/lib/use-player'
import { MAX_SECONDS, useRecorder } from '@/lib/use-recorder'
import { Shell, StepNav } from './Shell'
import { SkeletonCard } from './SkeletonCard'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function SpeakScreen({ question }: { content: Content; question: Question }) {
  const router = useRouter()
  const lines = useMemo(() => [questionLine(question)], [question])
  const player = usePlayer(lines)
  const { state, seconds, blob, start, stop } = useRecorder()
  const [saveFailed, setSaveFailed] = useState(false)
  const empty = blob?.size === 0

  const save = useCallback(async () => {
    if (!blob?.size) return
    setSaveFailed(false)
    try {
      router.push(`/attempt/${await saveAttempt({ questionId: question.id, audio: blob })}`)
    } catch {
      setSaveFailed(true)
    }
  }, [blob, question.id, router])
  // 분석보다 저장이 먼저다. 분석에 실패해도 녹음은 남는다.
  useEffect(() => void save(), [save])

  return (
    <Shell title="말하기" back={`/topic/${question.topicId}`}>
      <StepNav questionId={question.id} current="speak" />
      <section className="ask-card">
        <p className="en">{question.question}</p>
        <button disabled={state === 'recording'} onClick={() => (player.index === null ? player.playOne(0) : player.stop())}>
          {player.index === null ? '질문 듣기' : player.loading ? '음성 만드는 중…' : '멈추기'}
        </button>
        {player.error && (
          <p className="error" role="alert">
            {player.error}
          </p>
        )}
      </section>
      <SkeletonCard items={question.skeleton} />
      <div className="dock">
        {state === 'denied' && (
          <p className="error" role="alert">
            마이크를 쓸 수 없어요. 브라우저의 사이트 설정에서 마이크를 허용한 뒤 다시 눌러 주세요.
          </p>
        )}
        {state === 'unsupported' && (
          <p className="error" role="alert">
            마이크를 찾지 못했거나 이 브라우저가 녹음을 지원하지 않아요. Safari나 Chrome 최신 버전으로 열어 주세요.
          </p>
        )}
        {empty && (
          <p className="error" role="alert">
            녹음이 비어 있어요. 다시 녹음해 주세요.
          </p>
        )}
        {saveFailed ? (
          <>
            <p className="error" role="alert">
              녹음을 저장하지 못했어요. 기기 저장 공간을 확인해 주세요.
            </p>
            <button className="primary" onClick={() => void save()}>
              다시 저장
            </button>
          </>
        ) : state === 'recording' ? (
          <button className="primary recording" onClick={stop}>
            녹음 끝내기 <span className="clock">{clock(seconds)}</span>
          </button>
        ) : (
          <button
            className="primary"
            disabled={state === 'stopped' && !empty}
            onClick={() => {
              player.stop()
              void start()
            }}
          >
            {state === 'stopped' && !empty ? '저장하는 중…' : '녹음 시작'}
          </button>
        )}
        <p className="muted small">녹음은 분석을 위해 Gemini로 전송됩니다. 최대 {MAX_SECONDS / 60}분까지 녹음해요.</p>
      </div>
    </Shell>
  )
}
