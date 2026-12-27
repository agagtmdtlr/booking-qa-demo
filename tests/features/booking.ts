import type { Locator, Page } from '@playwright/test';
import { openApp } from '../helpers/app.ts';

/** 예약 기능: 상품 상세의 예약 폼(날짜·시간·인원)과 내 예약(내역·취소). 쿠폰과 금액은 pricing.ts */
export class BookingModule {
  readonly form: Locator;
  readonly bookButton: Locator;
  readonly success: Locator;
  readonly error: Locator;
  readonly party: Locator;
  readonly historyHeading: Locator;
  readonly rows: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.form = page.getByRole('region', { name: '예약하기' });
    this.bookButton = this.form.getByRole('button', { name: '예약하기' });
    this.success = this.form.getByRole('status').filter({ hasText: '예약이 완료되었습니다' });
    this.error = this.form.getByRole('alert');
    this.party = this.form.getByLabel('선택한 인원');
    this.historyHeading = page.getByRole('heading', { name: '내 예약' });
    this.rows = page.getByTestId('booking');
  }

  // 예약하기 (/items/:id)

  async openItem(itemId: number): Promise<void> {
    await openApp(this.page, `items/${itemId}`);
    await this.form.waitFor();
  }

  selectDate(date: string): Promise<void> {
    return this.form.getByLabel('날짜').fill(date);
  }

  slot(time: string): Locator {
    return this.form.getByRole('group', { name: '시간' }).getByRole('button', { name: time });
  }

  async selectSlot({ date, time }: { date: string; time: string }): Promise<void> {
    await this.selectDate(date);
    await this.slot(time).click();
  }

  async remaining(time: string): Promise<number> {
    const text = (await this.slot(time).locator('small').textContent()) ?? '';
    return text === '마감' ? 0 : Number(text.replace(/\D/g, ''));
  }

  async setParty(target: number): Promise<void> {
    for (;;) {
      const current = Number(((await this.party.textContent()) ?? '').replace(/\D/g, ''));
      if (current === target) return;
      await this.form.getByRole('button', { name: current < target ? '인원 늘리기' : '인원 줄이기' }).click();
    }
  }

  // 내 예약 (/bookings)

  async openHistory(): Promise<void> {
    await openApp(this.page, 'bookings');
    await this.historyHeading.waitFor();
  }

  status(row: Locator): Locator {
    return row.getByTestId('booking-status');
  }

  refund(row: Locator): Locator {
    return row.getByTestId('booking-refund');
  }

  async cancel(row: Locator): Promise<void> {
    await row.getByRole('button', { name: '예약 취소' }).click();
    await row.getByRole('button', { name: '취소하기' }).click();
  }
}
