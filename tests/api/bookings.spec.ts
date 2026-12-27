import { COUPON, ITEM, oneLeftSlot, openSlot, slotId, soldOutSlot } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

const idOf = ({ date, time }: { date: string; time: string }) => slotId(ITEM.id, date, time);

test('[TC-09] API: 정원을 넘는 예약 요청', expected('잔여 1명 슬롯의 2명 예약과 마감 슬롯 예약에 409를 반환하고 잔여 정원이 그대로다.'), async ({ memberApi: api }) => {
  const oneLeft = idOf(oneLeftSlot());
  expect(await api.remaining(ITEM.id, oneLeft), '예약 전 잔여 정원').toBe(1);

  const over = await api.book({ itemId: ITEM.id, slotId: oneLeft, party: 2 });
  expect.soft(over.status, '잔여 1명 슬롯에 2명을 예약할 때의 상태 코드').toBe(409);
  expect.soft(await api.remaining(ITEM.id, oneLeft), '거절한 뒤의 잔여 정원').toBe(1);

  const soldOut = await api.book({ itemId: ITEM.id, slotId: idOf(soldOutSlot()), party: 1 });
  expect.soft(soldOut.status, '마감 슬롯에 1명을 예약할 때의 상태 코드').toBe(409);
});

test('[TC-11] API: 2명 + 정액/정률 쿠폰 응답 금액', expected('응답의 total이 (단가 × 인원) - 할인액과 같다.'), async ({ memberApi: api }) => {
  const subtotal = ITEM.price * 2;
  const { date } = openSlot();
  const cases = [
    { code: COUPON.fixed.code, time: '11:00', discount: COUPON.fixed.amount },
    { code: COUPON.percent.code, time: '14:00', discount: subtotal * COUPON.percent.rate },
  ];
  for (const { code, time, discount } of cases) {
    const res = await api.book({ itemId: ITEM.id, slotId: slotId(ITEM.id, date, time), party: 2, couponCode: code });
    expect(res.status, `${code} 예약의 상태 코드`).toBe(201);
    expect(res.body, `${code} 예약의 인원, 상품 금액, 쿠폰`).toMatchObject({ party: 2, subtotal, couponCode: code });
    expect.soft(res.body.discount, `${code} 응답의 할인액`).toBe(discount);
    expect.soft(res.body.total, `${code} 응답의 총액`).toBe(subtotal - discount);
  }
});

test('[TC-13] API: 예약 취소와 정원 복구', expected('200과 취소 상태를 반환하고 잔여 정원이 인원만큼 복구된다.'), async ({ memberApi: api }) => {
  const slot = idOf(openSlot());
  const before = await api.remaining(ITEM.id, slot);
  const { status, body: booking } = await api.book({ itemId: ITEM.id, slotId: slot, party: 3 });
  expect(status, '3명 예약의 상태 코드').toBe(201);
  expect(await api.remaining(ITEM.id, slot), '예약한 뒤의 잔여 정원').toBe(before - 3);

  const cancelled = await api.request('DELETE', `/bookings/${booking.id}`);
  expect(cancelled.status, '취소의 상태 코드').toBe(200);
  expect(cancelled.body, '취소 상태와 환불 금액').toMatchObject({ id: booking.id, status: 'cancelled', refundAmount: ITEM.price * 3 });
  expect(await api.remaining(ITEM.id, slot), '취소한 뒤의 잔여 정원').toBe(before);
});

test('[TC-14] API: 이미 취소된 예약 재취소', expected('409를 반환하고 잔여 정원이 중복 복구되지 않는다.'), async ({ memberApi: api }) => {
  const slot = idOf(openSlot());
  const before = await api.remaining(ITEM.id, slot);
  const { body: booking } = await api.book({ itemId: ITEM.id, slotId: slot, party: 2 });
  expect((await api.request('DELETE', `/bookings/${booking.id}`)).status, '첫 취소의 상태 코드').toBe(200);

  const again = await api.request('DELETE', `/bookings/${booking.id}`);
  expect(again.status, '다시 취소할 때의 상태 코드').toBe(409);
  expect(again.body.error.code, '다시 취소할 때의 오류 코드').toBe('ALREADY_CANCELLED');
  expect(await api.remaining(ITEM.id, slot), '다시 취소한 뒤의 잔여 정원').toBe(before);
});
