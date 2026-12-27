import { ITEMS, SLOT_CAPACITY } from '../../app/src/shared/catalog.ts';
import { addDays, kstToday } from '../../app/src/shared/date.ts';

export { ITEMS, SLOT_CAPACITY };

export const USER = { email: 'demo@example.com', password: 'demo1234', name: '김하루' };
export const OTHER_USER = { email: 'guest@example.com', password: 'guest1234', name: '이나들' };

export const COUPON = {
  fixed: { code: 'WELCOME5000', amount: 5000 },
  percent: { code: 'HARU10', rate: 0.1 },
  expired: 'SUMMER2026',
  minAmount: 'VIP30000',
};

/** 단가 45,000원 */
export const ITEM = { id: 1, name: '제주 돌담 도자기 클래스', price: 45000 };

/** 업체가 확인해야 확정되는 상품 */
export const APPROVAL_ITEM = { id: 2, name: '서울 한옥 다도 클래스' };

export const dayAfter = (days: number): string => addDays(kstToday(), days);
export const slotId = (itemId: number, date: string, time: string): string =>
  `${itemId}_${date}_${time.replace(':', '')}`;

/** 시드 데이터가 고정해 둔 마감 슬롯 */
export const soldOutSlot = () => ({ date: dayAfter(1), time: '14:00' });
/**
 * 경계값을 볼 때 맞춰 둘 잔여 정원. 다른 손님이 먼저 예약해 3명만 남긴 뒤
 * 한도 아래(2명), 한도(3명), 한도 위(4명)를 나란히 시도한다.
 */
export const LIMIT = 3;

/** 여유가 있고 전액 환불되는 슬롯 */
export const openSlot = () => ({ date: dayAfter(5), time: '18:00' });

/** 여유가 있지만 이용일이 3일 안이라 취소 수수료가 붙는 슬롯 */
export const feeSlot = () => ({ date: dayAfter(1), time: '18:00' });

export const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`;
