import { OTHER_USER, USER, ITEM, openSlot, slotId } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test('[TC-03] API: 토큰 없이 예약 API 호출', expected('조회·생성·취소 모두 401을 반환한다.'), async ({ api }) => {
  const { date, time } = openSlot();
  const responses = [
    await api.request('GET', '/bookings'),
    await api.book({ itemId: ITEM.id, slotId: slotId(ITEM.id, date, time), party: 1 }),
    await api.request('DELETE', '/bookings/1001'),
  ];
  for (const res of responses) {
    expect(res.status).toBe(401);
    expect(res.contentType).toContain('application/json');
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  }

  await test.step('다른 사용자의 예약은 보이지도, 취소되지도 않는다', async () => {
    await api.login(USER);
    const { body: booking } = await api.book({ itemId: ITEM.id, slotId: slotId(ITEM.id, date, time), party: 1 });
    await api.login(OTHER_USER);
    expect((await api.request('GET', '/bookings')).body).toEqual({ bookings: [] });
    expect((await api.request('DELETE', `/bookings/${booking.id}`)).status).toBe(404);
  });
});
