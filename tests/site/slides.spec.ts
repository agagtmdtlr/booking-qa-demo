import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { Results } from '../../site/src/data.ts';
import { SITE_URL } from '../helpers/app.ts';
import { expect, test } from '../helpers/fixtures.ts';

const TOTAL = 7;

async function openSlides(page: Page): Promise<Results> {
  const loaded = page.waitForResponse((res) => res.url().endsWith('/qa-results/results.json'));
  await page.goto(`${SITE_URL}slides.html`);
  const results = (await (await loaded).json()) as Results;
  await expect(page.locator('.slide')).toHaveCount(TOTAL);
  return results;
}

test('첫 화면의 버튼으로 열고 방향키로 넘긴다', async ({ page }) => {
  await page.goto(SITE_URL);
  await page.getByRole('link', { name: '슬라이드로 보기' }).click();
  const count = page.getByTestId('count');
  await expect(count).toHaveText(`1 / ${TOTAL}`);

  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await expect(count, '빠르게 눌러도 누른 만큼 넘어간다').toHaveText(`4 / ${TOTAL}`);
  await expect(page.getByRole('region', { name: '4. 조합' }).getByRole('heading')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('ArrowLeft');
  await expect(count).toHaveText(`3 / ${TOTAL}`);
  await page.keyboard.press('End');
  await page.waitForTimeout(800);
  await expect(count, '움직임이 멈춘 뒤에도 그대로다').toHaveText(`${TOTAL} / ${TOTAL}`);
  await page.reload();
  await expect(count, '새로 고쳐도 보던 장이 열린다').toHaveText(`${TOTAL} / ${TOTAL}`);
});

test('슬라이드의 숫자가 실행 기록과 같다', async ({ page }) => {
  const results = await openSlides(page);
  // 표에는 상태 코드를 빼고 말만 적는다.
  const plain = (value: string | null) => (value ?? '').replace(/ \(\d{3}\)$/, '');
  for (const [i, method] of results.methods.entries()) {
    const hit = method.tries.find((t) => t.actual['1.0'] !== t.expected)!;
    await expect(page.getByTestId('overview').nth(i).locator('dd')).toHaveText([plain(hit.expected), plain(hit.actual['1.0'])]);
    const slide = page.locator('.slide').filter({ hasText: method.answer });
    for (const { name, expected, actual } of method.tries) {
      const row = slide.locator('tr').filter({ has: page.locator('th', { hasText: new RegExp(`^${name}$`) }) });
      await expect(row.locator('td')).toHaveText([plain(expected), `${actual['1.0'] === expected ? '✓' : '✕'} ${plain(actual['1.0'])}`]);
    }
  }
  const passed = results.cases.filter((c) => c.runs['1.1'].verdict === 'pass').length;
  await expect(page.locator('.score')).toContainText(`통과 ${passed}건`);
  await expect(page.locator('[data-testid="proof"]')).toHaveCount(results.proof.cases.length);
});

for (const [name, viewport] of Object.entries({ PC: { width: 1366, height: 768 }, 휴대폰: { width: 390, height: 760 } })) {
  test(`${name}에서 글자가 잘리거나 가로로 넘치지 않는다`, async ({ page }, testInfo) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('response', (res) => res.status() >= 400 && problems.push(`${res.status()} ${res.url()}`));
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSlides(page);
    await page.waitForLoadState('networkidle');
    // 휴대폰에서는 긴 장을 안에서 아래로 넘겨 본다.
    const over = await page.locator('.paper').evaluateAll(
      (papers, phone) => papers.map((p) => [p.scrollWidth - p.clientWidth, phone ? 0 : p.scrollHeight - p.clientHeight]),
      name === '휴대폰',
    );
    expect.soft(over).toEqual(Array(TOTAL).fill([0, 0]));
    for (let i = 1; i <= TOTAL; i++) {
      const path = testInfo.outputPath(`slide-${viewport.width}-${i}.jpg`);
      await page.screenshot({ path, type: 'jpeg', quality: 75 });
      await testInfo.attach(`slide-${viewport.width}-${i}`, { path, contentType: 'image/jpeg' });
      await page.keyboard.press('ArrowRight');
    }
    expect(problems).toEqual([]);
  });
}

test('PDF는 한 장이 한 쪽이다', async ({ page }, testInfo) => {
  await page.addInitScript(() => { window.print = () => { document.body.dataset.printed = 'true'; }; });
  await openSlides(page);
  await page.getByRole('button', { name: 'PDF로 저장' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'true');
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  writeFileSync(testInfo.outputPath('slides.pdf'), pdf);
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g)).toHaveLength(TOTAL);
});
