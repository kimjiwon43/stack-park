import { defineConfig } from 'vitest/config';

// base './' : 하위 경로 배포에서도 에셋 경로가 깨지지 않게 (G-18)
export default defineConfig({
  base: './',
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
  },
});
