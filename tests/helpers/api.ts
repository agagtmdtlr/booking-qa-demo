import type { Page } from '@playwright/test';
import type { Booking, ItemDetail } from '../../app/src/shared/types.ts';
import { BUG_MODE } from './app.ts';
import { USER } from './data.ts';

export interface ApiResponse<T = any> {
  status: number;
  contentType: string | null;
  body: T;
}

/**
 * REST API 클라이언트.
 * API는 브라우저의 Service Worker가 응답하므로 화면 안에서 fetch로 호출한다.
 * UI를 거치지 않으므로 화면 검증을 우회한 요청을 서버가 막는지 확인할 수 있다.
 */
export class ApiClient {
  private readonly page: Page;
  private token: string | null = null;

  constructor(page: Page) {
    this.page = page;
  }

  async request<T = any>(method: string, path: string, body?: unknown): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (BUG_MODE) headers['X-Bug-Mode'] = BUG_MODE;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    return this.page.evaluate(
      async ({ method, path, headers, body }) => {
        const scope = (await navigator.serviceWorker.ready).scope;
        const res = await fetch(new URL(`api${path}`, scope), { method, headers, body });
        const text = await res.text();
        return {
          status: res.status,
          contentType: res.headers.get('Content-Type'),
          body: text ? JSON.parse(text) : null,
        };
      },
      { method, path, headers, body: body === undefined ? undefined : JSON.stringify(body) },
    );
  }

  async login(account: { email: string; password: string } = USER): Promise<ApiResponse> {
    const res = await this.request('POST', '/auth/login', { email: account.email, password: account.password });
    this.token = res.body?.token ?? null;
    return res;
  }

  async remaining(itemId: number, slotId: string): Promise<number> {
    const { body } = await this.request<ItemDetail>('GET', `/items/${itemId}`);
    const slot = body.slots.find((s) => s.id === slotId);
    if (!slot) throw new Error(`슬롯이 없습니다: ${slotId}`);
    return slot.remaining;
  }

  book(booking: { itemId: number; slotId: string; party: unknown; couponCode?: string }): Promise<ApiResponse<Booking>> {
    return this.request<Booking>('POST', '/bookings', booking);
  }
}
