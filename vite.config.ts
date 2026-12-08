import { defineConfig } from 'vitest/config';

// base './' : 하위 경로 배포에서도 에셋 경로가 깨지지 않게 (G-18)
export default defineConfig({
  base: './',
  // 모바일/컴퓨터 전용 사이트: 빌드할 때 FORCE_TOUCH=1(모바일) / 0(컴퓨터)로 기본 조작을 고정한다. 비우면 기기에 맞춰 자동
  define: { __FORCE_TOUCH__: JSON.stringify(process.env.FORCE_TOUCH ?? '') },
  // 온라인 서버(bun server/online.mjs)가 켜져 있으면 개발 서버에서도 접속된다
  server: {
    proxy: {
      '/ws': { target: 'ws://127.0.0.1:5190', ws: true },
      '/api': { target: 'http://127.0.0.1:5190' },
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // 복셀 모델 전수 검사(관람차 24프레임 등)가 개발 서버·에이전트가 함께 돌 때 5초를 넘기는 일이 있었다
    testTimeout: 20000,
  },
});
