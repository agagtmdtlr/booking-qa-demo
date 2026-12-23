import { defineConfig } from 'vite';

// 경량 REST API(Service Worker)를 파일 하나(app/public/sw.js)로 묶는다.
export default defineConfig({
  root: 'app',
  publicDir: false,
  build: {
    outDir: 'public',
    emptyOutDir: false,
    lib: { entry: 'src/server/sw.ts', formats: ['iife'], name: 'bookingApi', fileName: () => 'sw.js' },
  },
});
