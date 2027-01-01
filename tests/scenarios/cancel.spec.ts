import { expect, test } from '../helpers/booking.ts';
import { DEPOSIT, dayAfter, monthDay, won } from '../helpers/data.ts';

// 취소 규칙 TC. 케이스와 스크립트는 직접 정하고 쓴다.
//   - 쓰는 방법: test.fixme를 test로 바꾸고, 단계 주석 아래에 코드를 적는다. (docs/WRITING_TESTS.md)
//   - `// 3. 취소 안내`처럼 번호가 붙은 주석은 첫 화면에서 단계와 코드를 잇는 데 쓰므로 남겨 둔다.

test('[TC-21] 이용 3일 전 취소: 전액 환불', async ({ booking }) => {
  // 1. 예약 내역
  await booking.openHistory();
  const row = booking.row(dayAfter(3));
  await expect(booking.status(row)).toHaveText('확정');

  // 2. 예약 상세
  await booking.openDetail(row);
  await expect(booking.status(booking.detail)).toHaveText('확정');

  // 3. 취소 안내
  await booking.askCancel();
  await expect(booking.expectedRefund).toHaveText(won(DEPOSIT)); // 취소 수수료 없음

  // 4. 취소 사유
  await booking.next();
  await booking.chooseReason('일정이 바뀌었어요');

  // 5. 최종 확인
  await booking.next();
  await expect(booking.expectedRefund).toHaveText(won(DEPOSIT));

  // 6. 취소 내역
  await booking.confirmCancel();
  await expect(booking.status(row)).toHaveText('취소');
  await expect(booking.cancelledOn(row)).toContainText(monthDay(dayAfter(0)));

  // 7. 취소한 예약 상세
  await booking.openDetail(row);
  await expect(booking.reason(booking.detail)).toContainText('일정이 바뀌었어요');
  await expect(booking.refund(booking.detail)).toHaveText(won(DEPOSIT)); // 취소 수수료 없음
});

test('[TC-22] 이용 2일 전 취소: 절반 환불', async ({ booking }) => {
  // 1. 예약 내역
  await booking.openHistory();
  const row = booking.row(dayAfter(2));
  await expect(booking.status(row)).toHaveText('확정');

  // 2. 예약 상세
  await booking.openDetail(row);
  await expect(booking.status(booking.detail)).toHaveText('확정');

  // 3. 취소 안내
  await booking.askCancel();
  await expect(booking.expectedRefund).toHaveText(won(DEPOSIT / 2)); // 절반은 취소 수수료

  // 4. 취소 사유
  await booking.next();
  await booking.chooseReason('일정이 바뀌었어요');

  // 5. 최종 확인
  await booking.next();
  await expect(booking.expectedRefund).toHaveText(won(DEPOSIT / 2));

  // 6. 취소 내역
  await booking.confirmCancel();
  await expect(booking.status(row)).toHaveText('취소');
  await expect(booking.cancelledOn(row)).toContainText(monthDay(dayAfter(0)));

  // 7. 취소한 예약 상세
  await booking.openDetail(row);
  await expect(booking.reason(booking.detail)).toContainText('일정이 바뀌었어요');
  await expect(booking.refund(booking.detail)).toHaveText(won(DEPOSIT / 2)); // 절반은 취소 수수료
});

test('[TC-23] 이용 4일 전 취소: 전액 환불', async ({ booking }) => {
  // 1. 예약 내역
  await booking.openHistory();
  const row = booking.row(dayAfter(4));
  await expect(booking.status(row)).toHaveText('확정');

  // 2. 예약 상세
  await booking.openDetail(row);
  await expect(booking.status(booking.detail)).toHaveText('확정');

  // 3. 취소 안내
  await booking.askCancel();
  await expect(booking.expectedRefund).toHaveText(won(DEPOSIT)); // 취소 수수료 없음

  // 4. 취소 사유
  await booking.next();
  await booking.chooseReason('일정이 바뀌었어요');

  // 5. 최종 확인
  await booking.next();
  await expect(booking.expectedRefund).toHaveText(won(DEPOSIT));

  // 6. 취소 내역
  await booking.confirmCancel();
  await expect(booking.status(row)).toHaveText('취소');
  await expect(booking.cancelledOn(row)).toContainText(monthDay(dayAfter(0)));

  // 7. 취소한 예약 상세
  await booking.openDetail(row);
  await expect(booking.reason(booking.detail)).toContainText('일정이 바뀌었어요');
  await expect(booking.refund(booking.detail)).toHaveText(won(DEPOSIT)); // 취소 수수료 없음
});
