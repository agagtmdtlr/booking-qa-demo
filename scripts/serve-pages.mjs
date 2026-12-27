#!/usr/bin/env node
// GitHub Pages의 정적 파일 규칙을 흉내 내는 로컬 서버.
//   /login → login.html (200), 없는 주소 → 404.html (404)
// 사용: npm run build && npm run serve   (포트는 PORT 환경변수로 변경)
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../dist');
const base = '/booking-qa-demo/';
const port = Number(process.env.PORT || 5173);

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
};

const isFile = (file) => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/' || pathname === base.slice(0, -1)) {
    res.writeHead(302, { Location: base }).end();
    return;
  }
  const relative = pathname.startsWith(base) ? decodeURIComponent(pathname.slice(base.length)) : null;
  const target = relative === null ? null : path.resolve(root, relative);
  const inside = target !== null && (target === root || target.startsWith(root + path.sep));
  const file = inside
    ? [target, `${target}.html`, path.join(target, 'index.html')].find(isFile)
    : undefined;

  const served = file ?? path.join(root, '404.html');
  res.writeHead(file ? 200 : 404, {
    'Content-Type': types[path.extname(served)] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  createReadStream(served).pipe(res);
}).listen(port, () => {
  console.log(`예약 스토어: http://localhost:${port}${base}`);
});
