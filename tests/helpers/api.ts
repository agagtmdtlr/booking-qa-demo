import { test, type Page } from '@playwright/test';
import type { Booking, ItemDetail } from '../../app/src/shared/types.ts';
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

  request<T = any>(method: string, path: string, body?: Record<string, unknown>): Promise<ApiResponse<T>> {
    // 요청 본문의 비밀번호가 결과 화면에 남지 않게 예약 요청의 조건만 적는다.
    const detail = body?.party === undefined ? '' : ` (${body.party}명${body.couponCode ? `, 쿠폰 ${body.couponCode}` : ''})`;
    return test.step(`${method} /api${path} 호출${detail}`, () => this.send<T>(method, path, body));
  }

  private async send<T>(method: string, path: string, body?: unknown): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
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

  /** 다른 손님의 예약으로 잔여 정원을 left명에 맞춘다. 검증하는 계정과 다른 계정으로 로그인해 둔 클라이언트에서 부른다. */
  async leaveSeats(itemId: number, slotId: string, left: number): Promise<void> {
    await test.step(`다른 손님이 먼저 예약해 잔여 ${left}명을 만든다`, async () => {
      const party = (await this.remaining(itemId, slotId)) - left;
      const { status } = await this.book({ itemId, slotId, party });
      if (status !== 201) throw new Error(`잔여 정원을 맞추지 못했습니다: ${status}`);
    });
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
