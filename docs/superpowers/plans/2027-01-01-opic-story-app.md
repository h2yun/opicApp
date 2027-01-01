# 오픽 만능 스토리 앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 질문별 대본 62개와 핵심 이야기 7개로 듣기, 따라하기, 말하기, 피드백, 복습을 하는 1인용 휴대폰 웹앱을 만든다.

**Architecture:** Next.js 서버는 상태가 없고 Gemini 호출과 접속 암호 확인만 한다. 학습 기록, 녹음, 생성 음성은 브라우저 IndexedDB에 둔다. 음성은 문장마다 따로 만들어 저장하므로 팟캐스트 연속 재생, 문장 탭, 따라하기가 같은 파일을 쓴다.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Zod 4, Dexie 4, `@google/genai` 3.12+, Vitest, Testing Library, fake-indexeddb, Playwright(사전 설치본)

**Spec:** `docs/superpowers/specs/2027-01-01-opic-story-app-design.md`

## Global Constraints

- 화면 문구는 한국어, 연습 문장은 영어. 너비 390px 휴대폰 우선.
- `GEMINI_API_KEY`와 `APP_PASSCODE`는 서버 환경 변수에만 둔다. `NEXT_PUBLIC_` 접두어 금지.
- 모델은 `GEMINI_TEXT_MODEL`(기본 `gemini-3.8-flash`), `GEMINI_TTS_MODEL`(기본 `gemini-3.8-flash-tts`)로 바꾼다.
- Gemini는 `ai.interactions.create`로 호출하고 항상 `store: false`를 넣는다.
- 공식 등급을 예측하거나 표시하지 않는다. 발음에는 "참고용"을 붙인다.
- 말하기 화면에는 전체 답변을 보여주지 않는다. 질문과 뼈대만 보여준다.
- 기본 대본의 원본은 `content/scripts.md`다. 주제, 질문, 대본 문구를 코드에 따로 적지 않는다.
- 별표는 "준비 우선순위"로 표시하고 출제 확률이라고 쓰지 않는다.
- 자동 테스트는 실제 Gemini를 호출하지 않는다.

## Review Focus

1. 피드백 요청 실패 또는 새로고침: 녹음이 남아 있고 다시 요청할 수 있어야 한다. (Task 5, 6)
2. iPhone은 `audio/mp4`, Android는 `audio/webm;codecs=opus`로 녹음한다: 둘 다 전송돼야 한다. (Task 3)
3. 마이크 거부 또는 말소리 없는 녹음: 이유를 알려야 하며 가짜 피드백을 만들면 안 된다. (Task 3, 6)
4. 자정 전후 복습: UTC가 아니라 기기 날짜로 계산해야 한다. (Task 2)
5. 잘못된 백업 파일 가져오기와 앱 업데이트: 기존 기록과 사용자가 고친 대본이 바뀌면 안 된다. (Task 5)

## File Structure

| 파일 | 책임 |
|---|---|
| `src/lib/schema.ts` | Zod 스키마와 타입 |
| `scripts/build-content.ts` | `content/scripts.md`를 `src/content/content.json`으로 변환 |
| `src/lib/content.ts` | 답변 조립, 이야기별 질문 찾기 |
| `src/lib/review.ts` | 복습 간격 계산 |
| `src/lib/server/gemini.ts` | Gemini 호출과 응답 검증 |
| `src/lib/server/prompts.ts` | 프롬프트 |
| `src/lib/server/auth.ts` | 접속 암호와 쿠키 |
| `src/app/api/{login,analyze,speech,feedback}/route.ts` | 서버 경로 |
| `src/lib/db.ts`, `src/lib/backup.ts` | IndexedDB, 내보내기와 가져오기 |
| `src/lib/api.ts` | 브라우저의 서버 호출 |
| `src/lib/use-recorder.ts`, `src/lib/use-player.ts` | 녹음, 재생 |
| `src/app/**/page.tsx`, `src/components/*` | 화면 |

---

### Task 1: 프로젝트와 대본 데이터

**Files:**
- Create: Next.js 기본 설정, `vitest.config.ts`, `.env.example`, `src/lib/schema.ts`, `scripts/build-content.ts`, `src/content/content.json`(생성물), `src/lib/content.ts`
- Modify: `README.md` (실행 방법)
- Test: `scripts/build-content.test.ts`, `src/lib/content.test.ts`

**Interfaces:**
- Produces:

```ts
type Group = 'selected'|'surprise'|'roleplay'|'advanced'|'intro'
type CoreStory = { id: string; title: string; keywords: string[]; sentences: string[] }
type Topic = { id: string; name: string; group: Group }
type Part = { type: 'text'; en: string } | { type: 'core'; storyId: string; index: number }
type Question = { id: string; topicId: string; kind: string; priority: 1|2|3;
  question: string; skeleton: string[]; parts: Part[] }
type Content = { stories: CoreStory[]; topics: Topic[]; questions: Question[] }
type Sentence = { en: string; storyId?: string }
type LineAnalysis = { ko: string; tense: string; grammar: string; whyGood: string; howToReuse: string }
type FeedbackPoint = { original: string; improved: string; reason: string }
type Feedback = { heardSpeech: boolean; transcript: string; points: FeedbackPoint[];
  criteria: { tense: string; flow: string; expression: string; relevance: string; memorized: string };
  pronunciationNote: string }
parseScripts(markdown: string): Content
answerSentences(content: Content, question: Question): Sentence[]
questionsUsing(content: Content, storyId: string): Question[]
```

- Zod 스키마는 `contentSchema`, `lineAnalysisSchema`, `feedbackSchema`로 내보낸다.
- 질문 id는 `주제순번-질문순번`이다(예: `01-4`). 이야기 id는 `1`~`7`이다.

- [ ] **Step 1:** Next.js, TypeScript, Vitest(jsdom), 위 의존성을 설정한다. `test`, `typecheck`, `content`, `build` 스크립트를 두고 `build` 전에 `content`를 실행한다.
- [ ] **Step 2: 실패하는 테스트 작성** (`content/scripts.md` 사용)

```ts
it('주제 23개, 질문 62개, 이야기 7개를 읽는다', () => {
  expect([c.topics.length, c.questions.length, c.stories.length]).toEqual([23, 62, 7])
  expect(c.topics.filter(t => t.group === 'selected')).toHaveLength(12)
  expect(c.topics.filter(t => t.group === 'surprise')).toHaveLength(8)
})
it('굵은 문장은 이야기 문장 참조가 된다', () => {
  const q = c.questions.find(q => q.id === '01-4')!
  expect(q.parts.filter(p => p.type === 'core')).toHaveLength(3)
  expect(answerSentences(c, q).some(s => s.en === c.stories[0].sentences[0])).toBe(true)
})
it('이야기 2는 공원, 걷기, 조깅 질문에 쓰인다', () =>
  expect(questionsUsing(c, '2').map(q => q.id)).toEqual(['06-4', '07-3', '08-3']))
it('이야기에 없는 굵은 문장은 질문 id와 함께 오류를 낸다', () =>
  expect(() => parseScripts(md.replace('**A couple of years ago', '**Years ago'))).toThrow(/01-4/))
```

- [ ] **Step 3:** `npm test` 실행. 모듈이 없어 FAIL.
- [ ] **Step 4:** 변환기와 조립 함수를 구현한다. 일반 문장은 `Intl.Segmenter('en', { granularity: 'sentence' })`로 나눈다.
- [ ] **Step 5:** `npm test && npm run typecheck && npm run build` 모두 PASS.
- [ ] **Step 6:** 커밋 `Add project setup and script content`.

### Task 2: 복습 간격

**Files:** Create `src/lib/review.ts`; Test `src/lib/review.test.ts`

**Interfaces:**
- Produces:

```ts
type ReviewItem = { id: string; attemptId: string; original: string; improved: string;
  reason: string; step: number; dueDate: string }  // dueDate는 기기 기준 YYYY-MM-DD
localDate(d: Date): string
newReviewItem(attemptId: string, point: FeedbackPoint, now: Date): ReviewItem
gradeReview(item: ReviewItem, correct: boolean, now: Date): ReviewItem
isDue(item: ReviewItem, now: Date): boolean
```

- [ ] **Step 1: 실패하는 테스트 작성** (`process.env.TZ = 'Asia/Seoul'`)

```ts
const point = { original: 'I go', improved: 'I went', reason: '과거' }
const now = new Date(2027, 0, 1, 0, 30)  // UTC로는 전날
it('1, 3, 7, 14일 간격이며 마지막은 14일을 유지한다', () => {
  let item = newReviewItem('a', point, now)
  const due = [item.dueDate]
  for (let i = 0; i < 4; i++) { item = gradeReview(item, true, now); due.push(item.dueDate) }
  expect(due).toEqual(['2027-01-02','2027-01-04','2027-01-08','2027-01-15','2027-01-15'])
})
it('틀리면 1일로 돌아간다', () => {
  const item = gradeReview({ ...newReviewItem('a', point, now), step: 3 }, false, now)
  expect([item.step, item.dueDate]).toEqual([0, '2027-01-02'])
})
it('기기 날짜가 되면 바로 나온다', () => {
  const item = newReviewItem('a', point, now)
  expect(isDue(item, new Date(2027, 0, 1, 23, 59))).toBe(false)
  expect(isDue(item, new Date(2027, 0, 2, 0, 1))).toBe(true)
})
```

- [ ] **Step 2:** `npx vitest run src/lib/review.test.ts`. FAIL.
- [ ] **Step 3:** 구현한다. 날짜 더하기는 밀리초가 아니라 `setDate`를 쓴다.
- [ ] **Step 4:** 같은 명령 PASS. 커밋 `Add review scheduling`.

### Task 3: Gemini 호출

**Files:** Create `src/lib/server/gemini.ts`, `src/lib/server/prompts.ts`; Test `src/lib/server/gemini.test.ts`

**Interfaces:**
- Consumes: Task 1 스키마
- Produces:

```ts
type GeminiClient = { interactions: { create(req: object): Promise<{
  output_text?: string; output_audio?: { data?: string; mime_type?: string } }> } }
class GeminiError extends Error { code: 'no_key'|'bad_response'|'rate_limited'|'upstream' }
getClient(): GeminiClient  // 키가 없으면 no_key
analyzeLine(client: GeminiClient, args: { sentence: string; question: string }): Promise<LineAnalysis>
synthesize(client: GeminiClient, text: string, voice: 'A'|'B', emotion: string): Promise<{ data: string; mimeType: string }>
analyzeSpeech(client: GeminiClient, args: { audio: string; mimeType: string; question: string; skeleton: string[]; script: string }): Promise<Feedback>
normalizeAudioMime(mime: string): 'audio/webm'|'audio/m4a'|'audio/ogg'|'audio/wav'|null
```

- [ ] **Step 1: 실패하는 테스트 작성.** 가짜 클라이언트로 아래를 확인한다.

```ts
expect(normalizeAudioMime('audio/webm;codecs=opus')).toBe('audio/webm')
expect(normalizeAudioMime('audio/mp4')).toBe('audio/m4a')
expect(normalizeAudioMime('video/mp4')).toBeNull()
// analyzeLine: 정상 JSON이면 LineAnalysis. 깨진 JSON이면 한 번만 더 요청하고 bad_response
await expect(analyzeLine(badClient, { sentence: 'Hi.', question: 'Q' })).rejects.toMatchObject({ code: 'bad_response' })
expect(badClient.interactions.create).toHaveBeenCalledTimes(2)
// 모든 호출
expect(create.mock.calls.every(([r]) => r.store === false)).toBe(true)
// 말소리가 없으면 모델이 지어낸 내용도 비운다
expect(await analyzeSpeech(silentClientWithPoints, args))
  .toMatchObject({ heardSpeech: false, transcript: '', points: [] })
// status 429 오류
await expect(synthesize(limitedClient, 'Hi', 'A', 'casual')).rejects.toMatchObject({ code: 'rate_limited' })
```

- [ ] **Step 2:** `npx vitest run src/lib/server/gemini.test.ts`. FAIL.
- [ ] **Step 3:** 구현한다.
  - JSON 응답은 `response_format: { type: 'text', mime_type: 'application/json', schema: z.toJSONSchema(...) }`로 요청하고 Zod로 다시 검증한다.
  - 음성은 `response_format: { type: 'audio', mime_type: 'audio/mp3' }`와 `generation_config.speech_config`를 쓴다. A는 `Kore`, B는 `Puck`이다.
  - 녹음은 `{ type: 'audio', data, mime_type }` 입력으로 보낸다.
  - 분석 프롬프트: 한국어로 항목마다 1~2문장. 점수를 보장하거나 채점관의 선호를 단정하지 않는다.
  - 피드백 프롬프트: 대본은 외운 티를 판단할 때만 참고하고, 대본과 다르다는 이유로 지적하지 않는다. 스펙의 다섯 기준, 고칠 점 최대 3개, 한국어 설명, 등급 언급 금지. `original`은 전사문에서 그대로 가져온다.
- [ ] **Step 4:** 테스트와 `npm run typecheck` PASS. 커밋 `Add Gemini analysis, speech and feedback calls`.

### Task 4: 접속 암호와 서버 경로

**Files:** Create `src/lib/server/auth.ts`, `src/app/api/login/route.ts`, `src/app/api/analyze/route.ts`, `src/app/api/speech/route.ts`, `src/app/api/feedback/route.ts`; Test `src/app/api/routes.test.ts`

**Interfaces:**
- Consumes: Task 3 함수
- Produces:
  - `POST /api/login` `{ passcode }`: 204와 `opic_session` 쿠키(HttpOnly, SameSite=Strict, 운영에서 Secure, 90일)
  - `POST /api/analyze` `{ sentence, question }`: `LineAnalysis`
  - `POST /api/speech` `{ text, voice, emotion }`: 음성 바이트
  - `POST /api/feedback` FormData `audio, question, skeleton, script`: `Feedback`
  - 오류 본문: `{ error: { code: string; message: string } }`, message는 한국어
  - `createSession(passcode: string): string`, `isAuthorized(req: Request): boolean`

- [ ] **Step 1: 실패하는 테스트 작성.** 확인할 상태 코드:
  - 쿠키 없음: 세 Gemini 경로 모두 401, Gemini 호출 0회
  - 틀린 암호: 401. 맞는 암호: 204, 쿠키 값에 암호 원문 없음
  - 운영 환경에서 `APP_PASSCODE` 없음: 503 `not_configured`
  - 잘못된 본문: 400. 600자 초과 `text`나 `sentence`: 400
  - 4MB 초과 녹음: 413. 지원하지 않는 형식: 415
  - `no_key`: 503, `rate_limited`: 429, `bad_response`와 `upstream`: 502
- [ ] **Step 2:** `npx vitest run src/app/api/routes.test.ts`. FAIL.
- [ ] **Step 3:** 구현한다. 세션 값은 `만료시각.HMAC-SHA256(만료시각, APP_PASSCODE)`이고 `timingSafeEqual`로 비교한다. 개발 환경에서 암호가 없으면 통과시킨다.
- [ ] **Step 4:** 테스트 PASS. 커밋 `Add passcode protected API routes`.

### Task 5: 기기 저장소와 백업

**Files:** Create `src/lib/db.ts`, `src/lib/backup.ts`, `src/lib/api.ts`; Test `src/lib/db.test.ts`, `src/lib/backup.test.ts`

**Interfaces:**
- Consumes: Task 1, 2 타입과 Task 4 경로
- Produces:

```ts
type Attempt = { id: string; questionId: string; createdAt: number;
  audio?: Blob; status: 'pending'|'done'|'failed'; feedback?: Feedback }
db  // Dexie 테이블: storyEdits, questionEdits, attempts, reviews, speech, analyses
saveAttempt(a: { questionId: string; audio: Blob }): Promise<string>
requestFeedback(attemptId: string): Promise<Attempt>
getSpeech(text: string, voice: 'A'|'B', emotion: string): Promise<Blob>
loadContent(): Promise<Content>  // 기본 대본에 사용자가 고친 것을 덮는다
saveStoryEdit(story: CoreStory): Promise<void>
saveQuestionEdit(question: Question): Promise<void>
resetEdit(id: string): Promise<void>
getAnalysis(sentence: string, question: string): Promise<LineAnalysis>
exportBackup(): Promise<string>
importBackup(json: string): Promise<void>
api.login(passcode: string): Promise<void>
class ApiError extends Error { code: string }
```

- [ ] **Step 1: 실패하는 테스트 작성** (fake-indexeddb, 가짜 fetch)

```ts
it('피드백이 실패해도 녹음이 남고 다시 요청할 수 있다', async () => {
  const id = await saveAttempt({ questionId: '06-4', audio })
  failFetchOnce()
  await expect(requestFeedback(id)).rejects.toBeInstanceOf(ApiError)
  const saved = await db.attempts.get(id)
  expect(saved?.status).toBe('failed')
  expect(saved?.audio).toBeDefined()
  succeedFetch()
  expect((await requestFeedback(id)).status).toBe('done')
})
it('같은 문장은 음성을 한 번만 요청한다', async () => {
  await getSpeech('Hi', 'A', 'casual'); await getSpeech('Hi', 'A', 'casual')
  expect(fetch).toHaveBeenCalledTimes(1)
})
it('잘못된 백업은 기존 기록을 바꾸지 않는다', async () => {
  await saveStoryEdit(edited)
  await expect(importBackup('{"version":1,"storyEdits":[{}]}')).rejects.toThrow()
  expect(await db.storyEdits.count()).toBe(1)
})
it('내보낸 백업을 다시 가져올 수 있고 음성은 빠진다', async () => {
  await saveStoryEdit(edited)
  await saveAttempt({ questionId: '06-4', audio })
  const json = await exportBackup()
  await db.storyEdits.clear(); await db.attempts.clear()
  await importBackup(json)
  expect((await loadContent()).stories[1]).toEqual(edited)
  expect((await db.attempts.toArray())[0].audio).toBeUndefined()
})
it('이야기 문장을 고치면 그 문장을 쓰는 답변이 모두 바뀐다', async () => {
  await saveStoryEdit(edited)  // 이야기 2의 첫 문장을 'I was at my favorite park.'로 변경
  const c = await loadContent()
  for (const q of questionsUsing(c, '2'))
    expect(answerSentences(c, q).map(s => s.en)).toContain('I was at my favorite park.')
})
```

- [ ] **Step 2:** `npx vitest run src/lib/db.test.ts src/lib/backup.test.ts`. FAIL.
- [ ] **Step 3:** 구현한다. 가져오기는 전체 검증 후 한 트랜잭션에서 같은 id를 덮어쓰고 나머지는 유지한다. 고친 대본만 따로 저장하므로 기본 대본이 업데이트돼도 남는다. 이야기 문장 수는 고칠 때 바꿀 수 없다.
- [ ] **Step 4:** 테스트 PASS. 커밋 `Add on-device storage and backup`.

### Task 6: 학습 흐름 화면

**Files:**
- Create: `src/lib/use-recorder.ts`, `src/lib/use-player.ts`, `src/app/question/[id]/listen/page.tsx`, `src/app/question/[id]/shadow/page.tsx`, `src/app/question/[id]/speak/page.tsx`, `src/app/attempt/[id]/page.tsx`, `src/components/{LineAnalysis,Blank,SkeletonCard,FeedbackView}.tsx`
- Test: `src/components/study.test.tsx`, `src/lib/use-recorder.test.ts`

**Interfaces:**
- Consumes: Task 5 저장소와 `getSpeech`, Task 2 `newReviewItem`
- Produces:

```ts
useRecorder(): { state: 'idle'|'recording'|'stopped'|'denied'|'unsupported'; seconds: number;
  blob?: Blob; start(): Promise<void>; stop(): void }
usePlayer(lines: { en: string; voice: 'A'|'B'; emotion: string }[]): { index: number|null;
  loading: boolean; error?: string; playAll(): void; playOne(i: number): void; stop(): void }
```

- [ ] **Step 1: 실패하는 테스트 작성**
  - 문장을 탭하면 해석, 시제, 문법 포인트, 좋은 이유, 실전 응용 다섯 항목이 보인다.
  - 가리기 모드에서는 핵심 이야기 문장이 보이지 않고, 탭하면 보인다.
  - 듣기는 질문을 B 목소리, 답변을 A 목소리로 차례로 재생한다.
  - 말하기 화면에는 질문과 뼈대가 있고 답변의 영어 문장은 DOM에 없다.
  - `getUserMedia`가 `NotAllowedError`를 내면 상태가 `denied`이고 마이크 허용 방법이 보인다.
  - `heardSpeech: false`면 "말소리를 듣지 못했어요"와 다시 녹음 버튼만 보인다.
  - 실패한 시도를 열면 녹음 재생과 "다시 분석" 버튼이 보인다.
  - 고칠 점 저장을 두 번 눌러도 복습 항목은 하나다.
- [ ] **Step 2:** `npx vitest run src/components src/lib/use-recorder.test.ts`. FAIL.
- [ ] **Step 3:** 구현한다. 녹음은 32kbps, 최대 3분이다. 녹음 종료 직후 `saveAttempt`를 먼저 하고 피드백을 요청한다. 말하기 화면에 "녹음은 분석을 위해 Gemini로 전송됩니다"를 표시한다. 네 단계는 다음 단계 버튼으로 이어진다.
- [ ] **Step 4:** 테스트 PASS. 커밋 `Add listen, shadow, speak and feedback screens`.

### Task 7: 홈, 주제, 대본 고치기, 복습, 설정

**Files:**
- Create: `src/app/page.tsx`, `src/app/topic/[id]/page.tsx`, `src/app/question/[id]/edit/page.tsx`, `src/app/core/[id]/page.tsx`, `src/app/review/page.tsx`, `src/app/settings/page.tsx`, `src/app/login/page.tsx`, `src/components/{TopicMap,ScriptEditor}.tsx`, `src/lib/today.ts`, `src/app/manifest.ts`
- Test: `src/lib/today.test.ts`, `src/components/home.test.tsx`

**Interfaces:**
- Consumes: `loadContent`, `questionsUsing`, `isDue`, `gradeReview`, `api`, `db`, 편집과 백업 함수
- Produces: `todayQuestion(content: Content, attempts: Attempt[]): Question | undefined`. 연습하지 않은 질문을 별표 높은 순, 대본 순으로 고른다. 모두 연습했으면 마지막 연습이 가장 오래된 질문을 고른다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `todayQuestion`: 기록이 없으면 `01-1`이다. `01-1`을 연습했으면 `01-2`다. 질문이 없으면 `undefined`다.
  - 지도에는 선택주제 12개와 돌발주제 8개가 "연습한 질문 수/전체 질문 수"와 함께 보인다.
  - 주제 화면은 별표 높은 순이고 이야기가 쓰인 질문에 이야기 이름이 보인다.
  - 이야기 편집 화면은 함께 바뀌는 질문 수를 저장 전에 보여준다.
  - 빈 문장은 저장되지 않고, "기본 대본으로 되돌리기"를 누르면 원래 문장이 나온다.
  - 복습은 `original`을 먼저 보여주고, 확인을 누른 뒤 `improved`와 맞음/틀림 버튼을 보여준다.
- [ ] **Step 2:** `npx vitest run src/lib/today.test.ts src/components/home.test.tsx`. FAIL.
- [ ] **Step 3:** 구현한다. 서버가 401을 주면 `/login`으로 보내고, 로그인 뒤 원래 화면으로 돌아온다. 설정에는 내보내기, 가져오기, "기록은 이 기기에만 저장됩니다" 안내를 둔다.
- [ ] **Step 4:** 테스트 PASS. 커밋 `Add home, topics, script editing, review and settings`.

### Task 8: 전체 흐름 확인

**Files:** Create `e2e/study.mjs`; Modify `README.md`

- [ ] **Step 1:** 사전 설치된 Playwright로 스크립트를 작성한다. 390x844 화면, 가짜 마이크, `/api/*` 응답 가로채기를 쓴다. 홈, 듣기, 따라하기, 녹음, 피드백, 복습 저장, 새로고침 후 기록 유지를 차례로 확인한다. 가로 스크롤이나 콘솔 오류가 있으면 실패한다.
- [ ] **Step 2:** `npm run build && npm start` 상태에서 `node e2e/study.mjs`. 끝에 `PASS`가 나온다.
- [ ] **Step 3:** `grep -r "GEMINI_API_KEY\|APP_PASSCODE" .next/static`. 결과가 없어야 한다.
- [ ] **Step 4:** `GEMINI_API_KEY`가 있으면 문장 분석, 음성 한 문장, 녹음 피드백을 한 번씩 실제로 호출한다. 키가 없으면 미확인으로 보고한다.
- [ ] **Step 5:** README에 환경 변수, 실행, 배포, 휴대폰 홈 화면 추가 방법을 쓴다. 커밋 `Add end-to-end check and setup guide`.


---

## 추가: 안드로이드 APK로 전환

위 Task 4의 서버 경로와 접속 암호, Task 7의 로그인 화면은 이 작업에서 없앤다.

### Task 9: 서버 없이 동작하게 바꾸기

**Files:**
- Move: `src/lib/server/gemini.ts`, `src/lib/server/prompts.ts` → `src/lib/gemini/`
- Create: `src/lib/gemini/client.ts`, `src/lib/api-key.ts`
- Modify: `src/lib/api.ts`, `src/components/SettingsScreen.tsx`, `next.config.ts`(`output: 'export'`), 동적 경로 페이지
- Delete: `src/app/api`, `src/lib/server`, 로그인 화면

**Interfaces:** `getApiKey(): string | null`, `setApiKey(key: string): void`, `createClient(apiKey: string): GeminiClient`. `api.analyze`, `api.speech`, `api.feedback`의 모양은 그대로다.

- [ ] 키가 없으면 요청하지 않고 `no_key` 오류와 설정으로 가는 안내를 보여준다.
- [ ] 키는 `x-goog-api-key` 헤더로만 보내고, 오류 문구와 백업에 나오지 않는다.
- [ ] 400/401/403의 키 오류는 `bad_key`, 429는 `rate_limited`, 연결 실패는 `network`로 구분한다. 120초 동안 답이 없으면 끊는다(3분 녹음 분석에 여유를 둔다).
- [ ] 정적 내보내기 결과로 전체 흐름 e2e가 통과한다.

### Task 10: 안드로이드 앱

**Files:** Create `capacitor.config.ts`, `android/`, `src/lib/share-file.ts`; Modify `README.md`

- [ ] 마이크 권한을 선언하고 자동 백업을 끈다. 아이콘과 앱 이름을 넣는다.
- [ ] 백업 내보내기는 안드로이드에서 공유 화면을 연다.
- [ ] 서명한 release APK를 만들고 `apksigner verify`로 확인한다. APK 안에 API 키와 서명 키가 없어야 한다.
