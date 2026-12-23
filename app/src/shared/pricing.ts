import type { Bugs } from './bugs.ts';
import { daysBetween } from './date.ts';

export interface Coupon {
  code: string;
  label: string;
  kind: 'fixed' | 'percent';
  value: number;
  minSubtotal: number;
  /** 이 날짜까지 쓸 수 있다. null이면 상시 */
  expiresOn: string | null;
}

export const COUPONS: Coupon[] = [
  { code: 'WELCOME5000', label: '5,000원 할인', kind: 'fixed', value: 5000, minSubtotal: 30000, expiresOn: null },
  { code: 'HARU10', label: '10% 할인', kind: 'percent', value: 10, minSubtotal: 20000, expiresOn: null },
  { code: 'VIP30000', label: '30,000원 할인', kind: 'fixed', value: 30000, minSubtotal: 300000, expiresOn: null },
  { code: 'SUMMER2026', label: '20% 할인', kind: 'percent', value: 20, minSubtotal: 0, expiresOn: '2026-08-31' },
];

export type CouponErrorCode = 'COUPON_NOT_FOUND' | 'COUPON_EXPIRED' | 'COUPON_MIN_AMOUNT';

export interface Quote {
  subtotal: number;
  discount: number;
  total: number;
  coupon: Coupon | null;
  couponError: { code: CouponErrorCode; message: string } | null;
}

export const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`;

function checkCoupon(coupon: Coupon | undefined, subtotal: number, today: string): Quote['couponError'] {
  if (!coupon) return { code: 'COUPON_NOT_FOUND', message: '등록되지 않은 쿠폰이에요.' };
  if (coupon.expiresOn && coupon.expiresOn < today) {
    return { code: 'COUPON_EXPIRED', message: `기간이 만료된 쿠폰이에요. (${coupon.expiresOn}까지)` };
  }
  if (subtotal < coupon.minSubtotal) {
    return { code: 'COUPON_MIN_AMOUNT', message: `최소 금액 ${won(coupon.minSubtotal)}부터 쓸 수 있는 쿠폰이에요.` };
  }
  return null;
}

/** 총액 = (단가 × 인원) - 할인액. 쿠폰은 인원과 관계없이 예약 1건에 한 번만 적용한다. */
export function quote(unitPrice: number, party: number, couponCode: string | null, today: string, bugs: Bugs): Quote {
  const subtotal = unitPrice * Math.max(party, 0);
  const none = { subtotal, discount: 0, total: subtotal, coupon: null };
  if (!couponCode) return { ...none, couponError: null };

  const coupon = COUPONS.find((c) => c.code === couponCode.trim().toUpperCase());
  const couponError = checkCoupon(coupon, subtotal, today);
  if (couponError || !coupon) return { ...none, couponError };

  let discount = coupon.kind === 'fixed' ? coupon.value : Math.floor((subtotal * coupon.value) / 100);
  // BUG-02: 예약 1건에 한 번이어야 할 할인을 인원수만큼 곱한다.
  if (bugs.has(2)) discount *= party;
  discount = Math.min(discount, subtotal);
  return { subtotal, discount, total: subtotal - discount, coupon, couponError: null };
}

/** 이용 3일 전까지 전액, 그 뒤로는 절반, 이용일이 지나면 0원 */
export function refundFor(total: number, useDate: string, today: string): number {
  const days = daysBetween(today, useDate);
  if (days >= 3) return total;
  return days >= 1 ? Math.floor(total / 2) : 0;
}
