import type { ApiResponse } from '../helpers/api.ts';
import { COUPON, ITEM, LIMIT, dayAfter, openSlot, slotId, soldOutSlot } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

const idOf = ({ date, time }: { date: string; time: string }) => slotId(ITEM.id, date, time);

test('[TC-09] API: 잔여 정원의 앞, 그 값, 뒤로 예약 요청', expected('잔여 3명일 때 2명과 3명은 201, 4명은 409(CAPACITY_EXCEEDED)이고 거절하면 잔여 정원이 그대로다. 마감 슬롯도 409다.'), async ({ memberApi: api, otherGuest }) => {
  // 앞의 예약이 다음 시도에 영향을 주지 않게 인원마다 다른 날짜를 쓴다.
  const tries = [
    { name: '한도 아래', party: LIMIT - 1, status: 201, left: 1 },
    { name: '한도', party: LIMIT, status: 201, left: 0 },
    { name: '한도 위', party: LIMIT + 1, status: 409, left: LIMIT },
  ];
  for (const [i, { name, party, status, left }] of tries.entries()) {
    const slot = idOf({ date: dayAfter(5 + i), time: '18:00' });
    await otherGuest.leaveSeats(ITEM.id, slot, LIMIT);
    const res = await api.book({ itemId: ITEM.id, slotId: slot, party });
    expect.soft(res.status, `${name}(${party}명) 예약의 상태 코드`).toBe(status);
    // 같은 409라도 중복 예약이 아니라 정원 때문에 거절됐는지 본다.
    if (res.status === 409) expect.soft((res as ApiResponse).body.error.code, `${name}(${party}명)의 거절 사유`).toBe('CAPACITY_EXCEEDED');
    expect.soft(await api.remaining(ITEM.id, slot), `${name}(${party}명) 요청 뒤의 잔여 정원`).toBe(left);
  }

  const soldOut = await api.book({ itemId: ITEM.id, slotId: idOf(soldOutSlot()), party: 1 });
  expect.soft(soldOut.status, '마감 슬롯에 1명을 예약할 때의 상태 코드').toBe(409);
});

test('[TC-11] API: 1명과 2명의 쿠폰 응답 금액', expected('응답의 total이 사양으로 따로 계산한 (단가 × 인원) - 할인액과 같다.'), async ({ memberApi: api }) => {
  const { date } = openSlot();
  // 기대값은 앱의 계산 코드나 화면 값을 쓰지 않고, 사양의 식으로 여기서 따로 구한다.
  const tries = [
    { party: 1, code: COUPON.fixed.code, time: '18:00', discount: COUPON.fixed.amount },
    { party: 2, code: COUPON.fixed.code, time: '11:00', discount: COUPON.fixed.amount },
    { party: 2, code: COUPON.percent.code, time: '14:00', discount: ITEM.price * 2 * COUPON.percent.rate },
  ];
  for (const { party, code, time, discount } of tries) {
    const subtotal = ITEM.price * party;
    const res = await api.book({ itemId: ITEM.id, slotId: slotId(ITEM.id, date, time), party, couponCode: code });
    expect(res.status, `${party}명 ${code} 예약의 상태 코드`).toBe(201);
    expect(res.body, `${party}명 ${code} 예약의 인원, 상품 금액, 쿠폰`).toMatchObject({ party, subtotal, couponCode: code });
    expect.soft(res.body.discount, `${party}명 ${code} 응답의 할인액`).toBe(discount);
    expect.soft(res.body.total, `${party}명 ${code} 응답의 총액`).toBe(subtotal - discount);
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
