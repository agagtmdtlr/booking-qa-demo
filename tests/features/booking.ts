import { test, type Locator, type Page } from '@playwright/test';
import { openApp } from '../helpers/app.ts';
import { ITEMS } from '../helpers/data.ts';

/** 예약 기능: 상품 상세의 예약 폼(날짜·시간·인원)과 내 예약(내역·취소). 쿠폰과 금액은 pricing.ts */
export class BookingModule {
  readonly form: Locator;
  readonly bookButton: Locator;
  readonly success: Locator;
  /** 업체 확인이 필요한 상품의 접수 안내 */
  readonly requested: Locator;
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
    this.requested = this.form.getByRole('status').filter({ hasText: '예약 신청이 접수되었습니다' });
    this.error = this.form.getByRole('alert');
    this.party = this.form.getByLabel('선택한 인원');
    this.historyHeading = page.getByRole('heading', { name: '내 예약' });
    this.rows = page.getByTestId('booking');
  }

  // 예약하기 (/items/:id)

  async openItem(itemId: number): Promise<void> {
    await test.step(`상품 상세를 연다: ${ITEMS.find((item) => item.id === itemId)?.name}`, async () => {
      await openApp(this.page, `items/${itemId}`);
      await this.form.waitFor();
    });
  }

  selectDate(date: string): Promise<void> {
    return test.step(`날짜를 ${date}로 고른다`, () => this.form.getByLabel('날짜').fill(date));
  }

  slot(time: string): Locator {
    return this.form.getByRole('group', { name: '시간' }).getByRole('button', { name: time });
  }

  async selectSlot({ date, time }: { date: string; time: string }): Promise<void> {
    await test.step(`${date} ${time}을 고른다`, async () => {
      await this.form.getByLabel('날짜').fill(date);
      await this.slot(time).click();
    });
  }

  async remaining(time: string): Promise<number> {
    const text = (await this.slot(time).locator('small').textContent()) ?? '';
    return text === '마감' ? 0 : Number(text.replace(/\D/g, ''));
  }

  async setParty(target: number): Promise<void> {
    await test.step(`인원을 ${target}명으로 맞춘다`, async () => {
      for (;;) {
        const current = Number(((await this.party.textContent()) ?? '').replace(/\D/g, ''));
        if (current === target) return;
        await this.form.getByRole('button', { name: current < target ? '인원 늘리기' : '인원 줄이기' }).click();
      }
    });
  }

  async submit(): Promise<void> {
    await test.step('예약하기를 누른다', () => this.bookButton.click());
  }

  // 내 예약 (/bookings)

  async openHistory(): Promise<void> {
    await test.step('내 예약을 연다', async () => {
      await openApp(this.page, 'bookings');
      await this.historyHeading.waitFor();
    });
  }

  status(row: Locator): Locator {
    return row.getByTestId('booking-status');
  }

  refund(row: Locator): Locator {
    return row.getByTestId('booking-refund');
  }

  cancelNotice(row: Locator): Locator {
    return row.getByTestId('cancel-notice');
  }

  /** 취소를 누르고 수수료 안내까지만 연다. */
  async askCancel(row: Locator): Promise<void> {
    await test.step('예약 취소를 누른다', () => row.getByRole('button', { name: '예약 취소' }).click());
  }

  async confirmCancel(row: Locator): Promise<void> {
    await test.step('안내를 보고 취소하기를 누른다', () => row.getByRole('button', { name: '취소하기' }).click());
  }

  async cancel(row: Locator): Promise<void> {
    await this.askCancel(row);
    await this.confirmCancel(row);
  }
}
