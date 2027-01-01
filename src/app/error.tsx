'use client'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="notice">
      <h1>화면을 열지 못했어요</h1>
      <p>기기 저장 공간이 부족하면 생길 수 있어요. 공간을 비우고 다시 시도해 주세요. 저장된 기록은 지우지 않았어요.</p>
      <button className="primary" onClick={reset}>
        다시 시도
      </button>
    </main>
  )
}
