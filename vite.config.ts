import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { ITEMS } from './app/src/shared/catalog.ts';
import { releaseFor } from './vite.release.ts';

/** 이슈 제보에 붙는 버전. 어떤 배포에서 찾은 이슈인지 커밋까지 알 수 있다. */
function buildInfo(): string {
  let commit = 'local';
  try {
    commit = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    // git 저장소가 아닌 곳에서도 빌드할 수 있게 한다.
  }
  const builtAt = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');
  return `${commit}, ${builtAt} KST`;
}

/**
 * GitHub Pages는 SPA 라우팅을 모른다. 화면마다 HTML 사본을 두면
 * /login, /items/1 같은 주소로 바로 들어와도 404가 아니라 200으로 열린다.
 */
function pagesRoutes(outDir: string, routes: string[]): Plugin {
  return {
    name: 'pages-routes',
    apply: 'build',
    closeBundle() {
      mkdirSync(path.join(outDir, 'items'), { recursive: true });
      for (const route of routes) {
        copyFileSync(path.join(outDir, 'index.html'), path.join(outDir, `${route}.html`));
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const release = releaseFor(mode);
  const outDir = path.resolve(import.meta.dirname, release.outDir);
  const routes = ['login', 'bookings', ...ITEMS.map((item) => `items/${item.id}`)];
  return {
    root: 'app',
    // 배포(GitHub Pages)와 로컬의 경로를 똑같이 맞춘다.
    base: release.base,
    define: { ...release.define, __BUILD_INFO__: JSON.stringify(buildInfo()) },
    plugins: [react(), pagesRoutes(outDir, routes)],
    build: { outDir, emptyOutDir: true },
    server: { port: 5173, strictPort: true },
  };
});
