'use client'
import { useState, type ChangeEvent } from 'react'
import { exportBackup, importBackup } from '@/lib/backup'
import { localDate } from '@/lib/review'
import { Shell } from './Shell'

export function SettingsScreen() {
  const [message, setMessage] = useState<{ error: boolean; text: string }>()

  const download = async () => {
    const url = URL.createObjectURL(new Blob([await exportBackup()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `opic-${localDate(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      await importBackup(await file.text())
      setMessage({ error: false, text: '백업을 가져왔어요.' })
    } catch {
      setMessage({ error: true, text: '이 앱의 백업 파일이 아니거나 파일이 손상됐어요. 기존 기록은 그대로예요.' })
    }
    input.value = ''
  }

  return (
    <Shell title="설정" back="/">
      <section>
        <h2>기록 백업</h2>
        <p>기록은 이 기기에만 저장됩니다. 브라우저 데이터를 지우거나 기기를 바꾸기 전에 내보내 두세요. 녹음 파일은 백업에 들어가지 않아요.</p>
        <div className="actions">
          <button className="primary" onClick={() => void download()}>
            백업 내보내기
          </button>
          <label className="button file">
            백업 가져오기
            <input type="file" accept="application/json,.json" onChange={(e) => void upload(e)} />
          </label>
        </div>
        {message && (
          <p className={message.error ? 'error' : 'saved'} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}
      </section>
    </Shell>
  )
}
