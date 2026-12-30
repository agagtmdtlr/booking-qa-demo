import { copyFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { SITE } from './vite.release.ts';

const outDir = path.resolve(import.meta.dirname, 'dist');

// 첫 화면: 검증 과정을 단계별로 재생하고 결과를 보여 주는 안내. 데이터는 실행 뒤 qa-results/에 들어온다.
export default defineConfig({
  root: 'site',
  base: SITE,
  plugins: [
    react(),
    {
      name: 'not-found-page',
      apply: 'build',
      // 없는 주소로 들어와도 안내 화면이 열린다.
      closeBundle: () => copyFileSync(path.join(outDir, 'index.html'), path.join(outDir, '404.html')),
    },
  ],
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: { input: ['index', 'slides', 'code'].map((page) => path.resolve(import.meta.dirname, `site/${page}.html`)) },
  },
  server: { port: 5173, strictPort: true },
});
