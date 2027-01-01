'use client'
import { useState } from 'react'

/** 탭하기 전에는 문장을 화면에도 접근성 트리에도 넣지 않는다. */
export function Blank({ text, hint }: { text: string; hint: string }) {
  const [shown, setShown] = useState(false)
  if (shown) return <p className="en core">{text}</p>
  return (
    <button className="blank" onClick={() => setShown(true)} aria-label={`가린 문장, ${hint}`}>
      {hint}
      <span>떠올린 뒤 탭해서 확인</span>
    </button>
  )
}
