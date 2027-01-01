import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'kr.opicstory.app',
  appName: '오픽 돌려쓰기',
  webDir: 'out',
  // 릴리스 앱의 로그에 대화 내용이나 요청이 남지 않게 한다.
  loggingBehavior: 'debug',
}

export default config
