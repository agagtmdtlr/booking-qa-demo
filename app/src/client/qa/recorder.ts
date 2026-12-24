import type { ItemDetail } from '../../shared/types.ts';
import { qaMode } from './mode.ts';
import type { QaEvent } from './report.ts';

/**
 * 수동 검증 기록기. ?qa=1 인 탭에서만 동작한다.
 * 클릭·입력·화면 이동은 재현 스텝으로, API와 오류는 로그로 남긴다.
 * 새로고침해도 이어지도록 sessionStorage에 두고, 서버로 보내지 않는다.
 */
const KEY = 'booking-qa-demo:qa-log';
const MAX_EVENTS = 300;
const PANEL = '[data-qa-panel]';
/** 공개 이슈에 올라갈 수 있으므로 값 자체를 기록하지 않는 입력 */
const PRIVATE_INPUTS = ['password', 'email', 'tel'];

interface Log {
  events: QaEvent[];
  /** 마지막 예약 요청 직전의 잔여 정원 */
  booking: string | null;
}

const empty = (): Log => ({ events: [], booking: null });
let log: Log = qaMode ? (JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? empty()) : empty();
let lastItem: ItemDetail | null = null;
let lastPath: string | null = null;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

function save(): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    // 저장 공간이 부족하면 오래된 절반을 버린다. 기록 때문에 화면이 멈추면 안 된다.
    log.events = log.events.slice(-MAX_EVENTS / 2);
  }
}

function add(kind: QaEvent['kind'], text: string, detail?: string): void {
  log.events.push({ at: new Date().toISOString(), kind, text, ...(detail ? { detail } : {}) });
  if (log.events.length > MAX_EVENTS) log.events = log.events.slice(-MAX_EVENTS);
  save();
}

function nameOf(element: HTMLElement): string {
  const label = (element as HTMLInputElement).labels?.[0];
  const heading = element.querySelector<HTMLElement>('h1, h2, h3');
  const text = element.getAttribute('aria-label') ?? label?.innerText ?? heading?.innerText ?? element.innerText;
  return cut(oneLine(text ?? ''), 60) || element.tagName.toLowerCase();
}

function onClick(event: MouseEvent): void {
  const element = (event.target as Element | null)?.closest<HTMLElement>('button, a, summary');
  if (!element || element.closest(PANEL)) return;
  add('step', `"${nameOf(element)}" ${element instanceof HTMLAnchorElement ? '링크' : '버튼'} 클릭`);
}

function onChange(event: Event): void {
  const element = event.target;
  if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) return;
  if (element.closest(PANEL)) return;
  const name = nameOf(element);
  if (element instanceof HTMLSelectElement) {
    add('step', `${name}: "${element.selectedOptions[0]?.text ?? ''}" 선택`);
  } else if (PRIVATE_INPUTS.includes(element.type)) {
    add('step', `${name} 입력 (값은 기록하지 않음)`);
  } else {
    add('step', `${name}: "${cut(element.value, 80)}" 입력`);
  }
}

export function startRecorder(): void {
  if (!qaMode) return;
  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onChange, true);
  window.addEventListener('error', (event) => add('error', `예외: ${event.message}`, cut(event.error?.stack ?? '', 600)));
  window.addEventListener('unhandledrejection', (event) => add('error', `처리되지 않은 오류: ${String(event.reason)}`));
  const original = console.error;
  console.error = (...args: unknown[]) => {
    add('error', `콘솔: ${cut(oneLine(args.map(String).join(' ')), 300)}`);
    original.apply(console, args);
  };
}

function screenName(path: string): string {
  if (path === '/') return '목록';
  if (path === '/login') return '로그인';
  if (path === '/bookings') return '내 예약';
  return path.startsWith('/items/') ? '상품 상세' : '없는 화면';
}

/** 같은 화면에서 검색 조건만 바뀐 것은 이동으로 세지 않는다. */
export function recordNavigation(path: string): void {
  if (!qaMode || path === lastPath) return;
  add('step', `${lastPath === null ? '접속' : '화면 이동'}: ${screenName(path)} (${path})`);
  lastPath = path;
}

export interface ApiCall {
  method: string;
  path: string;
  status: number;
  ms: number;
  request: unknown;
  response: unknown;
}

export function recordApi({ method, path, status, ms, request, response }: ApiCall): void {
  if (!qaMode) return;
  // 로그인 요청과 응답에는 비밀번호와 토큰이 있으므로 상태 코드만 남긴다.
  const isAuth = path.startsWith('/auth/');
  const detail = isAuth
    ? undefined
    : [request && `요청 ${JSON.stringify(request)}`, response && `응답 ${cut(JSON.stringify(response), 400)}`]
        .filter(Boolean)
        .join(' / ');
  add('api', `${method} /api${decodeURIComponent(path)} → ${status} (${Math.round(ms)}ms)`, detail);

  if (method === 'GET' && /^\/items\/\d+$/.test(path) && status === 200) lastItem = response as ItemDetail;
}

/** 예약을 보내기 직전의 잔여 정원을 사전조건으로 남긴다. */
export function recordBookingAttempt(slotId: string, party: number): void {
  if (!qaMode) return;
  const slot = lastItem?.slots.find((s) => s.id === slotId);
  if (!slot) return;
  log.booking = `${lastItem?.name}, ${slot.date} ${slot.time}, 예약 전 잔여 ${slot.remaining}명, 요청 인원 ${party}명`;
  save();
}

export const readLog = (): Readonly<Log> => log;

export function clearLog(): void {
  log = empty();
  add('step', `접속: ${screenName(lastPath ?? '/')} (${lastPath ?? '/'})`);
}
