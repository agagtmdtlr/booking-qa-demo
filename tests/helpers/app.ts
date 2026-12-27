import type { Page } from '@playwright/test';

/** 검증할 버전. 1.0은 결함이 숨어 있는 빌드, 1.1은 고친 빌드. 같은 테스트를 두 버전에 그대로 돌린다. */
export const RELEASE = process.env.RELEASE === '1.0' ? '1.0' : '1.1';

/** 안내 화면과 두 버전의 스토어가 함께 올라가 있는 사이트. 배포된 주소를 검증할 때 BASE_URL로 바꾼다. */
export const SITE_URL = process.env.BASE_URL || 'http://localhost:5173/booking-qa-demo/';
export const BASE_URL = new URL(`v${RELEASE}/`, SITE_URL).toString();

/** 예: appUrl('items/1') */
export function appUrl(path = ''): string {
  return new URL(path.replace(/^\/+/, ''), BASE_URL).toString();
}

/** 화면이 열리고 API(Service Worker)가 연결될 때까지 기다린다. */
export async function openApp(page: Page, path = ''): Promise<void> {
  try {
    await page.goto(appUrl(path));
    await page.getByRole('navigation', { name: '주요 메뉴' }).waitFor({ timeout: 20_000 });
  } catch (error) {
    // scripts/verdict.mjs가 이 문구를 보고 결함이 아니라 환경 문제로 가른다.
    throw new Error(`접속 실패: ${(error as Error).message}`, { cause: error });
  }
}
