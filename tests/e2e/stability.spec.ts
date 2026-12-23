import { ITEM, openSlot } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

const VIEWPORTS = [
  { name: '모바일', width: 390, height: 844 },
  { name: '데스크톱', width: 1280, height: 720 },
];

for (const { name, ...viewport } of VIEWPORTS) {
  test.describe(name, () => {
    test.use({ viewport });

    test(`[TC-15] ${name}(${viewport.width}×${viewport.height}) 주요 4화면 순회`, expected('콘솔 에러 0건, 404 리소스 0건, 가로 스크롤이 없다.'), async ({ page, loginPage, listPage, detailPage, bookingPage }, testInfo) => {
      const problems: string[] = [];
      page.on('console', (message) => message.type() === 'error' && problems.push(`콘솔: ${message.text()}`));
      page.on('pageerror', (error) => problems.push(`예외: ${error.message}`));
      page.on('response', (res) => res.status() >= 400 && problems.push(`${res.status()}: ${res.url()}`));
      page.on('requestfailed', (req) => {
        const reason = req.failure()?.errorText ?? '';
        // 다음 화면으로 넘어가면서 브라우저가 취소한 요청은 결함이 아니다.
        if (reason !== 'net::ERR_ABORTED') problems.push(`요청 실패(${reason}): ${req.url()}`);
      });

      const check = async (screen: string) => {
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect.soft(overflow, `${screen}: 가로 스크롤`).toBeLessThanOrEqual(0);
        await testInfo.attach(`${name}-${screen}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
      };

      await loginPage.open();
      await check('로그인');
      await loginPage.loginAs();

      await listPage.open();
      await check('목록');

      await detailPage.open(ITEM.id);
      await check('상세');
      await detailPage.selectSlot(openSlot());
      await detailPage.bookButton.click();
      await detailPage.success.waitFor();

      await bookingPage.open();
      await bookingPage.rows.first().waitFor();
      await check('내 예약');

      expect(problems).toEqual([]);
    });
  });
}
