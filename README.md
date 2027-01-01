# 오픽 돌려쓰기

이야기 몇 개를 여러 오픽 질문에 돌려 쓰며 연습하는 1인용 안드로이드 앱입니다.
듣기, 따라하기, 뼈대만 보고 말하기, AI 피드백, 간격 복습이 한 흐름으로 이어집니다.
서버 없이 휴대폰 안에서 돌아가고, 음성과 피드백을 만들 때만 Gemini에 연결합니다.

## 휴대폰에 설치

1. APK 파일을 휴대폰으로 옮겨 엽니다.
2. "출처를 알 수 없는 앱" 안내가 나오면 그 앱(파일 관리자 등)에 설치를 허용합니다.
3. 앱 설정에 [Google AI Studio](https://aistudio.google.com/)에서 만든 Gemini API 키를 넣습니다.

안드로이드 7.0 이상이 필요합니다. 화면이 열리지 않으면 Play 스토어에서 Android System WebView와 Chrome을 업데이트합니다.
키가 없어도 대본 보기, 고치기, 녹음, 복습은 쓸 수 있습니다.

## 데이터

- 기록, 녹음, 만든 음성, API 키는 휴대폰의 앱 저장소에만 있습니다. **앱을 지우면 함께 지워집니다.**
- 설정에서 백업을 내보낼 수 있습니다. 녹음과 API 키는 백업에 들어가지 않습니다.
- 말하기 녹음은 피드백을 만들 때 Gemini로 전송됩니다. 음성과 문장 분석을 만들 때는 대본 문장이 전송됩니다.

## APK 만들기

Node.js 22.18 이상, JDK 21, Android SDK(platform 36, build-tools 36)가 필요합니다.

업데이트를 기존 앱 위에 설치하려면 **늘 같은 서명 키**를 써야 합니다. 키를 잃으면 앱을 지우고 다시 설치해야 하고, 그러면 기록도 지워집니다. 서명 키 묶음의 `opic-release.jks`와 `keystore.properties`를 `android/`에 둡니다. 두 파일은 git에 올라가지 않습니다.

```bash
npm install
```

```bash
npm run android
```

```bash
cd android && ./gradlew assembleRelease
```

결과는 `android/app/build/outputs/apk/release/app-release.apk`입니다. 업데이트할 때마다 `android/app/build.gradle`의 `versionCode`를 1씩 올립니다.

화면만 볼 때는 브라우저에서 엽니다.

```bash
npm run dev
```

Gemini 모델을 바꾸려면 `src/lib/gemini/requests.ts`의 `TEXT_MODEL`과 `TTS_MODEL`을 고칩니다.

## 기본 대본 바꾸기

앱 안에서 고친 대본은 그 휴대폰에만 남습니다. 기본 대본은 `content/scripts.md`를 고치고 APK를 다시 만듭니다. 형식만 먼저 확인하려면 이 명령을 씁니다.

```bash
npm run content
```

주제, 질문, 이야기 문장의 번호는 기록과 연결되므로 바꾸지 않습니다. 새로 넣을 때는 쓰지 않은 번호를 붙입니다.

굵은 문장은 위쪽 "핵심 이야기"의 문장과 글자까지 같아야 합니다. 다르면 질문 번호와 함께 오류가 납니다.

## 팟캐스트 만들기

`.env.example`을 `.env`로 복사해 `GEMINI_API_KEY`를 적고, `content/podcast/`에 대본이 있는 질문 번호를 넣습니다. 결과는 `podcast/`에 저장됩니다. 실행할 때마다 Gemini 사용량이 듭니다.

```bash
npm run podcast -- 06-4
```

`.env`의 키는 이 명령만 씁니다. APK에는 들어가지 않습니다.

## 확인

```bash
npm test
```

```bash
npm run typecheck
```

빌드한 앱에서 전체 흐름을 확인합니다. Playwright가 필요하며 Gemini는 호출하지 않습니다.

```bash
npm run build && npm run e2e
```
