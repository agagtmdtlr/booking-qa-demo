import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { ITEMS } from './app/src/shared/catalog.ts';

const outDir = path.resolve(import.meta.dirname, 'dist');

/**
 * GitHub Pages는 SPA 라우팅을 모른다. 화면마다 HTML 사본을 두면
 * /login, /items/1 같은 주소로 바로 들어와도 404가 아니라 200으로 열린다.
 */
function pagesRoutes(): Plugin {
  return {
    name: 'pages-routes',
    apply: 'build',
    closeBundle() {
      mkdirSync(path.join(outDir, 'items'), { recursive: true });
      const routes = ['login', 'bookings', '404', ...ITEMS.map((item) => `items/${item.id}`)];
      for (const route of routes) {
        copyFileSync(path.join(outDir, 'index.html'), path.join(outDir, `${route}.html`));
      }
    },
  };
}

export default defineConfig({
  root: 'app',
  // 배포(GitHub Pages)와 로컬의 경로를 똑같이 맞춘다.
  base: '/booking-qa-demo/',
  plugins: [react(), pagesRoutes()],
  build: { outDir, emptyOutDir: true },
  server: { port: 5173, strictPort: true },
});
