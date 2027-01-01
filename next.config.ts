import type { NextConfig } from 'next'

// 서버 없이 앱 안에 담을 수 있도록 정적 파일(out/)로 만든다.
const config: NextConfig = { reactStrictMode: true, output: 'export' }

export default config
