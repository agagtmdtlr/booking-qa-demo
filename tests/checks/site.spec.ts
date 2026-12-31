import { expect, test } from '@playwright/test';

// AI 에이전트가 만든 첫 화면의 점검

for (const [name, width] of [['PC', 1280], ['휴대폰', 360]] as const) {
  test(`${name}: 모든 길이 열리고, 취소하는 길은 7단계까지 이어진다`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./');

    const graph = page.locator(width > 760 ? 'svg.wide' : 'svg.narrow');
    for (const [path, title] of [['book', '신청 → 확정'], ['wait', '신청 → 확인중'], ['undo', '확인중 → 취소'], ['approve', '확인중 → 확정'], ['done', '확정 → 이용완료'], ['noshow', '확정 → 노쇼']]) {
      await graph.locator(`[data-path="${path}"] rect`).click();
      await expect(page.locator('#path')).toHaveText(`고른 길: ${title}`);
      await expect(page.locator('#scenario')).toContainText('다음 단계에서 만들 화면이에요');
    }

    await graph.locator('[data-path="cancel"] rect').click();
    for (const [day, tc] of [['4', 'TC-23'], ['3', 'TC-21'], ['2', 'TC-22']]) {
      await page.locator(`[data-day="${day}"]`).click();
      await expect(page.locator('#script h3')).toHaveText(tc);
      await expect(page.locator('.given dt')).toHaveText(['로그인', '기기', '예약', '날짜 기준', '시작 화면']);
      await expect(page.locator('.given')).toContainText(`${day}일 뒤`);
      for (let step = 1; step < 7; step += 1) {
        await expect(page.locator('.shot.on')).toHaveAttribute('data-step', String(step - 1));
        await expect(page.locator('.code .on').first()).toContainText(`// ${step}. `);
        await page.getByRole('button', { name: '다음', exact: true }).click();
      }
      await expect(page.locator('#now')).toContainText('7 / 7');
      await expect(page.locator('#now')).toContainText('예약 상태 취소');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), '가로로 넘친 너비').toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}

test('예전 주소로 들어오면 첫 화면이 열린다', async ({ page }) => {
  for (const old of ['v1.0/', 'v1.1/', 'slides.html', 'code.html']) {
    await page.goto(old);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('예약 상태가 바뀔 때, 어디서 이슈가 날까?');
  }
});
