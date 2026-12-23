import { defineConfig, devices } from '@playwright/test';
import { BASE_URL } from './tests/helpers/app.ts';

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // 재시도로 결함을 가리지 않는다. 한 번 실패하면 그대로 리포트한다.
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    viewport: { width: 1280, height: 720 },
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'e2e', testDir: './tests/e2e' },
    { name: 'api', testDir: './tests/api' },
  ],
  // BASE_URL이 없으면 로컬 빌드를 직접 띄워서 검증한다.
  webServer: process.env.BASE_URL
    ? undefined
    : { command: 'npm run build && npm run serve', url: BASE_URL, reuseExistingServer: !process.env.CI },
});
