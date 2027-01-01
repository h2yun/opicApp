// 빌드한 앱(out/)에서 하루 학습 흐름을 확인한다. Gemini 응답은 가로채서 가짜로 준다.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import assert from 'node:assert/strict'

const { chromium } = createRequire(import.meta.url)('playwright')

// 안드로이드 앱 안의 서버(Capacitor)처럼, 확장자가 없는 주소에는 늘 index.html을 준다.
const out = new URL('../out/', import.meta.url).pathname
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.png': 'image/png' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = extname(path) ? normalize(path) : '/index.html'
  try {
    const body = readFileSync(join(out, file))
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const base = `http://127.0.0.1:${server.address().port}`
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
  const reply = (r, content) =>
    r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { steps: [{ type: 'thought' }, { type: 'model_output', content: [content] }] } })
  await page.route('https://generativelanguage.googleapis.com/**', (r) => {
    if (r.request().method() === 'OPTIONS')
      return r.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,x-goog-api-key' } })
    assert.equal(r.request().headers()['x-goog-api-key'], 'test-key')
    const body = r.request().postDataJSON()
    if (body.response_format.type === 'audio') {
      speech++
      return reply(r, { type: 'audio', data: wav(0.25).toString('base64'), mime_type: 'audio/wav' })
    }
    const audio = body.input.find((i) => i.type === 'audio')
    if (audio) sent = audio
    return reply(r, { type: 'text', text: JSON.stringify(audio ? feedback : analysis) })
  })

  const check = async (name) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(over <= 0, `${name}: 가로 스크롤 ${over}px`)
    if (shots) await page.screenshot({ path: `${shots}/${name}.png` })
  }

  const home = async () => {
    await page.goto(base)
    await page.getByRole('link', { name: '듣기부터 시작하기' }).waitFor()
  }
  const openTopic = async () => {
    await home()
    await page.getByRole('link', { name: /공원가기/ }).click()
    await page.waitForURL('**/topic/06')
  }

  await home()
  await page.getByRole('link', { name: 'API 키 넣기' }).click()
  await page.getByLabel('Gemini API 키').fill('test-key')
  await page.getByRole('button', { name: '키 저장' }).click()
  await page.getByText('키가 저장되어 있어요.').waitFor()
  await check('0-settings')
  await home()
  await check('1-home')
  await openTopic()
  await page.getByText('공원에서 만난 버스킹').waitFor()
  await check('2-topic')

  const question = page.locator('main li').filter({ has: page.locator('a[href="/question/06-4/listen"]') })
  await question.locator('a[href="/question/06-4/listen"]').click()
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

  await page.waitForURL('**/attempt?id=*')
  await page.getByText('I went to the park yesterday').waitFor()
  assert.equal(sent.mime_type, 'audio/webm')
  assert.ok(sent.data.length > 1000, '녹음이 전송되어야 한다')
  await page.getByRole('button', { name: '복습에 저장' }).click()
  await page.getByText('저장됨').waitFor()
  await check('6-feedback')

  // 앱을 껐다 켠 것처럼 첫 화면부터 다시 열어도 기록이 남아 있어야 한다.
  await openTopic()
  await question.getByText('1번 연습함').click()
  await question.locator('a[href^="/attempt?id="]').click()
  await page.getByText('저장됨').waitFor()
  await page.getByLabel('내 녹음').waitFor()

  await page.clock.setFixedTime(Date.now() + 86400_000)
  await home()
  await page.getByRole('link', { name: /오늘 복습할 표현/ }).getByText('1개').waitFor()
  await page.getByRole('link', { name: /오늘 복습할 표현/ }).click()
  await page.getByRole('button', { name: '확인' }).click()
  await check('7-review')
  await page.getByRole('button', { name: '맞음' }).click()
  await page.getByText('오늘 복습을 마쳤어요').waitFor()

  await openTopic()
  await question.locator('a[href="/question/06-4/edit"]').click()
  await page.getByRole('button', { name: '저장', exact: true }).waitFor()
  await check('8-edit')
  await page.locator('a[href="/core/2"]').first().click()
  await page.waitForURL('**/core/2')
  await page.getByText(/질문 3개의 답변이/).waitFor()
  await check('9-core')
  await home()
  await page.getByRole('link', { name: /공원가기/ }).getByText('1/4').waitFor()

  assert.deepEqual(problems, [])
  console.log('PASS')
} finally {
  await browser.close()
  server.close()
}
