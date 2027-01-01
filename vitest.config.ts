import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// 복습 날짜 테스트가 UTC와 다른 시간대에서 돌도록 고정한다.
process.env.TZ = 'Asia/Seoul'

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'jsdom', setupFiles: ['./vitest.setup.ts'], restoreMocks: true, unstubGlobals: true },
})
