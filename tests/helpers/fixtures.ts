import { test as base, expect } from '@playwright/test';
import { BookingPage } from '../pages/BookingPage.ts';
import { DetailPage } from '../pages/DetailPage.ts';
import { ListPage } from '../pages/ListPage.ts';
import { LoginPage } from '../pages/LoginPage.ts';
import { QaPanel } from '../pages/QaPanel.ts';
import { ApiClient } from './api.ts';
import { openApp } from './app.ts';

interface Fixtures {
  loginPage: LoginPage;
  listPage: ListPage;
  detailPage: DetailPage;
  bookingPage: BookingPage;
  qaPanel: QaPanel;
  api: ApiClient;
}

export const test = base.extend<Fixtures>({
  loginPage: async ({ page }, use) => use(new LoginPage(page)),
  listPage: async ({ page }, use) => use(new ListPage(page)),
  detailPage: async ({ page }, use) => use(new DetailPage(page)),
  bookingPage: async ({ page }, use) => use(new BookingPage(page)),
  qaPanel: async ({ page }, use) => use(new QaPanel(page)),
  api: async ({ page }, use) => {
    await openApp(page);
    await use(new ApiClient(page));
  },
});

export { expect };

/** GitHub Issues 리포트의 "기대 결과"에 들어갈 문구 */
export const expected = (description: string) => ({ annotation: { type: 'expected', description } });
