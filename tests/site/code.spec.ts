import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { TestCode } from '../../site/src/data.ts';
import { SITE_URL } from '../helpers/app.ts';
import { expect, test } from '../helpers/fixtures.ts';

async function openCode(page: Page, hash = ''): Promise<TestCode> {
  const loaded = page.waitForResponse((res) => res.url().endsWith('/qa-results/code.json'));
  await page.goto(`${SITE_URL}code.html${hash}`);
  return (await (await loaded).json()) as TestCode;
}
const shown = (page: Page) => page.locator('.tc > .block').getByTestId('code');

test('TC마다 저장소에 있는 코드를 그대로 보여 준다', async ({ page }) => {
  const code = await openCode(page);
  for (const id of new Set(code.tests.map((t) => t.case))) {
    const tests = code.tests.filter((t) => t.case === id);
    await page.getByRole('navigation', { name: 'TC 목록' }).getByRole('link', { name: id }).click();
    await expect(page.getByRole('heading', { level: 2, name: id })).toBeVisible();
    await expect(shown(page)).toHaveCount(tests.length);
    for (const [i, { file, line }] of tests.entries()) {
      const text = (await shown(page).nth(i).textContent())!.split('\n');
      const source = readFileSync(file, 'utf8').split('\n').slice(line - 1, line - 1 + text.length);
      expect(text, `${id} ${file}:${line}`).toEqual(source.map((row) => row.slice(source[0].search(/\S/))));
    }
  }
});

test('결과 목록에서 그 TC의 코드로 바로 가고, 불러 쓰는 코드는 접혀 있다', async ({ page }) => {
  await page.goto(SITE_URL);
  const row = page.getByTestId('case').filter({ has: page.getByText('TC-22', { exact: true }) });
  await page.getByTestId('group').filter({ has: row }).locator('> summary').click();
  await row.locator('summary').click();
  await row.getByRole('link', { name: 'TC-22 테스트 코드 보기' }).click();
  await expect(page.getByRole('heading', { level: 2 }).filter({ hasText: 'TC-22' })).toBeVisible();
  await expect(shown(page)).toContainText('dayAfter(2)');
  await expect(page.locator('.tc .facts')).toContainText('직접 작성');

  const used = page.locator('.tc details').filter({ has: page.locator('summary', { hasText: 'features/booking.ts' }) });
  await expect(used.getByTestId('code')).toBeHidden();
  await used.locator('summary').click();
  await expect(used.getByTestId('code')).toContainText('class BookingModule');
});

for (const width of [390, 1280]) {
  test(`${width}px에서 화면이 가로로 넘치지 않는다`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    const code = await openCode(page, '#TC-22');
    const shoot = async (name: string) => {
      const path = testInfo.outputPath(`code-${width}-${name}.jpg`);
      await page.screenshot({ path, type: 'jpeg', quality: 75 });
      await testInfo.attach(name, { path, contentType: 'image/jpeg' });
    };
    await expect(shown(page)).toBeVisible();
    await shoot('TC-22');
    for (const id of new Set(code.tests.map((t) => t.case))) {
      await page.goto(`${SITE_URL}code.html#${id}`);
      await expect(page.getByRole('heading', { level: 2 }).filter({ hasText: id })).toBeVisible();
      await page.locator('details').evaluateAll((all) => all.forEach((d) => d.setAttribute('open', '')));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, id).toBeLessThanOrEqual(0);
    }
    if (width === 390) {
      await page.getByLabel('TC 고르기').selectOption('TC-09');
      await expect(shown(page)).toHaveCount(2);
    }
  });
}
