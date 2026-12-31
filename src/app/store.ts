import { addDays, kstToday } from './date.ts';
import { refundFor } from './rules.ts';

export interface Booking {
  id: string;
  name: string;
  useDate: string;
  time: string;
  party: number;
  /** 이용 금액. 예약금을 뺀 나머지는 매장에서 낸다. */
  price: number;
  /** 예약할 때 먼저 낸 돈. 환불은 이 금액을 기준으로 한다. */
  deposit: number;
  status: '확정' | '취소';
  /** 취소한 뒤에만 있다. */
  refund?: number;
  /** 고른 취소 사유. 취소한 뒤에만 있다. */
  reason?: string;
  /** 취소한 날. 취소한 뒤에만 있다. */
  cancelledOn?: string;
}

export interface State {
  /** 예약을 준비한 날. 날짜가 바뀌면 처음부터 다시 준비한다. */
  today: string;
  bookings: Booking[];
}

const sample = (today: string, days: number, name: string): Booking => ({
  id: String(days),
  name,
  useDate: addDays(today, days),
  time: '18:00',
  party: 1,
  price: 45_000,
  deposit: 10_000,
  status: '확정',
});

/** 규칙이 바뀌는 날(3일 전)과 그 하루 앞뒤에 이용하는 예약을 하나씩 준비한다. */
export function initialState(today: string = kstToday()): State {
  return {
    today,
    bookings: [
      sample(today, 2, '부산 바다 요가 클래스'),
      sample(today, 3, '서울 한옥 다도 클래스'),
      sample(today, 4, '제주 돌담 도자기 클래스'),
    ],
  };
}

/** 확정된 예약만 취소한다. 이미 취소한 예약에는 아무 일도 하지 않는다. */
export function cancelBooking(state: State, id: string, reason: string): State {
  return {
    ...state,
    bookings: state.bookings.map((b) =>
      b.id === id && b.status === '확정' ? { ...b, status: '취소', refund: refundFor(b.deposit, b.useDate, state.today), reason, cancelledOn: state.today } : b,
    ),
  };
}

// 예약은 이 탭에만 남는다. 새 탭이나 새 테스트는 늘 처음 상태에서 시작한다.
const KEY = 'haru-bookings';

export function load(): State {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as State | null;
    if (saved?.today === kstToday()) return saved;
  } catch {
    // 저장한 값을 읽을 수 없으면 처음 상태로 시작한다.
  }
  return initialState();
}

export function save(state: State): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장이 막힌 브라우저에서도 새로 고치기 전까지는 쓸 수 있다.
  }
}
