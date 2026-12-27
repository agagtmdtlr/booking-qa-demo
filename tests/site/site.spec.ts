import type { Page } from '@playwright/test';
import type { Results } from '../../site/src/data.ts';
import { SITE_URL } from '../helpers/app.ts';
import { expect, test } from '../helpers/fixtures.ts';

/** 안내 화면이 실행 기록을 있는 그대로 보여 주는지 확인한다. 데모 자체의 TC와는 따로 센다. */
async function openSite(page: Page): Promise<Results> {
  const loaded = page.waitForResponse((res) => res.url().endsWith('/qa-results/results.json'));
  await page.goto(SITE_URL);
  const results = (await (await loaded).json()) as Results;
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return results;
}

const tour = (page: Page) => page.getByRole('region', { name: '검증 과정 안내' });

test('결과 목록이 실행 기록과 같다', async ({ page }) => {
  const results = await openSite(page);
  const names = { pass: '통과', defect: '결함', environment: '환경 문제', unsure: '확인 필요' };

  await expect(page.getByTestId('case')).toHaveCount(results.cases.length);
  for (const c of results.cases) {
    const row = page.getByTestId('case').filter({ has: page.getByText(c.id, { exact: true }) }).locator('summary');
    await expect(row).toContainText(`v1.0 ${names[c.runs['1.0'].verdict]}`);
    await expect(row).toContainText(`v1.1 ${names[c.runs['1.1'].verdict]}`);
  }
  await expect(page.getByTestId('defect')).toHaveCount(results.cases.filter((c) => c.runs['1.0'].verdict === 'defect').length);
});

test('안내가 스스로 넘어가고, 멈추고, 단계를 옮길 수 있다', async ({ page }) => {
  await openSite(page);
  const current = tour(page).locator('[aria-current="step"]');
  await expect(current).toContainText('환경');
  await expect(current, '손대지 않아도 다음 단계로 넘어간다').toContainText('TC 설계', { timeout: 25_000 });

  await tour(page).getByRole('button', { name: '일시정지' }).click();
  await tour(page).getByRole('button', { name: '판정' }).click();
  await expect(current).toContainText('판정');
  await expect(tour(page).getByRole('heading', { level: 2 })).toHaveText('실패했다고 바로 결함이라 하지 않아요');
  await page.waitForTimeout(8_000);
  await expect(current, '멈춘 동안에는 넘어가지 않는다').toContainText('판정');
});

test('움직임을 줄인 설정에서는 멈춘 채로 시작한다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSite(page);
  await expect(tour(page).getByRole('button', { name: '이어서 재생' })).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`${width}px에서 모든 단계와 근거를 펼쳐도 가로로 넘치지 않고 그림이 모두 열린다`, async ({ page }, testInfo) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('response', (res) => res.status() >= 400 && problems.push(`${res.status()} ${res.url()}`));
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSite(page);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const shoot = async (name: string, fullPage = false) =>
      testInfo.attach(name, { path: await capture(page, testInfo.outputPath(`${name}.jpg`), fullPage), contentType: 'image/jpeg' });

    for (const [i, name] of ['환경', 'TC 설계', '자동 실행', '판정', '재검증'].entries()) {
      await tour(page).getByRole('button', { name }).click();
      await page.waitForLoadState('networkidle');
      expect(await overflow(), name).toBeLessThanOrEqual(0);
      await shoot(`${width}-step${i + 1}`);
    }
    await page.getByTestId('defect').first().locator('summary').click();
    await shoot(`${width}-all`, true);
    await page.locator('details').evaluateAll((all) => all.forEach((d) => d.setAttribute('open', '')));
    expect(await overflow(), '근거를 모두 펼침').toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}

async function capture(page: Page, path: string, fullPage: boolean): Promise<string> {
  await page.screenshot({ path, fullPage, type: 'jpeg', quality: 70 });
  return path;
}
