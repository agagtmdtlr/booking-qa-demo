import { defineConfig, devices } from '@playwright/test';
import { BASE_URL, RELEASE, SITE_URL } from './tests/helpers/app.ts';

const run = process.env.QA_RUN ?? `v${RELEASE}`;

export default defineConfig({
  testDir: './tests',
  outputDir: `./test-results/${run}`,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // 실패를 가리려는 재시도가 아니다. 세 번 모두 같은 값으로 틀리는지 보고 결함인지 판정한다. (scripts/verdict.mjs)
  // 다시 돌려 통과해도 통과로 세지 않고 "확인 필요"로 남긴다.
  retries: 2,
  timeout: 60_000,
  expect: { timeout: 5_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: `playwright-report/${run}` }],
    ['./tests/helpers/evidence-reporter.ts'],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    viewport: { width: 1280, height: 720 },
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-first-failure',
    screenshot: { mode: 'only-on-failure', fullPage: true },
  },
  projects: [
    { name: 'e2e', testDir: './tests/e2e' },
    { name: 'api', testDir: './tests/api', use: { screenshot: 'off' } },
    // 안내 화면에서 재생할 장면을 찍는다. 판정에는 쓰지 않는다.
    { name: 'replay', testDir: './tests/replay', use: { viewport: { width: 390, height: 640 }, deviceScaleFactor: 2, screenshot: 'off' } },
    // 안내 화면이 실행 기록과 같은 값을 보여 주는지 확인한다.
    { name: 'site', testDir: './tests/site', use: { baseURL: SITE_URL } },
  ],
  // BASE_URL이 없으면 로컬 빌드를 직접 띄워서 검증한다.
  webServer: process.env.BASE_URL
    ? undefined
    : { command: 'npm run build && npm run serve', url: SITE_URL, reuseExistingServer: !process.env.CI, timeout: 120_000 },
});
