import { COUPON, ITEM, USER, openSlot, won } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test.use({ signedInAs: USER });

test('[TC-11] 1명과 2명의 쿠폰 총액', expected('총액이 사양으로 따로 계산한 (단가 × 인원) - 할인액과 같다. 할인은 예약 1건에 한 번만 적용된다.'), async ({ booking, pricing }) => {
  // 기대값은 앱의 계산 코드나 서버 응답을 쓰지 않고, 사양의 식으로 여기서 따로 구한다.
  const subtotal = ITEM.price * 2;
  await booking.openItem(ITEM.id);
  await booking.selectSlot(openSlot());

  // 1명이면 "한 번"과 "인원수만큼"이 같은 값이라, 2명과 나란히 봐야 차이가 드러난다.
  await pricing.applyCoupon(COUPON.fixed.code);
  await expect.soft(pricing.total, '1명, 5,000원 쿠폰의 총액').toHaveText(won(ITEM.price - COUPON.fixed.amount));

  await booking.setParty(2);
  await expect(pricing.subtotal, '2명 상품 금액').toHaveText(won(subtotal));
  await expect.soft(pricing.discount, '2명, 5,000원 쿠폰의 할인액').toHaveText(`-${won(COUPON.fixed.amount)}`);
  await expect.soft(pricing.total, '2명, 5,000원 쿠폰의 총액').toHaveText(won(subtotal - COUPON.fixed.amount));

  const percentOff = subtotal * COUPON.percent.rate;
  await pricing.applyCoupon(COUPON.percent.code);
  await expect.soft(pricing.discount, '2명, 10% 쿠폰의 할인액').toHaveText(`-${won(percentOff)}`);
  await expect.soft(pricing.total, '2명, 10% 쿠폰의 총액').toHaveText(won(subtotal - percentOff));

  await booking.submit();
  await expect(booking.success, '예약 완료 안내의 금액').toContainText(won(subtotal - percentOff));
  await booking.openHistory();
  await expect(booking.rows.first(), '내 예약의 금액').toContainText(won(subtotal - percentOff));
});

test('[TC-12] 만료·최소 금액 미달 쿠폰 적용 시도', expected('할인이 적용되지 않고 사유가 안내된다.'), async ({ booking, pricing }) => {
  await booking.openItem(ITEM.id);

  for (const [code, reason] of [
    [COUPON.expired, '기간이 만료된 쿠폰이에요.'],
    [COUPON.minAmount, '최소 금액 300,000원부터 쓸 수 있는 쿠폰이에요.'],
  ] as const) {
    await test.step(code, async () => {
      await pricing.applyCoupon(code);
      await expect(pricing.couponError, `${code} 거절 사유`).toContainText(reason);
      await expect(pricing.discount, `${code} 할인액`).toHaveText('0원');
      await expect(pricing.total, `${code} 총액`).toHaveText(won(ITEM.price));
    });
  }
});
