import { COUPON, ITEM, dayAfter, oneLeftSlot, openSlot, soldOutSlot, won } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test.beforeEach(async ({ loginPage }) => loginPage.loginAs());

test('[TC-08] 날짜·시간·인원 1명 선택 후 예약 확정', expected('완료 안내가 노출되고 잔여 정원이 1 줄며 /bookings에 반영된다.'), async ({ detailPage, bookingPage }) => {
  const slot = openSlot();
  await detailPage.open(ITEM.id);
  await detailPage.selectSlot(slot);
  const before = await detailPage.remaining(slot.time);

  await detailPage.bookButton.click();

  await expect(detailPage.success).toBeVisible();
  await expect(detailPage.slot(slot.time)).toContainText(`잔여 ${before - 1}명`);

  await bookingPage.open();
  const row = bookingPage.rows.filter({ hasText: ITEM.name });
  await expect(row).toHaveCount(1);
  await expect(bookingPage.status(row)).toHaveText('확정');
  await expect(row).toContainText(`${slot.time} · 1명 · ${won(ITEM.price)}`);
});

test('[TC-09] 잔여 정원 1명인 슬롯에 2명 예약 시도', expected('화면에서 정원 초과를 안내하고 예약 버튼을 막는다. 마감 슬롯은 선택할 수 없다. (BUG-01 검증)'), async ({ detailPage }) => {
  const slot = oneLeftSlot();
  await detailPage.open(ITEM.id);
  await detailPage.selectSlot(slot);
  await expect(detailPage.slot(slot.time)).toContainText('잔여 1명');
  await detailPage.setParty(2);

  await expect.soft(detailPage.error).toHaveText('잔여 정원은 1명이에요.');
  await expect.soft(detailPage.bookButton).toBeDisabled();
  await expect.soft(detailPage.slot(soldOutSlot().time), '마감 슬롯은 선택할 수 없다').toBeDisabled();

  // 막히지 않았다면 실제로 확정되는지까지 확인해 증빙으로 남긴다.
  if (await detailPage.bookButton.isEnabled()) await detailPage.bookButton.click();
  await expect(detailPage.success, '정원을 넘는 예약은 확정되지 않는다').toBeHidden();
});

test('[TC-10] 인원 0명 또는 과거 날짜 선택 시도', expected('유효성 오류가 표시되고 예약 버튼이 비활성화된다.'), async ({ detailPage }) => {
  await detailPage.open(ITEM.id);
  await detailPage.selectSlot(openSlot());
  await expect(detailPage.bookButton).toBeEnabled();

  await test.step('인원 0명', async () => {
    await detailPage.setParty(0);
    await expect(detailPage.error).toHaveText('인원은 1명 이상 선택해 주세요.');
    await expect(detailPage.bookButton).toBeDisabled();
    await detailPage.setParty(1);
  });

  await test.step('과거 날짜', async () => {
    await detailPage.selectDate(dayAfter(-1));
    await expect(detailPage.error).toHaveText('지난 날짜와 당일은 예약할 수 없어요.');
    await expect(detailPage.bookButton).toBeDisabled();
  });
});

test('[TC-11] 2명 + 정액/정률 쿠폰 총액 검증', expected('총액이 (단가 × 인원) - 할인액과 같다. 할인은 예약 1건에 한 번만 적용된다. (BUG-02 검증)'), async ({ detailPage, bookingPage }) => {
  const subtotal = ITEM.price * 2;
  await detailPage.open(ITEM.id);
  await detailPage.selectSlot(openSlot());
  await detailPage.setParty(2);
  await expect(detailPage.subtotal).toHaveText(won(subtotal));

  await detailPage.applyCoupon(COUPON.fixed.code);
  await expect.soft(detailPage.discount, '정액 할인액').toHaveText(`-${won(COUPON.fixed.amount)}`);
  await expect.soft(detailPage.total, '정액 쿠폰 총액').toHaveText(won(subtotal - COUPON.fixed.amount));

  const percentOff = subtotal * COUPON.percent.rate;
  await detailPage.applyCoupon(COUPON.percent.code);
  await expect.soft(detailPage.discount, '정률 할인액').toHaveText(`-${won(percentOff)}`);
  await expect.soft(detailPage.total, '정률 쿠폰 총액').toHaveText(won(subtotal - percentOff));

  await detailPage.bookButton.click();
  await expect(detailPage.success).toContainText(won(subtotal - percentOff));
  await bookingPage.open();
  await expect(bookingPage.rows.first()).toContainText(won(subtotal - percentOff));
});

test('[TC-12] 만료·최소 금액 미달 쿠폰 적용 시도', expected('할인이 적용되지 않고 사유가 안내된다.'), async ({ detailPage }) => {
  await detailPage.open(ITEM.id);

  for (const [code, reason] of [
    [COUPON.expired, '기간이 만료된 쿠폰이에요.'],
    [COUPON.minAmount, '최소 금액 300,000원부터 쓸 수 있는 쿠폰이에요.'],
  ] as const) {
    await test.step(code, async () => {
      await detailPage.applyCoupon(code);
      await expect(detailPage.error).toContainText(reason);
      await expect(detailPage.discount).toHaveText('0원');
      await expect(detailPage.total).toHaveText(won(ITEM.price));
    });
  }
});

test('[TC-13] 확정된 예약 취소', expected('상태가 취소로 바뀌고 환불 금액이 보이며 잔여 정원이 인원만큼 복구된다.'), async ({ detailPage, bookingPage }) => {
  const slot = openSlot();
  await detailPage.open(ITEM.id);
  await detailPage.selectSlot(slot);
  const before = await detailPage.remaining(slot.time);
  await detailPage.setParty(2);
  await detailPage.bookButton.click();
  await expect(detailPage.success).toBeVisible();
  await expect(detailPage.slot(slot.time)).toContainText(`잔여 ${before - 2}명`);

  await bookingPage.open();
  const row = bookingPage.rows.first();
  await bookingPage.cancel(row);
  await expect(bookingPage.status(row)).toHaveText('취소');
  await expect(bookingPage.refund(row)).toHaveText(`환불 금액 ${won(ITEM.price * 2)}`);

  await detailPage.open(ITEM.id);
  await detailPage.selectDate(slot.date);
  await expect(detailPage.slot(slot.time)).toContainText(`잔여 ${before}명`);
});
