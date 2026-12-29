import { test as base, expect } from '@playwright/test';
import { AuthModule } from '../features/auth.ts';
import { BookingModule } from '../features/booking.ts';
import { PricingModule } from '../features/pricing.ts';
import { QaPanel } from '../features/qa-panel.ts';
import { SearchModule } from '../features/search.ts';
import { ApiClient } from './api.ts';
import { openApp } from './app.ts';
import { OTHER_USER, USER } from './data.ts';

interface Options {
  /** 테스트를 시작할 때 화면에 로그인해 둘 계정. 기본은 비로그인. 예: test.use({ signedInAs: USER }) */
  signedInAs: { email: string; password: string } | null;
}

interface Fixtures {
  auth: AuthModule;
  search: SearchModule;
  booking: BookingModule;
  pricing: PricingModule;
  qaPanel: QaPanel;
  /** 로그인하지 않은 API 클라이언트 */
  api: ApiClient;
  /** 로그인을 마친 API 클라이언트 */
  memberApi: ApiClient;
  /** 잔여 정원을 맞춰 둘 때 쓰는 다른 손님. 화면의 로그인과 섞이지 않는다. */
  otherGuest: ApiClient;
}

export const test = base.extend<Options & Fixtures>({
  signedInAs: [null, { option: true }],
  page: async ({ page, signedInAs }, use) => {
    if (signedInAs) await new AuthModule(page).loginAs(signedInAs);
    await use(page);
  },

  auth: async ({ page }, use) => use(new AuthModule(page)),
  search: async ({ page }, use) => use(new SearchModule(page)),
  booking: async ({ page }, use) => use(new BookingModule(page)),
  pricing: async ({ page }, use) => use(new PricingModule(page)),
  qaPanel: async ({ page }, use) => use(new QaPanel(page)),

  api: async ({ page }, use) => {
    await openApp(page);
    await use(new ApiClient(page));
  },
  memberApi: async ({ api }, use) => {
    const { status } = await api.login(USER);
    if (status !== 200) throw new Error(`API 로그인 실패: ${status}`);
    await use(api);
  },
  otherGuest: async ({ page }, use) => {
    await openApp(page);
    const guest = new ApiClient(page);
    const { status } = await guest.login(OTHER_USER);
    if (status !== 200) throw new Error(`API 로그인 실패: ${status}`);
    await use(guest);
  },
});

export { expect };

/** 검증 결과 화면과 GitHub Issues의 "기대 결과"에 들어갈 문구 */
export const expected = (description: string) => ({ annotation: { type: 'expected', description } });
