import type { Page } from '@playwright/test';

export const BASE_URL = process.env.BASE_URL || 'http://localhost:5173/booking-qa-demo/';
export const BUG_MODE = process.env.BUG_MODE ?? '';

/** 현재 모드(?bug=)를 유지한 주소. 예: appUrl('items/1') */
export function appUrl(path = ''): string {
  const url = new URL(path.replace(/^\/+/, ''), BASE_URL);
  if (BUG_MODE) url.searchParams.set('bug', BUG_MODE);
  return url.toString();
}

/** 화면이 열리고 API(Service Worker)가 연결될 때까지 기다린다. */
export async function openApp(page: Page, path = ''): Promise<void> {
  await page.goto(appUrl(path));
  await page.getByRole('navigation', { name: '주요 메뉴' }).waitFor();
}
