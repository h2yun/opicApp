// 팟캐스트 대본을 Gemini 음성 두 명으로 읽어 MP3로 만든다. 사용법: npm run podcast -- 06-4
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const MODEL = 'gemini-3.8-flash-tts'
const VOICES = { 'Speaker 1': 'Kore', 'Speaker 2': 'Puck' }
// 너무 길면 뒤로 갈수록 목소리가 흔들릴 수 있어 나눠서 만들고 이어 붙인다.
const LINES_PER_REQUEST = 14

const fail = (message) => {
  console.error(message)
  process.exit(1)
}
const key = process.env.GEMINI_API_KEY?.trim()
const id = process.argv[2]
if (!/^\d{2}-\d+$/.test(id ?? '')) fail('질문 번호를 적어 주세요. 예: npm run podcast -- 06-4')
if (!key) fail('.env 파일에 GEMINI_API_KEY=키 를 적어 주세요.')

let lines
try {
  lines = readFileSync(new URL(`../content/podcast/${id}.txt`, import.meta.url), 'utf8').split(/\r?\n/).filter((l) => l.trim())
} catch {
  fail(`대본이 없습니다: content/podcast/${id}.txt`)
}
const wrong = lines.findIndex((l) => !/^Speaker [12]: \([^)]+\) .+/.test(l))
if (wrong >= 0) fail(`${wrong + 1}번째 줄 형식이 틀렸습니다: ${lines[wrong]}`)

const parts = []
for (let i = 0; i < lines.length; i += LINES_PER_REQUEST) {
  console.log(`${Math.min(i + LINES_PER_REQUEST, lines.length)}/${lines.length}줄 만드는 중…`)
  const res = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      model: MODEL,
      store: false,
      input: [{ type: 'text', text: lines.slice(i, i + LINES_PER_REQUEST).join('\n') }],
      response_format: { type: 'audio', mime_type: 'audio/mp3' },
      generation_config: { speech_config: Object.entries(VOICES).map(([speaker, voice]) => ({ speaker, voice })) },
    }),
    signal: AbortSignal.timeout(300_000),
  }).catch((e) => fail(`Gemini에 연결하지 못했습니다: ${e.message}`))
  const body = await res.json().catch(() => null)
  if (!res.ok) fail(`Gemini 오류 ${res.status}: ${(body?.[0] ?? body)?.error?.message ?? '알 수 없음'}`)
  const audio = body?.steps?.flatMap((s) => (s.type === 'model_output' ? (s.content ?? []) : [])).find((c) => c.type === 'audio')
  if (!audio?.data) fail('Gemini가 음성을 보내지 않았습니다.')
  parts.push(Buffer.from(audio.data, 'base64'))
}
const folder = new URL('../podcast/', import.meta.url)
mkdirSync(folder, { recursive: true })
writeFileSync(new URL(`${id}.mp3`, folder), Buffer.concat(parts))
console.log(`완료: podcast/${id}.mp3`)
