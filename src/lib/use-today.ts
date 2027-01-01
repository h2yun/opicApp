'use client'
import { useEffect, useState } from 'react'
import { localDate } from './review'

/** 기기 날짜. 앱을 켜 둔 채 날짜가 바뀌어도 다시 열거나 1분이 지나면 갱신된다. */
export function useToday(): string {
  const [today, setToday] = useState(() => localDate(new Date()))
  useEffect(() => {
    const update = () => setToday(localDate(new Date()))
    const timer = setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pageshow', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pageshow', update)
    }
  }, [])
  return today
}
