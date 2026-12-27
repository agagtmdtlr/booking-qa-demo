import { defineConfig } from 'vite';
import { releaseFor } from './vite.release.ts';

// 경량 REST API(Service Worker)를 파일 하나(app/public/sw.js)로 묶는다.
export default defineConfig(({ mode }) => ({
  root: 'app',
  publicDir: false,
  define: releaseFor(mode).define,
  build: {
    outDir: 'public',
    emptyOutDir: false,
    lib: { entry: 'src/server/sw.ts', formats: ['iife'], name: 'bookingApi', fileName: () => 'sw.js' },
  },
}));
