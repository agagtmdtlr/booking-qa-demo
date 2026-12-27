import type { ApiErrorBody, Booking, Item, ItemDetail, User } from '../shared/types.ts';
import { recordApi, recordBookingAttempt } from './qa/recorder.ts';
import { clearSession, getSession } from './session.ts';

const BASE = import.meta.env.BASE_URL;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** API 역할을 하는 Service Worker가 이 화면의 요청을 받을 때까지 기다린다. */
export async function startApi(): Promise<void> {
  if (!('serviceWorker' in navigator)) throw new Error('Service Worker를 쓸 수 없는 브라우저예요.');
  await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
  const { active } = await navigator.serviceWorker.ready;
  // 상위 경로에 예전 워커가 남아 있으면 처음에는 그 워커가 맡으므로, 이 버전의 워커인지 확인한다.
  const script = new URL(`${BASE}sw.js`, window.location.href).href;
  const connected = () => navigator.serviceWorker.controller?.scriptURL === script;
  if (connected()) return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('API 연결 시간이 초과됐어요.')), 10_000);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!connected()) return;
      clearTimeout(timer);
      resolve();
    });
    active?.postMessage('claim');
  });
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const session = getSession();
  if (session) headers.Authorization = `Bearer ${session.token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const started = performance.now();
  const res = await fetch(`${BASE}api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data: unknown = res.status === 204 ? undefined : await res.json().catch(() => null);
  recordApi({ method, path, status: res.status, ms: performance.now() - started, request: body, response: data });
  if (!res.ok) {
    const error = (data as ApiErrorBody | null)?.error;
    if (res.status === 401 && session) clearSession();
    throw new ApiError(res.status, error?.code ?? 'UNKNOWN', error?.message ?? '요청을 처리하지 못했어요.');
  }
  return data as T;
}

export interface NewBooking {
  itemId: number;
  slotId: string;
  party: number;
  couponCode: string | null;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('POST', '/auth/login', { email, password }),
  logout: () => request<void>('POST', '/auth/logout'),
  items: (query: URLSearchParams) => request<{ items: Item[]; total: number }>('GET', `/items?${query}`),
  item: (id: string) => request<ItemDetail>('GET', `/items/${encodeURIComponent(id)}`),
  book: (booking: NewBooking) => {
    recordBookingAttempt(booking.slotId, booking.party);
    return request<Booking>('POST', '/bookings', booking);
  },
  bookings: () => request<{ bookings: Booking[] }>('GET', '/bookings'),
  cancel: (id: number) => request<Booking>('DELETE', `/bookings/${id}`),
};
