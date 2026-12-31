import { copyFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const page = (file: string) => path.resolve(import.meta.dirname, 'src', file);
const outDir = path.resolve(import.meta.dirname, 'dist');

export default defineConfig({
  root: 'src',
  // 배포(GitHub Pages)와 로컬의 경로를 똑같이 맞춘다.
  base: '/booking-qa-demo/',
  appType: 'mpa',
  build: { outDir, emptyOutDir: true, rollupOptions: { input: [page('index.html'), page('app/index.html')] } },
  plugins: [
    {
      name: 'not-found-page',
      apply: 'build',
      // 없는 주소로 들어와도 첫 화면이 열린다.
      closeBundle: () => copyFileSync(path.join(outDir, 'index.html'), path.join(outDir, '404.html')),
    },
  ],
  server: { port: 5173, strictPort: true, fs: { allow: ['..'] } },
  preview: { port: 5173, strictPort: true },
});
