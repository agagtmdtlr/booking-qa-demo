import type { Locator, Page } from '@playwright/test';
import { openApp } from '../helpers/app.ts';

export class DetailPage {
  readonly form: Locator;
  readonly bookButton: Locator;
  readonly success: Locator;
  readonly error: Locator;
  readonly party: Locator;
  readonly subtotal: Locator;
  readonly discount: Locator;
  readonly total: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.form = page.getByRole('region', { name: '예약하기' });
    this.bookButton = this.form.getByRole('button', { name: '예약하기' });
    this.success = this.form.getByRole('status').filter({ hasText: '예약이 완료되었습니다' });
    this.error = this.form.getByRole('alert');
    this.party = this.form.getByLabel('선택한 인원');
    this.subtotal = page.getByTestId('price-subtotal');
    this.discount = page.getByTestId('price-discount');
    this.total = page.getByTestId('price-total');
  }

  async open(itemId: number): Promise<void> {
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

  async applyCoupon(code: string): Promise<void> {
    await this.form.getByLabel('쿠폰 코드').fill(code);
    await this.form.getByRole('button', { name: '적용' }).click();
  }
}
