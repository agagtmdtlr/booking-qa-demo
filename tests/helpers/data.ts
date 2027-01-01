/** 기대값은 앱의 계산을 가져다 쓰지 않고 테스트에서 따로 구한다. 앱이 틀리면 테스트도 같이 틀리지 않게 하려는 것이다. */

/** 준비된 예약에서 먼저 낸 예약금. 환불의 기준이다. */
export const DEPOSIT = 10000;

/** 오늘(한국 시간)부터 며칠 뒤의 날짜. 예: dayAfter(3) → '2027-01-04' */
export function dayAfter(days: number): string {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  kst.setUTCDate(kst.getUTCDate() + days);
  return kst.toISOString().slice(0, 10);
}

/** 화면에 보이는 날짜 모양. 예: monthDay('2027-01-04') → '1월 4일' */
export function monthDay(date: string): string {
  const [, month, day] = date.split('-').map(Number);
  return `${month}월 ${day}일`;
}

/** 예: won(10000) → '10,000원' */
export const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`;
