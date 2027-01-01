'use client'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { getApiKey, setApiKey } from '@/lib/api-key'
import { exportBackup, importBackup } from '@/lib/backup'
import { shareFile } from '@/lib/native'
import { localDate } from '@/lib/review'
import { Shell } from './Shell'

function ApiKeySection() {
  const [hasKey, setHasKey] = useState(false)
  const [value, setValue] = useState('')
  const [invalid, setInvalid] = useState(false)
  useEffect(() => setHasKey(getApiKey() !== null), [])

  const save = (key: string) => {
    try {
      setApiKey(key)
      setInvalid(false)
      setValue('')
      setHasKey(getApiKey() !== null)
    } catch {
      setInvalid(true)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (value.trim()) save(value)
  }

  return (
    <section className="key-form">
      <h2>Gemini API 키</h2>
      <p>Google AI Studio(aistudio.google.com)에서 만든 키를 넣어 주세요. 키는 이 앱에만 저장되고 백업에는 들어가지 않아요.</p>
      {hasKey && <p className="saved">키가 저장되어 있어요.</p>}
      <form onSubmit={submit}>
        <label htmlFor="api-key">Gemini API 키</label>
        <input id="api-key" type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
        {invalid && (
          <p className="error" role="alert">
            API 키에는 영문, 숫자, 기호만 들어가요. 빈칸 없이 다시 붙여 넣어 주세요.
          </p>
        )}
        <div className="actions">
          <button className="primary" disabled={!value.trim()}>
            키 저장
          </button>
          {hasKey && (
            <button type="button" onClick={() => save('')}>
              키 지우기
            </button>
          )}
        </div>
      </form>
    </section>
  )
}

export function SettingsScreen() {
  const [message, setMessage] = useState<{ error: boolean; text: string }>()

  const download = async () => {
    setMessage(undefined)
    try {
      await shareFile(`opic-${localDate(new Date())}.json`, await exportBackup())
    } catch {
      setMessage({ error: true, text: '백업을 내보내지 못했어요. 기기 저장 공간을 확인해 주세요.' })
    }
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
      <ApiKeySection />
      <section>
        <h2>기록 백업</h2>
        <p>기록은 이 기기에만 저장됩니다. 앱을 지우거나 기기를 바꾸기 전에 내보내 두세요. 녹음 파일은 백업에 들어가지 않아요.</p>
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
