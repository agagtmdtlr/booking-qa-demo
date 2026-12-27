import { openApp } from '../helpers/app.ts';
import { USER } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test('[TC-01] 유효한 계정으로 로그인', expected('메인(/)으로 이동하고 사용자명이 표시된다.'), async ({ page, auth, search }) => {
  await auth.open();
  await auth.submit(USER.email, USER.password);

  await expect(auth.userName).toHaveText(`${USER.name}님`);
  await expect(page).toHaveURL(/\/booking-qa-demo\/$/);
  await expect(search.cards.first()).toBeVisible();
});

test('[TC-02] 잘못된 비밀번호로 로그인', expected('로그인 실패 안내가 표시되고 세션이 생기지 않는다.'), async ({ page, auth }) => {
  await auth.open();
  await auth.submit(USER.email, 'wrong-password');

  await expect(auth.error).toHaveText('이메일 또는 비밀번호가 올바르지 않아요.');
  await expect(auth.userName).toBeHidden();

  // 세션이 없으므로 새로 열어도 예약 화면에 들어갈 수 없다.
  await openApp(page, 'bookings');
  await expect(page).toHaveURL(/\/login\?/);
});

test('[TC-03] 비로그인 상태에서 /bookings 직접 접근', expected('/login으로 이동하고 예약 내역은 보이지 않는다.'), async ({ page, booking, auth }) => {
  await openApp(page, 'bookings');

  await expect(page).toHaveURL(/\/login\?next=%2Fbookings$/);
  await expect(booking.historyHeading).toBeHidden();

  await test.step('로그인하면 원래 가려던 화면으로 돌아온다', async () => {
    await auth.submit(USER.email, USER.password);
    await expect(booking.historyHeading).toBeVisible();
  });
});
