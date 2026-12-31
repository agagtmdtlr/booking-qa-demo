import { defineConfig, devices } from '@playwright/test';

/** 배포된 주소를 검증할 때 BASE_URL로 바꾼다. 없으면 빌드해 둔 dist를 띄워서 검증한다. */
const LOCAL = 'http://localhost:5173/booking-qa-demo/';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // 다시 돌려 통과한 것을 통과로 세지 않는다.
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/report.json' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.BASE_URL || LOCAL,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    // 직접 쓰는 TC. 사전 조건의 기기와 같게 휴대폰 크기로 돌린다.
    { name: 'scenarios', testDir: './tests/scenarios', use: { ...devices['Pixel 7'] } },
    // 화면 자체의 점검
    { name: 'checks', testDir: './tests/checks' },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : { command: 'npm run build && npm run serve', url: LOCAL, reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
