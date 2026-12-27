import { ITEM, USER, dayAfter, oneLeftSlot, openSlot, soldOutSlot, won } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test.use({ signedInAs: USER });

test('[TC-08] 날짜·시간·인원 1명 선택 후 예약 확정', expected('완료 안내가 노출되고 잔여 정원이 1 줄며 /bookings에 반영된다.'), async ({ booking }) => {
  const slot = openSlot();
  await booking.openItem(ITEM.id);
  await booking.selectSlot(slot);
  const before = await booking.remaining(slot.time);

  await booking.bookButton.click();

  await expect(booking.success).toBeVisible();
  await expect(booking.slot(slot.time)).toContainText(`잔여 ${before - 1}명`);

  await booking.openHistory();
  const row = booking.rows.filter({ hasText: ITEM.name });
  await expect(row).toHaveCount(1);
  await expect(booking.status(row)).toHaveText('확정');
  await expect(row).toContainText(`${slot.time} · 1명 · ${won(ITEM.price)}`);
});

test('[TC-09] 잔여 정원 1명인 슬롯에 2명 예약 시도', expected('화면에서 정원 초과를 안내하고 예약 버튼을 막는다. 마감 슬롯은 선택할 수 없다. (BUG-01 검증)'), async ({ booking }) => {
  const slot = oneLeftSlot();
  await booking.openItem(ITEM.id);
  await booking.selectSlot(slot);
  await expect(booking.slot(slot.time)).toContainText('잔여 1명');
  await booking.setParty(2);

  await expect.soft(booking.error).toHaveText('잔여 정원은 1명이에요.');
  await expect.soft(booking.bookButton).toBeDisabled();
  await expect.soft(booking.slot(soldOutSlot().time), '마감 슬롯은 선택할 수 없다').toBeDisabled();

  // 막히지 않았다면 실제로 확정되는지까지 확인해 증빙으로 남긴다.
  if (await booking.bookButton.isEnabled()) await booking.bookButton.click();
  await expect(booking.success, '정원을 넘는 예약은 확정되지 않는다').toBeHidden();
});

test('[TC-10] 인원 0명 또는 과거 날짜 선택 시도', expected('유효성 오류가 표시되고 예약 버튼이 비활성화된다.'), async ({ booking }) => {
  await booking.openItem(ITEM.id);
  await booking.selectSlot(openSlot());
  await expect(booking.bookButton).toBeEnabled();

  await test.step('인원 0명', async () => {
    await booking.setParty(0);
    await expect(booking.error).toHaveText('인원은 1명 이상 선택해 주세요.');
    await expect(booking.bookButton).toBeDisabled();
    await booking.setParty(1);
  });

  await test.step('과거 날짜', async () => {
    await booking.selectDate(dayAfter(-1));
    await expect(booking.error).toHaveText('지난 날짜와 당일은 예약할 수 없어요.');
    await expect(booking.bookButton).toBeDisabled();
  });
});

test('[TC-13] 확정된 예약 취소', expected('상태가 취소로 바뀌고 환불 금액이 보이며 잔여 정원이 인원만큼 복구된다.'), async ({ booking }) => {
  const slot = openSlot();
  await booking.openItem(ITEM.id);
  await booking.selectSlot(slot);
  const before = await booking.remaining(slot.time);
  await booking.setParty(2);
  await booking.bookButton.click();
  await expect(booking.success).toBeVisible();
  await expect(booking.slot(slot.time)).toContainText(`잔여 ${before - 2}명`);

  await booking.openHistory();
  const row = booking.rows.first();
  await booking.cancel(row);
  await expect(booking.status(row)).toHaveText('취소');
  await expect(booking.refund(row)).toHaveText(`환불 금액 ${won(ITEM.price * 2)}`);

  await booking.openItem(ITEM.id);
  await booking.selectDate(slot.date);
  await expect(booking.slot(slot.time)).toContainText(`잔여 ${before}명`);
});
