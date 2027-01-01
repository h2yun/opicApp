# 오픽 만능 스토리 앱 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 스토리 하나를 여러 오픽 주제에 돌려 쓰며 듣기, 따라하기, 말하기, 피드백, 복습을 하는 1인용 휴대폰 웹앱을 만든다.

**Architecture:** Next.js 서버는 상태가 없고 Gemini 호출과 접속 암호 확인만 한다. 학습 기록, 녹음, 생성 음성은 브라우저 IndexedDB에 둔다. 음성은 문장마다 따로 만들어 저장하므로 팟캐스트 연속 재생, 문장 탭, 따라하기가 같은 파일을 쓴다.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Zod 4, Dexie 4, `@google/genai` 3.12+, Vitest, Testing Library, fake-indexeddb, Playwright(사전 설치본)

**Spec:** `docs/superpowers/specs/2027-01-01-opic-story-app-design.md`

## Global Constraints

- 화면 문구는 한국어, 연습 문장은 영어. 너비 390px 휴대폰 우선.
- `GEMINI_API_KEY`와 `APP_PASSCODE`는 서버 환경 변수에만 둔다. `NEXT_PUBLIC_` 접두어 금지.
- 모델은 `GEMINI_TEXT_MODEL`(기본 `gemini-3.8-flash`), `GEMINI_TTS_MODEL`(기본 `gemini-3.8-flash-tts`)로 바꾼다.
- Gemini는 `ai.interactions.create`로 호출하고 항상 `store: false`를 넣는다.
- 공식 등급을 예측하거나 표시하지 않는다. 발음에는 "참고용"을 붙인다.
- 말하기 화면에는 전체 답변을 보여주지 않는다. 뼈대 4칸(상황, 사건, 감정, 현재 변화)만 보여준다.
- 주제는 `music`, `cafe`, `park`, `walking`, `neighborhood`, `memorable` 여섯 개다.
- 자동 테스트는 실제 Gemini를 호출하지 않는다.

## Review Focus

1. 피드백 요청 실패 또는 새로고침: 녹음이 남아 있고 다시 요청할 수 있어야 한다. (Task 5, 6)
2. iPhone은 `audio/mp4`, Android는 `audio/webm;codecs=opus`로 녹음한다: 둘 다 전송돼야 한다. (Task 3)
3. 마이크 거부 또는 말소리 없는 녹음: 이유를 알려야 하며 가짜 피드백을 만들면 안 된다. (Task 3, 6)
4. 자정 전후 복습: UTC가 아니라 기기 날짜로 계산해야 한다. (Task 2)
5. 잘못된 백업 파일 가져오기: 기존 기록이 바뀌면 안 된다. (Task 5)

## File Structure

| 파일 | 책임 |
|---|---|
| `src/lib/schema.ts` | Zod 스키마와 타입 |
| `src/lib/topics.ts` | 주제 이름, 커버 여부 계산 |
| `src/lib/sample-story.ts` | 인디밴드 예시 스토리 |
| `src/lib/review.ts` | 복습 간격 계산 |
| `src/lib/server/gemini.ts` | Gemini 호출과 응답 검증 |
| `src/lib/server/prompts.ts` | 프롬프트 |
| `src/lib/server/auth.ts` | 접속 암호와 쿠키 |
| `src/app/api/{login,story,speech,feedback}/route.ts` | 서버 경로 |
| `src/lib/db.ts`, `src/lib/backup.ts` | IndexedDB, 내보내기와 가져오기 |
| `src/lib/api.ts` | 브라우저의 서버 호출 |
| `src/lib/use-recorder.ts`, `src/lib/use-player.ts` | 녹음, 재생 |
| `src/app/**/page.tsx`, `src/components/*` | 화면 |

---

### Task 1: 프로젝트와 스토리 데이터

**Files:**
- Create: Next.js 기본 설정, `vitest.config.ts`, `.env.example`, `src/lib/schema.ts`, `src/lib/topics.ts`, `src/lib/sample-story.ts`
- Modify: `README.md` (실행 방법)
- Test: `src/lib/schema.test.ts`, `src/lib/topics.test.ts`

**Interfaces:**
- Produces:

```ts
type TopicId = 'music'|'cafe'|'park'|'walking'|'neighborhood'|'memorable'
type Line = { id: string; speaker: 'A'|'B'; en: string; ko: string; emotion: string;
  tense: string; grammar: string; whyGood: string; howToReuse: string }
type Sentence = { id: string; en: string; ko: string; keyPhrase: string }
type Skeleton = { situation: string; event: string; feeling: string; change: string }
type TopicVariant = { topic: TopicId; question: string; emphasis: string;
  skeleton: Skeleton; answer: Sentence[] }
type StoryInput = { artist: string; neighborhood: string; hobby: string; memo: string }
type StoryDraft = { title: string; podcast: Line[]; variants: TopicVariant[] }
type Story = StoryDraft & { id: string; createdAt: number; input: StoryInput }
type FeedbackPoint = { original: string; improved: string; reason: string }
type Feedback = { heardSpeech: boolean; transcript: string; points: FeedbackPoint[];
  criteria: { tense: string; flow: string; expression: string; relevance: string; memorized: string };
  pronunciationNote: string }
coveredTopics(stories: Story[]): Record<TopicId, string[]>  // 값은 스토리 제목
```

- 각 타입의 Zod 스키마는 `storyDraftSchema`, `storySchema`, `storyInputSchema`, `feedbackSchema`로 내보낸다. 예시는 `sampleStory: Story`다.

- [ ] **Step 1:** 빈 저장소에 Next.js, TypeScript, Vitest(jsdom), 위 의존성을 설정한다. `npm test`, `npm run build`, `npm run typecheck` 스크립트를 둔다.
- [ ] **Step 2: 실패하는 테스트 작성**

```ts
it('예시 스토리는 스키마를 통과하고 여섯 주제를 커버한다', () => {
  expect(storySchema.parse(sampleStory).podcast).toHaveLength(7)
  expect(new Set(sampleStory.variants.map(v => v.topic)).size).toBe(6)
})
it('핵심 표현은 반드시 해당 문장 안에 있다', () => {
  const bad = structuredClone(sampleStory)
  bad.variants[0].answer[0].keyPhrase = 'not in sentence'
  expect(storySchema.safeParse(bad).success).toBe(false)
})
it('같은 주제가 두 번 나오면 거부한다', () => {
  const bad = structuredClone(sampleStory)
  bad.variants[1].topic = bad.variants[0].topic
  expect(storySchema.safeParse(bad).success).toBe(false)
})
it('고칠 점이 4개면 거부한다', () => {
  const p = { original: 'I go', improved: 'I went', reason: '과거' }
  const f = { heardSpeech: true, transcript: 'I go', points: [p, p, p, p],
    criteria: { tense: '', flow: '', expression: '', relevance: '', memorized: '' }, pronunciationNote: '' }
  expect(feedbackSchema.safeParse(f).success).toBe(false)
})
it('빈 주제는 빈 배열이다', () => expect(coveredTopics([]).park).toEqual([]))
```

- [ ] **Step 3:** `npm test` 실행. 모듈이 없어 FAIL.
- [ ] **Step 4:** 스키마, 주제, 예시를 구현한다. 예시 팟캐스트는 사용자가 준 7문장과 분석을 그대로 쓴다. 단, 점수를 보장하거나 채점관의 선호를 단정하는 표현은 뺀다. 주제별 1인 답변은 6~9문장이고 오프닝과 강조점이 서로 다르다.
- [ ] **Step 5:** `npm test && npm run typecheck && npm run build` 모두 PASS.
- [ ] **Step 6:** 커밋 `Add project setup and story data model`.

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
generateStory(client: GeminiClient, input: StoryInput): Promise<StoryDraft>
synthesize(client: GeminiClient, text: string, voice: 'A'|'B', emotion: string): Promise<{ data: string; mimeType: string }>
analyzeSpeech(client: GeminiClient, args: { audio: string; mimeType: string; question: string; skeleton: Skeleton }): Promise<Feedback>
normalizeAudioMime(mime: string): 'audio/webm'|'audio/m4a'|'audio/ogg'|'audio/wav'|null
```

- [ ] **Step 1: 실패하는 테스트 작성.** 가짜 클라이언트로 아래를 확인한다.

```ts
expect(normalizeAudioMime('audio/webm;codecs=opus')).toBe('audio/webm')
expect(normalizeAudioMime('audio/mp4')).toBe('audio/m4a')
expect(normalizeAudioMime('video/mp4')).toBeNull()
// generateStory: 정상 JSON이면 StoryDraft. 깨진 JSON이면 한 번만 더 요청하고 bad_response
await expect(generateStory(badClient, input)).rejects.toMatchObject({ code: 'bad_response' })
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
  - 스토리 프롬프트: 팟캐스트 6~8문장, 여섯 주제, 답변 6~9문장. 사용자 메모에 없는 실제 가수의 사실은 만들지 않는다.
  - 피드백 프롬프트: 스펙의 다섯 기준, 고칠 점 최대 3개, 한국어 설명, 등급 언급 금지. `original`은 전사문에서 그대로 가져온다.
- [ ] **Step 4:** 테스트와 `npm run typecheck` PASS. 커밋 `Add Gemini story, speech and feedback calls`.

### Task 4: 접속 암호와 서버 경로

**Files:** Create `src/lib/server/auth.ts`, `src/app/api/login/route.ts`, `src/app/api/story/route.ts`, `src/app/api/speech/route.ts`, `src/app/api/feedback/route.ts`; Test `src/app/api/routes.test.ts`

**Interfaces:**
- Consumes: Task 3 함수
- Produces:
  - `POST /api/login` `{ passcode }`: 204와 `opic_session` 쿠키(HttpOnly, SameSite=Strict, 운영에서 Secure, 90일)
  - `POST /api/story` `StoryInput`: `StoryDraft`
  - `POST /api/speech` `{ text, voice, emotion }`: 음성 바이트
  - `POST /api/feedback` FormData `audio, question, skeleton`: `Feedback`
  - 오류 본문: `{ error: { code: string; message: string } }`, message는 한국어
  - `createSession(passcode: string): string`, `isAuthorized(req: Request): boolean`

- [ ] **Step 1: 실패하는 테스트 작성.** 확인할 상태 코드:
  - 쿠키 없음: 세 Gemini 경로 모두 401, Gemini 호출 0회
  - 틀린 암호: 401. 맞는 암호: 204, 쿠키 값에 암호 원문 없음
  - 운영 환경에서 `APP_PASSCODE` 없음: 503 `not_configured`
  - 잘못된 본문: 400. 600자 초과 `text`: 400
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
type Attempt = { id: string; storyId: string; topic: TopicId; createdAt: number;
  audio?: Blob; status: 'pending'|'done'|'failed'; feedback?: Feedback }
db  // Dexie 테이블: stories, attempts, reviews, speech
saveAttempt(a: { storyId: string; topic: TopicId; audio: Blob }): Promise<string>
requestFeedback(attemptId: string): Promise<Attempt>
getSpeech(text: string, voice: 'A'|'B', emotion: string): Promise<Blob>
exportBackup(): Promise<string>
importBackup(json: string): Promise<void>
api.story(input: StoryInput): Promise<StoryDraft>
api.login(passcode: string): Promise<void>
class ApiError extends Error { code: string }
```

- [ ] **Step 1: 실패하는 테스트 작성** (fake-indexeddb, 가짜 fetch)

```ts
it('피드백이 실패해도 녹음이 남고 다시 요청할 수 있다', async () => {
  const id = await saveAttempt({ storyId: 's', topic: 'park', audio })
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
  await db.stories.put(sampleStory)
  await expect(importBackup('{"version":1,"stories":[{}]}')).rejects.toThrow()
  expect(await db.stories.count()).toBe(1)
})
it('내보낸 백업을 다시 가져올 수 있고 음성은 빠진다', async () => {
  await db.stories.put(sampleStory)
  await saveAttempt({ storyId: sampleStory.id, topic: 'park', audio })
  const json = await exportBackup()
  await db.stories.clear(); await db.attempts.clear()
  await importBackup(json)
  expect(await db.stories.get(sampleStory.id)).toEqual(sampleStory)
  expect((await db.attempts.toArray())[0].audio).toBeUndefined()
})
```

- [ ] **Step 2:** `npx vitest run src/lib/db.test.ts src/lib/backup.test.ts`. FAIL.
- [ ] **Step 3:** 구현한다. 가져오기는 전체 검증 후 한 트랜잭션에서 같은 id를 덮어쓰고 나머지는 유지한다. 첫 실행 때 예시 스토리를 넣는다.
- [ ] **Step 4:** 테스트 PASS. 커밋 `Add on-device storage and backup`.

### Task 6: 학습 흐름 화면

**Files:**
- Create: `src/lib/use-recorder.ts`, `src/lib/use-player.ts`, `src/app/story/[id]/listen/page.tsx`, `src/app/story/[id]/shadow/page.tsx`, `src/app/story/[id]/speak/page.tsx`, `src/app/attempt/[id]/page.tsx`, `src/components/{LineAnalysis,Blank,SkeletonCard,FeedbackView}.tsx`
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
  - 빈칸 모드에서는 `keyPhrase`가 보이지 않고, 탭하면 보인다.
  - 말하기 화면에는 질문과 뼈대 4칸이 있고 `answer`의 영어 문장은 DOM에 없다.
  - `getUserMedia`가 `NotAllowedError`를 내면 상태가 `denied`이고 마이크 허용 방법이 보인다.
  - `heardSpeech: false`면 "말소리를 듣지 못했어요"와 다시 녹음 버튼만 보인다.
  - 실패한 시도를 열면 녹음 재생과 "다시 분석" 버튼이 보인다.
  - 고칠 점 저장을 두 번 눌러도 복습 항목은 하나다.
- [ ] **Step 2:** `npx vitest run src/components src/lib/use-recorder.test.ts`. FAIL.
- [ ] **Step 3:** 구현한다. 녹음은 32kbps, 최대 3분이다. 녹음 종료 직후 `saveAttempt`를 먼저 하고 피드백을 요청한다. 말하기 화면에 "녹음은 분석을 위해 Gemini로 전송됩니다"를 표시한다. 네 단계는 다음 단계 버튼으로 이어진다.
- [ ] **Step 4:** 테스트 PASS. 커밋 `Add listen, shadow, speak and feedback screens`.

### Task 7: 홈, 스토리 만들기, 복습, 설정

**Files:**
- Create: `src/app/page.tsx`, `src/app/story/new/page.tsx`, `src/app/review/page.tsx`, `src/app/settings/page.tsx`, `src/app/login/page.tsx`, `src/components/{TopicMap,StoryPreview}.tsx`, `src/app/manifest.ts`
- Test: `src/components/home.test.tsx`

**Interfaces:**
- Consumes: `coveredTopics`, `isDue`, `gradeReview`, `api`, `db`, 백업 함수
- Produces: `todayStory(stories: Story[], attempts: Attempt[]): Story | undefined` (`src/lib/today.ts`). 가장 오래 연습하지 않은 스토리를 고른다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `todayStory`: 연습 기록이 없는 스토리가 먼저다. 모두 있으면 마지막 연습이 가장 오래된 것이다. 빈 목록이면 `undefined`다.
  - 지도에는 여섯 주제가 모두 있고 빈 주제에는 "비어 있음"이 보인다.
  - 생성된 스토리는 "저장"을 누르기 전에는 `db.stories`에 없다.
  - 생성 실패 뒤에도 입력값이 남아 있다.
  - 복습은 `original`을 먼저 보여주고, 확인을 누른 뒤 `improved`와 맞음/틀림 버튼을 보여준다.
- [ ] **Step 2:** `npx vitest run src/components/home.test.tsx`. FAIL.
- [ ] **Step 3:** 구현한다. 서버가 401을 주면 `/login`으로 보내고, 로그인 뒤 원래 화면으로 돌아온다. 설정에는 내보내기, 가져오기, "기록은 이 기기에만 저장됩니다" 안내를 둔다.
- [ ] **Step 4:** 테스트 PASS. 커밋 `Add home, story creation, review and settings`.

### Task 8: 전체 흐름 확인

**Files:** Create `e2e/study.mjs`; Modify `README.md`

- [ ] **Step 1:** 사전 설치된 Playwright로 스크립트를 작성한다. 390x844 화면, 가짜 마이크, `/api/*` 응답 가로채기를 쓴다. 홈, 듣기, 따라하기, 녹음, 피드백, 복습 저장, 새로고침 후 기록 유지를 차례로 확인한다. 가로 스크롤이나 콘솔 오류가 있으면 실패한다.
- [ ] **Step 2:** `npm run build && npm start` 상태에서 `node e2e/study.mjs`. 끝에 `PASS`가 나온다.
- [ ] **Step 3:** `grep -r "GEMINI_API_KEY\|APP_PASSCODE" .next/static`. 결과가 없어야 한다.
- [ ] **Step 4:** `GEMINI_API_KEY`가 있으면 스토리 생성, 음성 한 문장, 녹음 피드백을 한 번씩 실제로 호출한다. 키가 없으면 미확인으로 보고한다.
- [ ] **Step 5:** README에 환경 변수, 실행, 배포, 휴대폰 홈 화면 추가 방법을 쓴다. 커밋 `Add end-to-end check and setup guide`.
