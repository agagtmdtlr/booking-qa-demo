/// <reference lib="webworker" />
import { BUG_HEADER, parseBugs } from '../shared/bugs.ts';
import { handle, type ApiResult } from './handler.ts';
import { loadDb, saveDb } from './store.ts';

/**
 * 경량 REST API.
 * GitHub Pages에는 서버가 없으므로 Service Worker가 /api/* 요청을 받아
 * 실제 HTTP 상태 코드와 JSON으로 응답한다. 데이터는 방문자 브라우저(IndexedDB)에만 남는다.
 */
const sw = self as unknown as ServiceWorkerGlobalScope;
const apiBase = new URL('api', sw.registration.scope).pathname;

sw.addEventListener('install', () => void sw.skipWaiting());
sw.addEventListener('activate', (event) => event.waitUntil(sw.clients.claim()));
// 강력 새로고침한 화면은 워커 없이 열리므로, 화면이 요청하면 다시 연결한다.
sw.addEventListener('message', (event) => {
  if (event.data === 'claim') event.waitUntil(sw.clients.claim());
});

sw.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== sw.location.origin || !url.pathname.startsWith(`${apiBase}/`)) return;
  event.respondWith(respond(event.request, url));
});

// 동시에 들어온 예약이 서로의 재고 차감을 덮어쓰지 않도록 한 번에 하나씩 처리한다.
let queue: Promise<unknown> = Promise.resolve();

function respond(request: Request, url: URL): Promise<Response> {
  const result = queue.then(() => process(request, url));
  queue = result.catch(() => undefined);
  return result.then(toResponse, (error: unknown) => {
    console.error(error);
    return toResponse({ status: 500, body: { error: { code: 'INTERNAL', message: '잠시 후 다시 시도해 주세요.' } } });
  });
}

async function process(request: Request, url: URL): Promise<ApiResult> {
  let body: unknown = null;
  const text = await request.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      return { status: 400, body: { error: { code: 'INVALID_JSON', message: 'JSON 형식이 아니에요.' } } };
    }
  }
  const db = await loadDb();
  const result = handle(
    {
      method: request.method,
      path: url.pathname.slice(apiBase.length),
      query: url.searchParams,
      token: request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || null,
      body,
      bugs: parseBugs(request.headers.get(BUG_HEADER)),
    },
    db,
  );
  if (result.changed) await saveDb(db);
  return result;
}

function toResponse({ status, body }: ApiResult): Response {
  if (status === 204) return new Response(null, { status });
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
