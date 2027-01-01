'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { db, requestFeedback } from '@/lib/db'
import { errorMessage } from '@/lib/error-message'
import { FeedbackView } from './FeedbackView'
import { Shell, StepNav } from './Shell'

function Recording({ audio }: { audio: Blob }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const next = URL.createObjectURL(audio)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [audio])
  return <audio controls src={url} aria-label="내 녹음" />
}

export function AttemptScreen({ id }: { id: string }) {
  const attempt = useLiveQuery(async () => (await db.attempts.get(id)) ?? null, [id])
  const [error, setError] = useState<string>()

  const run = useCallback(async () => {
    setError(undefined)
    try {
      await requestFeedback(id)
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [id])

  const resume = attempt?.status === 'pending' && !!attempt.audio && !error
  useEffect(() => {
    if (resume) void run()
  }, [resume, run])

  if (attempt === undefined) return <Shell title="피드백">{null}</Shell>
  if (attempt === null)
    return (
      <Shell title="피드백" back="/">
        <p>이 기기에 없는 기록이에요.</p>
      </Shell>
    )

  const speak = `/question/${attempt.questionId}/speak`
  const { feedback, audio } = attempt
  const done = attempt.status === 'done' && feedback

  return (
    <Shell title="피드백" back={`/topic/${attempt.questionId.split('-')[0]}`}>
      <StepNav questionId={attempt.questionId} current="feedback" />
      {done && !feedback.heardSpeech ? (
        <section className="notice">
          <h2>말소리를 듣지 못했어요</h2>
          <p>마이크 가까이에서 다시 말해 보세요.</p>
          <Link className="button primary" href={speak}>
            다시 녹음
          </Link>
        </section>
      ) : (
        <>
          {audio && <Recording audio={audio} />}
          {done ? (
            <FeedbackView attemptId={id} feedback={feedback} />
          ) : !audio ? (
            <p>백업에서 가져온 기록이라 녹음이 없어요. 다시 말하면 피드백을 받을 수 있어요.</p>
          ) : error || attempt.status === 'failed' ? (
            <section className="notice">
              <p>녹음은 이 기기에 저장되어 있어요.</p>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="primary" onClick={() => void run()}>
                다시 분석
              </button>
            </section>
          ) : (
            <p role="status">답변을 분석하고 있어요. 이 화면을 나가도 녹음은 남아요.</p>
          )}
          <div className="dock">
            <Link className="button primary" href={speak}>
              다시 말하기
            </Link>
            <Link className="button" href="/">
              홈으로
            </Link>
          </div>
        </>
      )}
    </Shell>
  )
}
