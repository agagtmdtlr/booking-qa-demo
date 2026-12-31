import { daysBetween, formatDate } from './date.ts';
import { refundFor } from './rules.ts';
import type { Booking, State } from './store.ts';

/**
 * 작은 화면을 그린다. 앱과 첫 화면의 시나리오가 이 함수를 함께 써서 서로 다른 그림이 되지 않는다.
 * 순서만 네이버 예약을 참고했고, 문구와 모양은 직접 만들었다.
 */
export type Screen = 'list' | 'cancelled' | 'detail' | 'guide' | 'reason' | 'confirm';

export const REASONS = ['일정이 바뀌었어요', '다른 곳을 예약했어요', '잘못 예약했어요'];

export const won = (amount: number): string => `${amount.toLocaleString('ko-KR')}원`;

const badge = (b: Booking) => `<span class="badge ${b.status}" data-testid="status">${b.status}</span>`;
const when = (b: Booking, today: string) =>
  `<p>${formatDate(b.useDate)} ${b.time} · ${b.party}명${b.status === '확정' ? ` <span class="left">${daysBetween(today, b.useDate)}일 뒤</span>` : ''}</p>${
    b.cancelledOn ? `<p class="cancelled-on" data-testid="cancelled-on">${formatDate(b.cancelledOn)} 취소</p>` : ''
  }`;
const summary = (b: Booking, state: State) => `<div class="row"><strong>${b.name}</strong></div>${when(b, state.today)}`;
const row = (b: Booking, today: string) =>
  `<li class="card" data-testid="booking" data-use-date="${b.useDate}">
    <div class="row"><a href="#/${b.id}">${b.name}</a>${badge(b)}</div>${when(b, today)}</li>`;
const back = (href: string, label: string) => `<a class="back" href="${href}">${label}</a>`;

export function render(screen: Screen, state: State, id = '', picked = ''): string {
  if (screen === 'list' || screen === 'cancelled') {
    const past = screen === 'cancelled';
    const rows = state.bookings.filter((b) => (b.status === '취소') === past);
    return `${past ? back('#/', '예약 내역') : ''}<h1 tabindex="-1">${past ? '취소 내역' : '예약 내역'}</h1>${
      rows.length ? `<ul class="cards">${rows.map((b) => row(b, state.today)).join('')}</ul>` : `<p class="hint">${past ? '취소한 예약이 없어요.' : '다가오는 예약이 없어요.'}</p>`
    }${past ? '' : '<a class="more" href="#/cancelled">취소 내역 보기</a>'}`;
  }

  const b = state.bookings.find((booking) => booking.id === id)!;
  const expected = refundFor(b.deposit, b.useDate, state.today);

  if (screen === 'detail') {
    return `${b.status === '취소' ? back('#/cancelled', '취소 내역') : back('#/', '예약 내역')}<h1 tabindex="-1">예약 상세</h1><div class="card" data-testid="detail">
      <div class="row"><strong>${b.name}</strong>${badge(b)}</div>${when(b, state.today)}
      ${b.reason ? `<p data-testid="reason">취소 사유 <b>${b.reason}</b></p>` : ''}
      <dl class="money"><div><dt>이용 금액</dt><dd>${won(b.price)}</dd></div>
      <div><dt>먼저 낸 예약금</dt><dd data-testid="deposit">${won(b.deposit)}</dd></div>
      ${b.refund === undefined ? '' : `<div class="refund"><dt>환불 금액</dt><dd data-testid="refund">${won(b.refund)}</dd></div>`}</dl>
      ${b.status === '확정' ? `<a class="btn" href="#/${b.id}/guide">예약 취소</a>` : '<p class="hint">취소한 예약은 되돌릴 수 없어요.</p>'}</div>`;
  }
  if (screen === 'guide') {
    return `${back(`#/${b.id}`, '예약 상세')}<h1 tabindex="-1">취소 안내</h1><div class="card">${summary(b, state)}
      <dl class="money" data-testid="guide"><div><dt>먼저 낸 예약금</dt><dd>${won(b.deposit)}</dd></div>
      <div><dt>취소 수수료</dt><dd data-testid="fee">${won(b.deposit - expected)}</dd></div>
      <div><dt>환불 예정 금액</dt><dd data-testid="expected-refund">${won(expected)}</dd></div></dl>
      <p class="hint">이용 3일 전까지는 예약금 전액, 그 뒤에는 절반을 돌려줘요.</p>
      <a class="btn main" href="#/${b.id}/reason">계속하기</a></div>`;
  }
  if (screen === 'reason') {
    return `${back(`#/${b.id}/guide`, '취소 안내')}<h1 tabindex="-1">취소 사유</h1><form class="card" id="reason" novalidate>
      <fieldset><legend>왜 취소하시나요?</legend>${REASONS.map(
        (r) => `<label><input type="radio" name="reason" value="${r}"${r === picked ? ' checked' : ''}><span>${r}</span></label>`,
      ).join('')}</fieldset><p class="error" role="alert" id="reason-error"></p><button class="btn main">계속하기</button></form>`;
  }
  return `${back(`#/${b.id}/reason`, '취소 사유')}<h1 tabindex="-1">정말 취소할까요?</h1><div class="card">${summary(b, state)}
    <p class="money">환불 예정 금액 <b data-testid="expected-refund">${won(expected)}</b></p>
    <p class="hint">취소하면 되돌릴 수 없어요.</p><button class="btn danger" type="button" id="cancel">취소하기</button></div>`;
}
