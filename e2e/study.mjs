// 실행 중인 앱(기본 http://localhost:3000)에서 하루 학습 흐름을 확인한다. Gemini 응답은 가로채서 가짜로 준다.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const { chromium } = createRequire(import.meta.url)('playwright')
const base = process.env.BASE_URL ?? 'http://localhost:3000'
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })

function wav(seconds) {
  const data = Buffer.alloc(8000 * 2 * seconds)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22)
  h.writeUInt32LE(8000, 24); h.writeUInt32LE(16000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34)
  h.write('data', 36); h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}
const analysis = { ko: '공원에서 익숙한 노래를 들었어요.', tense: '과거', grammar: 'when + 과거', whyGood: '장면이 그려져요.', howToReuse: '장소만 바꿔요.' }
const feedback = {
  heardSpeech: true,
  transcript: 'I go to the park yesterday and I hear a song.',
  points: [{ original: 'I go to the park yesterday', improved: 'I went to the park yesterday', reason: '어제 일이라 과거형을 써요.' }],
  criteria: { tense: '과거형이 빠졌어요.', flow: '조금 짧아요.', expression: '자연스러워요.', relevance: '질문에 맞아요.', memorized: '자연스럽게 들려요.' },
  pronunciationNote: 'park의 r이 약하게 들려요.',
}

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, hasTouch: true, isMobile: true,
    permissions: ['microphone'], colorScheme: process.env.DARK ? 'dark' : 'light',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const problems = []
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(String(e)))

  let speech = 0
  let sent
  await page.route('**/api/speech', (r) => { speech++; return r.fulfill({ contentType: 'audio/wav', body: wav(0.25) }) })
  await page.route('**/api/analyze', (r) => r.fulfill({ json: analysis }))
  await page.route('**/api/feedback', (r) => { sent = r.request().postDataBuffer(); return r.fulfill({ json: feedback }) })

  const check = async (name) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(over <= 0, `${name}: 가로 스크롤 ${over}px`)
    if (shots) await page.screenshot({ path: `${shots}/${name}.png` })
  }

  await page.goto(base)
  await page.getByRole('link', { name: '듣기부터 시작하기' }).waitFor()
  await check('1-home')
  await page.getByRole('link', { name: /공원가기/ }).click()
  await page.waitForURL('**/topic/06')
  await page.getByText('공원에서 만난 버스킹').waitFor()
  await check('2-topic')

  await page.goto(`${base}/question/06-4/listen`)
  await page.getByRole('button', { name: '전체 듣기' }).click()
  await page.locator('.playing').waitFor()
  await page.getByRole('button', { name: '전체 듣기' }).waitFor({ timeout: 20000 })
  const made = speech
  assert.ok(made > 5, '문장마다 음성을 만들어야 한다')
  await page.getByRole('button', { name: /when I suddenly heard a familiar song/ }).click()
  await page.getByText(analysis.ko).waitFor()
  await check('3-listen')

  await page.getByRole('link', { name: '따라하기로' }).click()
  await page.getByRole('switch').click()
  await page.getByRole('button', { name: /가린 문장/ }).first().waitFor()
  await page.getByRole('button', { name: '1번째 문장 듣기', exact: true }).click()
  await check('4-shadow')
  assert.equal(speech, made, '저장한 음성을 다시 써야 한다')

  await page.getByRole('link', { name: '이제 뼈대만 보고 말하기' }).click()
  await page.getByRole('button', { name: '녹음 시작' }).click()
  await page.getByRole('button', { name: /녹음 끝내기/ }).waitFor()
  await page.waitForTimeout(1200)
  await check('5-speak')
  await page.getByRole('button', { name: /녹음 끝내기/ }).click()

  await page.waitForURL('**/attempt/*')
  await page.getByText('I went to the park yesterday').waitFor()
  assert.ok(sent.length > 1000, '녹음이 전송되어야 한다')
  await page.getByRole('button', { name: '복습에 저장' }).click()
  await page.getByText('저장됨').waitFor()
  await check('6-feedback')

  await page.reload()
  await page.getByText('저장됨').waitFor()
  await page.getByLabel('내 녹음').waitFor()

  await page.clock.setFixedTime(Date.now() + 86400_000)
  await page.goto(`${base}/review`)
  await page.getByRole('button', { name: '확인' }).click()
  await check('7-review')
  await page.getByRole('button', { name: '맞음' }).click()
  await page.getByText('오늘 복습을 마쳤어요').waitFor()

  await page.goto(`${base}/core/2`)
  await page.getByRole('button', { name: '저장' }).waitFor()
  await check('8-core')
  for (const path of ['/question/06-4/edit', '/settings', '/login']) {
    await page.goto(base + path)
    await page.locator('main').waitFor()
    await check(path.replaceAll('/', '_'))
  }
  await page.goto(base)
  await page.getByRole('link', { name: /공원가기/ }).getByText('1/4').waitFor()

  assert.deepEqual(problems, [])
  console.log('PASS')
} finally {
  await browser.close()
}
