import { expect, test } from '../helpers/booking.ts';
import { dayAfter } from '../helpers/data.ts';

// AI 에이전트가 만든 화면이 제대로 움직이는지 보는 점검. 취소 규칙과 금액은 tests/scenarios에서 확인한다.

test('취소하는 화면이 순서대로 열리고, 마지막에만 취소된다', async ({ booking }) => {
  await booking.openHistory();
  const row = booking.row(dayAfter(3));
  await expect(booking.title).toHaveText('예약 내역');
  await expect(booking.status(row)).toHaveText('확정');

  await booking.openDetail(row);
  await expect(booking.title).toHaveText('예약 상세');
  await booking.askCancel();
  await expect(booking.title).toHaveText('취소 안내');
  await booking.next();
  await expect(booking.title).toHaveText('취소 사유');
  await booking.chooseReason('일정이 바뀌었어요');
  await booking.next();
  await expect(booking.title).toHaveText('정말 취소할까요?');

  // 마지막 확인까지 와서 그만두면 아직 확정이다.
  await booking.openHistory();
  await expect(booking.status(row)).toHaveText('확정');
});

test('사유를 고르지 않으면 넘어가지 않는다', async ({ booking, page }) => {
  await page.goto('app/#/3/reason');
  await booking.next();
  await expect(booking.reasonError).toHaveText('취소 사유를 골라 주세요.');
  await expect(booking.title).toHaveText('취소 사유');

  await page.goto('app/#/3/confirm');
  await expect(booking.title).toHaveText('취소 사유');
});

test('취소한 예약은 취소 내역으로 옮겨지고, 취소 과정이 다시 열리지 않는다', async ({ booking, page }) => {
  await page.goto('app/#/3/reason');
  await booking.chooseReason('잘못 예약했어요');
  await booking.next();
  await booking.confirmCancel();
  await expect(booking.title).toHaveText('취소 내역');
  const cancelled = booking.row(dayAfter(3));
  await expect(booking.status(cancelled)).toHaveText('취소');
  const [, month, day] = dayAfter(0).split('-').map(Number);
  await expect(booking.cancelledOn(cancelled)).toContainText(`${month}월 ${day}일`);
  await expect(booking.row(dayAfter(2))).toHaveCount(0);

  await booking.openDetail(cancelled);
  await expect(booking.reason(booking.detail)).toContainText('잘못 예약했어요');
  await expect(booking.refund(booking.detail)).toBeVisible();

  await booking.openHistory();
  await expect(booking.row(dayAfter(3))).toHaveCount(0);
  await expect(booking.status(booking.row(dayAfter(2)))).toHaveText('확정');

  await page.goto('app/#/3/confirm');
  await expect(booking.title).toHaveText('예약 상세');
  await expect(page.getByRole('link', { name: '예약 취소' })).toHaveCount(0);

  await page.getByRole('button', { name: '처음 상태로' }).click();
  await expect(booking.status(booking.row(dayAfter(3)))).toHaveText('확정');
});
