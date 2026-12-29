import { APPROVAL_ITEM, ITEM, USER, LIMIT, dayAfter, feeSlot, openSlot, slotId, soldOutSlot, won } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test.use({ signedInAs: USER });

test('[TC-08] 날짜·시간·인원 1명 선택 후 예약 확정', expected('완료 안내가 노출되고 잔여 정원이 1 줄며 /bookings에 반영된다.'), async ({ booking }) => {
  const slot = openSlot();
  await booking.openItem(ITEM.id);
  await booking.selectSlot(slot);
  const before = await booking.remaining(slot.time);

  await booking.submit();

  await expect(booking.success, '예약 완료 안내').toBeVisible();
  await expect(booking.slot(slot.time), '예약한 뒤의 잔여 정원').toContainText(`잔여 ${before - 1}명`);

  await booking.openHistory();
  const row = booking.rows.filter({ hasText: ITEM.name });
  await expect(row, '내 예약에 생긴 건수').toHaveCount(1);
  await expect(booking.status(row), '내 예약의 상태').toHaveText('확정');
  await expect(row, '내 예약의 시간, 인원, 금액').toContainText(`${slot.time} · 1명 · ${won(ITEM.price)}`);
});

test('[TC-09] 잔여 정원의 앞, 그 값, 뒤로 예약', expected('잔여 3명일 때 2명과 3명은 예약할 수 있고, 4명은 안내와 함께 막힌다. 마감된 시간은 고를 수 없다.'), async ({ booking, otherGuest }) => {
  const slot = openSlot();
  await otherGuest.leaveSeats(ITEM.id, slotId(ITEM.id, slot.date, slot.time), LIMIT);
  await booking.openItem(ITEM.id);
  await booking.selectSlot(slot);
  await expect(booking.slot(slot.time), '예약 전 잔여 정원').toContainText(`잔여 ${LIMIT}명`);

  await booking.setParty(LIMIT - 1);
  await expect.soft(booking.bookButton, '한도 아래(2명)일 때 예약하기 버튼').toBeEnabled();
  await booking.setParty(LIMIT);
  await expect.soft(booking.bookButton, '한도(3명)일 때 예약하기 버튼').toBeEnabled();
  await booking.setParty(LIMIT + 1);
  await expect.soft(booking.bookButton, '한도 위(4명)일 때 예약하기 버튼').toBeDisabled();
  await expect.soft(booking.error, '정원 초과 안내').toHaveText(`잔여 정원은 ${LIMIT}명이에요.`);

  // 막히지 않았다면 실제로 확정되는지까지 확인해 증빙으로 남긴다. 안내가 늦게 뜰 수 있어 잠시 기다린다.
  let confirmed = false;
  if (await booking.bookButton.isEnabled()) {
    await booking.submit();
    confirmed = await booking.success.waitFor({ timeout: 5_000 }).then(() => true, () => false);
  }
  expect.soft(confirmed ? '확정됨' : '확정되지 않음', '정원을 넘긴 예약').toBe('확정되지 않음');

  await booking.selectDate(soldOutSlot().date);
  await expect.soft(booking.slot(soldOutSlot().time), '마감된 시간 버튼').toBeDisabled();
});

test('[TC-10] 인원 0명 또는 과거 날짜 선택 시도', expected('유효성 오류가 표시되고 예약 버튼이 비활성화된다.'), async ({ booking }) => {
  await booking.openItem(ITEM.id);
  await booking.selectSlot(openSlot());
  await expect(booking.bookButton, '1명일 때 예약하기 버튼').toBeEnabled();

  await test.step('인원 0명', async () => {
    await booking.setParty(0);
    await expect(booking.error, '0명일 때 안내').toHaveText('인원은 1명 이상 선택해 주세요.');
    await expect(booking.bookButton, '0명일 때 예약하기 버튼').toBeDisabled();
    await booking.setParty(1);
  });

  await test.step('과거 날짜', async () => {
    await booking.selectDate(dayAfter(-1));
    await expect(booking.error, '지난 날짜일 때 안내').toHaveText('지난 날짜와 당일은 예약할 수 없어요.');
    await expect(booking.bookButton, '지난 날짜일 때 예약하기 버튼').toBeDisabled();
  });
});

test('[TC-13] 확정된 예약 취소', expected('상태가 취소로 바뀌고 환불 금액이 보이며 잔여 정원이 인원만큼 복구된다.'), async ({ booking }) => {
  const slot = openSlot();
  await booking.openItem(ITEM.id);
  await booking.selectSlot(slot);
  const before = await booking.remaining(slot.time);
  await booking.setParty(2);
  await booking.submit();
  await expect(booking.success, '예약 완료 안내').toBeVisible();
  await expect(booking.slot(slot.time), '예약한 뒤의 잔여 정원').toContainText(`잔여 ${before - 2}명`);

  await booking.openHistory();
  const row = booking.rows.first();
  await booking.cancel(row);
  await expect(booking.status(row), '취소한 예약의 상태').toHaveText('취소');
  await expect(booking.refund(row), '환불 금액 안내').toHaveText(`환불 금액 ${won(ITEM.price * 2)}`);

  await booking.openItem(ITEM.id);
  await booking.selectDate(slot.date);
  await expect(booking.slot(slot.time), '취소한 뒤의 잔여 정원').toContainText(`잔여 ${before}명`);
});

test('[TC-19] 업체 확인이 필요한 상품 예약', expected('확정이 아니라 확인중으로 접수되고, 내 예약에도 확인중으로 보인다.'), async ({ booking }) => {
  await booking.openItem(APPROVAL_ITEM.id);
  await booking.selectSlot(openSlot());
  await booking.submit();

  await expect(booking.requested, '신청 접수 안내').toContainText('아직 확정이 아니에요');
  await expect(booking.success, '예약 완료 안내').toBeHidden();

  await booking.openHistory();
  await expect(booking.status(booking.rows.filter({ hasText: APPROVAL_ITEM.name })), '내 예약의 상태').toHaveText('확인중');
});

test('[TC-20] 이용 3일 안에 취소', expected('취소하기 전에 수수료 절반과 환불 예정 금액을 알려 주고, 취소한 뒤의 환불 금액이 안내와 같다.'), async ({ booking }) => {
  const half = ITEM.price / 2;
  await booking.openItem(ITEM.id);
  await booking.selectSlot(feeSlot());
  await booking.submit();
  await expect(booking.success, '예약 완료 안내').toBeVisible();

  await booking.openHistory();
  const row = booking.rows.first();
  await booking.askCancel(row);
  await expect(booking.cancelNotice(row), '취소하기 전 안내').toHaveText(`취소 수수료 ${won(half)}, 환불 예정 금액 ${won(half)}이에요.`);
  await booking.confirmCancel(row);
  await expect(booking.refund(row), '취소한 뒤 환불 금액').toHaveText(`환불 금액 ${won(half)}`);
});

test('[TC-21] 이용 3일 전 취소', expected('전액 환불된다.'), async ({ booking }) => {
  // 1. 예약한다
  await booking.openItem(ITEM.id);
  await booking.selectSlot({ date: dayAfter(3), time: '18:00' });
  await booking.submit();
  await expect(booking.success).toBeVisible();

  // 2. 내 예약에서 취소한다
  await booking.openHistory();
  const row = booking.rows.first();
  await booking.cancel(row);

  // 3. 환불 금액을 확인한다
  await expect(booking.refund(row)).toHaveText(`환불 금액 ${won(45000)}`);
});

test('[TC-22] 이용 2일 전 취소', expected('절반 환불된다.'), async ({ booking }) => {
  // 1. 예약한다
  await booking.openItem(ITEM.id);
  await booking.selectSlot({ date: dayAfter(2), time: '18:00' });
  await booking.submit();
  await expect(booking.success).toBeVisible();

  // 2. 내 예약에서 취소한다
  await booking.openHistory();
  const row = booking.rows.first();
  await booking.cancel(row);

  // 3. 환불 금액을 확인한다
  await expect(booking.refund(row)).toHaveText(`환불 금액 ${won(ITEM.price * 0.5)}`);
});

test('[TC-23] 이용 4일 전 취소', expected('전액 환불된다.'), async ({ booking }) => {
  // 1. 예약한다
  await booking.openItem(ITEM.id);
  await booking.selectSlot({ date: dayAfter(4), time: '18:00' });
  await booking.submit();
  await expect(booking.success).toBeVisible();

  // 2. 내 예약에서 취소한다
  await booking.openHistory();
  const row = booking.rows.first();
  await booking.cancel(row);

  // 3. 환불 금액을 확인한다
  await expect(booking.refund(row)).toHaveText(`환불 금액 ${won(ITEM.price)}`);
});
