import { daysBetween } from './date.ts';

/** 데모 규칙: 이용 3일 전까지 취소하면 예약금 전액, 그 뒤에는 절반을 돌려준다. 실제 수수료는 업체마다 다르다. */
export function refundFor(deposit: number, useDate: string, today: string): number {
  return daysBetween(today, useDate) >= 3 ? deposit : deposit / 2;
}
