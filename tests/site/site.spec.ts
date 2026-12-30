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

const tour = (page: Page) => page.getByRole('region', { name: '이렇게 찾았어요' });
/** 화면의 표에는 상태 코드를 빼고 말만 적는다. */
const plain = (value: string) => value.replace(/ \(\d{3}\)$/, '');

test('결과 목록이 실행 기록과 같다', async ({ page }) => {
  const results = await openSite(page);
  const names = { pass: '통과', defect: '결함', environment: '환경 문제', unsure: '확인 필요' };

  await expect(page.getByTestId('case')).toHaveCount(results.cases.length);
  for (const c of results.cases) {
    const row = page.getByTestId('case').filter({ has: page.getByText(c.id, { exact: true }) }).locator('summary');
    await expect(row).toContainText(`v1.0 ${names[c.runs['1.0'].verdict]}`);
    await expect(row).toContainText(`v1.1 ${names[c.runs['1.1'].verdict]}`);
  }
  // 접힌 기능 줄에도 결함으로 나온 TC와 통과 여부가 그대로 나온다.
  for (const [key, name] of Object.entries(results.features)) {
    const row = page.getByTestId('group').filter({ has: page.getByText(name, { exact: true }) }).locator('> summary');
    const cases = results.cases.filter((c) => c.feature === key);
    await expect(row).toContainText(`${cases.length}건`);
    for (const version of ['1.0', '1.1'] as const) {
      const strip = row.locator('.strip').filter({ hasText: `v${version}` });
      const wrong = cases.filter((c) => c.runs[version].verdict !== 'pass');
      await expect(strip.locator('.cell')).toHaveCount(cases.length);
      await expect(strip.locator('.cell.pass')).toHaveCount(cases.length - wrong.length);
      await expect(strip.locator('.count')).toHaveText(wrong.map((c) => `${c.id} ${names[c.runs[version].verdict]}`).join(', ') || '모두 통과');
    }
  }
});

test('첫 화면의 카드가 실행 기록과 같고, 누르면 찾은 과정으로 간다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { methods, detection } = await openSite(page);
  expect(detection.found, '한 줄 요약은 모두 찾았을 때의 말이다').toBe(detection.planted);
  await expect(page.locator('.answer')).toHaveText(`가상 예약 서비스에 결함 ${detection.planted}건을 숨기고, 구조 ${methods.length}가지로 모두 찾았어요.`);

  for (const [i, method] of methods.entries()) {
    const card = page.getByTestId('overview').nth(i);
    const hit = method.tries.find((t) => t.actual['1.0'] !== t.expected)!;
    await expect(card).toContainText(method.issue);
    await expect(card).toContainText(method.structure);
    await expect(card.getByRole('definition')).toHaveText([plain(hit.expected), plain(hit.actual['1.0']!)]);

    await card.getByRole('button', { name: '찾은 과정 보기' }).click();
    await expect(tour(page).locator('[aria-current="step"]')).toContainText(method.name);
    await expect(tour(page).getByRole('heading', { level: 3 })).toHaveText(method.answer);
    await expect(tour(page).getByRole('heading', { level: 3 })).toBeInViewport();
    // 방법마다 적은 기대와 실제가 기록과 같다.
    for (const { name, expected, actual } of method.tries) {
      const row = tour(page).getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) });
      await expect(row.getByRole('cell')).toHaveText([plain(expected), `${actual['1.0'] === expected ? '✓' : '✕'} ${plain(actual['1.0']!)}`]);
    }
  }
});

test('취소 규칙 표가 실행 기록과 같고, 코드는 접혀 있다가 쓴 그대로 열린다', async ({ page }) => {
  const { proof } = await openSite(page);
  const section = page.getByRole('region', { name: '직접 고른 테스트가 결함을 잡는지도 확인했어요' });
  await expect(section.getByTestId('proof')).toHaveCount(proof.cases.length);
  for (const c of proof.cases) {
    const row = section.getByTestId('proof').filter({ has: page.getByRole('rowheader', { name: `${c.days}일 전`, exact: true }) });
    const shown = (actual: string | null) => `${actual === c.expected ? '✓' : '✕'} ${actual}`;
    await expect(row.getByRole('cell')).toHaveText([c.expected, shown(c.normal), shown(c.altered)]);

    const code = section.locator('details').filter({ hasText: `${c.id} 코드 보기` });
    await expect(code.locator('pre')).toBeHidden();
    await code.locator('summary').click();
    await expect(code.locator('pre')).toHaveText(c.code, { useInnerText: true });
    await expect(code).toContainText(c.author);
  }
});

test('안내가 스스로 넘어가고, 멈추고, 단계를 옮길 수 있다', async ({ page }) => {
  await openSite(page);
  const current = tour(page).locator('[aria-current="step"]');
  await expect(current).toContainText('한도');
  await expect(current, '손대지 않아도 다음 단계로 넘어간다').toContainText('계산', { timeout: 25_000 });

  await tour(page).getByRole('button', { name: '일시정지' }).click();
  await tour(page).getByRole('button', { name: '판정' }).click();
  await expect(current).toContainText('판정');
  await expect(tour(page).getByRole('heading', { level: 3 })).toHaveText('실패하면 두 번 더 돌려 봐요');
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

    await shoot(`${width}-first`);
    for (const [i, name] of ['한도', '계산', '조합', '판정', '재검증'].entries()) {
      await tour(page).getByRole('button', { name }).click();
      await page.waitForLoadState('networkidle');
      expect(await overflow(), name).toBeLessThanOrEqual(0);
      await tour(page).evaluate((el) => el.scrollIntoView());
      await shoot(`${width}-step${i + 1}`);
    }
    const proof = testInfo.outputPath(`${width}-proof.jpg`);
    await page.locator('.proof').screenshot({ path: proof, type: 'jpeg', quality: 80 });
    await testInfo.attach(`${width}-proof`, { path: proof, contentType: 'image/jpeg' });
    await shoot(`${width}-all`, true);
    await page.getByTestId('group').first().locator('> summary').click();
    await expect(page.getByTestId('case').first()).toBeVisible();
    const group = testInfo.outputPath(`${width}-group.jpg`);
    await page.locator('.groups').screenshot({ path: group, type: 'jpeg', quality: 80 });
    await testInfo.attach(`${width}-group`, { path: group, contentType: 'image/jpeg' });
    await page.locator('details').evaluateAll((all) => all.forEach((d) => d.setAttribute('open', '')));
    expect(await overflow(), '근거를 모두 펼침').toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}

async function capture(page: Page, path: string, fullPage: boolean): Promise<string> {
  await page.screenshot({ path, fullPage, type: 'jpeg', quality: 70 });
  return path;
}
