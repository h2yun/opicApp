# 오픽 돌려쓰기

이야기 몇 개를 여러 오픽 질문에 돌려 쓰며 연습하는 1인용 휴대폰 웹앱입니다.
듣기, 따라하기, 뼈대만 보고 말하기, AI 피드백, 간격 복습이 한 흐름으로 이어집니다.

## 실행

Node.js 22.18 이상이 필요합니다.

```bash
npm install
```

```bash
cp .env.example .env.local
```

`.env.local`에 값을 채운 뒤 실행합니다.

```bash
npm run dev
```

http://localhost:3000 을 엽니다.

## 환경 변수

| 이름 | 필요 | 설명 |
|---|---|---|
| `GEMINI_API_KEY` | 음성, 문장 분석, 피드백에 필요 | [Google AI Studio](https://aistudio.google.com/)에서 발급합니다. |
| `APP_PASSCODE` | 배포할 때 필수 | 접속 암호입니다. 추측하기 어렵게 16자 이상으로 정합니다. 바꾸면 모든 기기에서 다시 로그인합니다. |
| `GEMINI_TEXT_MODEL` | 선택 | 기본값 `gemini-3.8-flash` |
| `GEMINI_TTS_MODEL` | 선택 | 기본값 `gemini-3.8-flash-tts` |

키가 없어도 대본 보기, 고치기, 녹음, 복습은 쓸 수 있습니다.

## 휴대폰에서 쓰기

휴대폰 마이크는 HTTPS 주소에서만 켜집니다. Next.js를 지원하는 곳(예: Vercel)에 배포하고 위 환경 변수를 등록합니다.

- **iPhone:** Safari에서 열고 공유, 홈 화면에 추가
- **Android:** Chrome에서 열고 메뉴, 홈 화면에 추가

기록은 브라우저마다 따로 저장됩니다. 홈 화면에 추가한 뒤에는 그 아이콘으로만 여는 것이 좋습니다.

## 데이터

- 기록, 녹음, 만든 음성은 그 기기의 브라우저에만 저장됩니다. 설정에서 백업을 내보낼 수 있고, 녹음은 백업에 들어가지 않습니다.
- 말하기 녹음은 피드백을 만들 때 Gemini로 전송됩니다. 음성과 문장 분석을 만들 때는 대본 문장이 전송됩니다.

## 기본 대본 바꾸기

앱 안에서 고친 대본은 그 기기에만 남습니다. 기본 대본은 `content/scripts.md`를 고치고 다시 만듭니다.

```bash
npm run content
```

굵은 문장은 위쪽 "핵심 이야기"의 문장과 글자까지 같아야 합니다. 다르면 질문 번호와 함께 오류가 납니다.

## 확인

```bash
npm test
```

```bash
npm run typecheck
```

`npm run build`와 `npm start`로 앱을 띄운 상태에서 전체 흐름을 확인합니다. Playwright가 필요하며 Gemini는 호출하지 않습니다.

```bash
npm run e2e
```
