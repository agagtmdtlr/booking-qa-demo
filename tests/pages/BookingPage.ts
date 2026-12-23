import type { Locator, Page } from '@playwright/test';
import { openApp } from '../helpers/app.ts';

export class BookingPage {
  readonly heading: Locator;
  readonly rows: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: '내 예약' });
    this.rows = page.getByTestId('booking');
  }

  async open(): Promise<void> {
    await openApp(this.page, 'bookings');
    await this.heading.waitFor();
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
