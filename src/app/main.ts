import '../base.css';
import './app.css';
import { cancelBooking, initialState, load, save } from './store.ts';
import { render, type Screen } from './views.ts';

const main = document.querySelector('main')!;
let state = load();
/** 예약마다 고른 취소 사유. 이 화면을 떠나면 지워진다. */
const reasons = new Map<string, string>();

/** 주소가 화면을 정한다: #/ 내역, #/cancelled 취소 내역, #/3 상세, #/3/guide 안내, #/3/reason 사유, #/3/confirm 최종 확인 */
function route(): { screen: Screen; id: string } {
  const [, id = '', step = ''] = location.hash.split('/');
  if (id === 'cancelled') return { screen: 'cancelled', id: '' };
  const booking = state.bookings.find((b) => b.id === id);
  if (!booking) return { screen: 'list', id: '' };
  // 이미 취소한 예약은 뒤로 가기로도 취소 과정에 다시 들어갈 수 없다.
  if (booking.status !== '확정' || !['guide', 'reason', 'confirm'].includes(step)) return { screen: 'detail', id };
  // 사유를 고르지 않으면 마지막 확인으로 건너뛸 수 없다.
  if (step === 'confirm' && !reasons.has(id)) return { screen: 'reason', id };
  return { screen: step as Screen, id };
}

function draw(focus = true): void {
  const { screen, id } = route();
  main.innerHTML = render(screen, state, id, reasons.get(id));
  main.dataset.screen = screen;
  const heading = main.querySelector('h1')!;
  document.title = `${heading.textContent} · 하루예약 작은 화면`;
  if (focus) heading.focus();

  document.getElementById('reason')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const reason = new FormData(event.currentTarget as HTMLFormElement).get('reason');
    if (!reason) {
      document.getElementById('reason-error')!.textContent = '취소 사유를 골라 주세요.';
      return;
    }
    reasons.set(id, String(reason));
    location.hash = `#/${id}/confirm`;
  });
  document.getElementById('cancel')?.addEventListener('click', () => {
    state = cancelBooking(state, id, reasons.get(id)!);
    save(state);
    // 취소한 예약은 예약 내역에서 빠지고 취소 내역으로 옮겨진다.
    location.hash = '#/cancelled';
  });
}

document.getElementById('reset')!.addEventListener('click', () => {
  state = initialState();
  save(state);
  reasons.clear();
  if (location.hash === '#/' || !location.hash) draw();
  else location.hash = '#/';
});
addEventListener('hashchange', () => draw());
draw(false);
