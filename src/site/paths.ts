import { daysBetween } from '../app/date.ts';
import { cancelBooking, initialState, type State } from '../app/store.ts';
import { REASONS, won, type Screen } from '../app/views.ts';

export type Status = '신청' | '확인중' | '확정' | '이용완료' | '노쇼' | '취소';
export type PathId = 'cancel' | 'book' | 'wait' | 'undo' | 'approve' | 'done' | 'noshow';
/** 사양 문장의 근거. 앱에서 직접 확인하면 app으로 바꾸고 docs/ANALYSIS.md에 날짜와 앱 버전을 적는다. */
export type Basis = 'app' | 'public' | 'demo' | 'ask';

export interface Path {
  from: Status;
  to: Status;
  /** 연결선에 적는 말 */
  label: string[];
  tag: string;
  ok?: string;
  ng?: string;
  ask?: string[];
  specs: [string, Basis][];
}

export const PATHS: Record<PathId, Path> = {
  cancel: {
    from: '확정', to: '취소', label: ['3일 전까지 전액', '그 뒤 절반'], tag: 'TC-21~23',
    specs: [
      ['취소하기 전에 수수료와 환불 금액을 보여 준다', 'public'],
      ['사유를 고르고 마지막에 한 번 더 확인한다', 'public'],
      ['취소한 예약은 따로 모으고, 취소한 날짜를 보여 준다', 'app'],
      ['취소한 예약은 되돌릴 수 없다', 'public'],
      ['환불은 먼저 낸 예약금을 기준으로 하고, 상세에 사유와 함께 보여 준다', 'app'],
      ['3일 전까지 예약금 전액, 그 뒤 절반을 환불한다', 'demo'],
    ],
  },
  book: {
    from: '신청', to: '확정', label: ['바로 확정되는 상품'], tag: '다음 단계',
    ok: '확정으로 접수되고 빈자리가 인원만큼 줄어요', ng: '확정됐는데 빈자리가 그대로예요. 정원보다 많은 예약이 들어와요',
    specs: [['신청하면 바로 확정되고 자리가 줄어든다', 'public']],
  },
  wait: {
    from: '신청', to: '확인중', label: ['가게 확인이 필요'], tag: '다음 단계',
    ok: '확인중으로 접수되고, 아직 확정이 아니라고 알려 줘요', ng: '확정으로 보여 줘요. 손님이 헛걸음해요',
    specs: [['가게가 확인하기 전에는 확정이 아니다', 'public'], ['확인중에는 남은 자리가 줄지 않는다', 'public']],
  },
  undo: {
    from: '확인중', to: '취소', label: ['손님이 신청 취소'], tag: '다음 단계',
    ask: ['확인중에 취소하면 수수료가 있나요?', '결제는 신청할 때 하나요, 확정된 뒤에 하나요?'],
    specs: [['확인중에 취소할 때의 수수료', 'ask']],
  },
  approve: {
    from: '확인중', to: '확정', label: ['가게가 승인'], tag: '다음 단계',
    ask: ['승인되면 손님에게 어떤 알림이 오나요?', '승인 전에 자리가 다 차면 어떻게 되나요?'],
    specs: [['가게가 승인하면 확정으로 바뀐다', 'public']],
  },
  done: {
    from: '확정', to: '이용완료', label: ['방문 완료'], tag: '다음 단계',
    ask: ['가게가 눌러야 이용완료로 바뀌나요, 시간이 지나면 바뀌나요?', '이용완료 뒤에 취소 버튼이 사라지나요?'],
    specs: [['이용한 예약의 상세에 이용완료라고 보인다', 'app'], ['방문한 뒤 이용완료로 바뀐다', 'public']],
  },
  noshow: {
    from: '확정', to: '노쇼', label: ['방문 안 함'], tag: '다음 단계',
    ask: ['예약 내역에 노쇼라고 보이나요?', '노쇼일 때 환불 금액이 보이나요?'],
    specs: [['방문하지 않으면 가게가 노쇼로 처리한다', 'public']],
  },
};

export interface Step {
  name: string;
  action: string;
  expect: string;
  caption: string;
  status: Status;
  screen: Screen;
  state: State;
  picked?: string;
  /** 이 단계에서 눈여겨볼 곳 */
  mark: string;
}

export interface Scenario {
  id: string;
  tc: string;
  bookingId: string;
  title: string;
  /** 사전 조건: 이 상태를 갖춘 뒤에 1단계를 시작한다. */
  given: [string, string][];
  ok: string;
  ng: string;
  steps: Step[];
}

export const DAYS = [4, 3, 2] as const;
/** 사양이 정한 환불 금액. 예약금 10,000원이 기준이다. 앱의 계산을 가져다 쓰면 앱이 틀릴 때 기준도 같이 틀리므로 따로 적는다. */
export const SPEC_REFUND = { 4: 10_000, 3: 10_000, 2: 5_000 } as const;
/** 사전 조건을 바꾸면 결과가 달라질 수 있지만 이번에는 보지 않는 것 */
export const NOT_COVERED = '비로그인, 실제 휴대폰, 아이폰의 사파리는 이번에 보지 않아요.';
export const DAY_REASON = '규칙이 바뀌는 날의 하루 앞, 그날, 하루 뒤를 골랐어요. 하루만 잘못 세도 이 세 날 중 하나가 틀려요.';

/** 확정된 예약을 며칠 전에 취소하는 시나리오. 화면은 앱과 같은 상태에서 그린다. */
export function cancelScenario(days: (typeof DAYS)[number]): Scenario {
  const state = initialState();
  const booking = state.bookings.find((b) => daysBetween(state.today, b.useDate) === days)!;
  const refund = SPEC_REFUND[days];
  const fee = booking.deposit - refund;
  const cancelled = cancelBooking(state, booking.id, REASONS[0]);
  const before = { state, status: '확정' as const };
  return {
    ...{ 4: { id: 'SC-02', tc: 'TC-23' }, 3: { id: 'SC-01', tc: 'TC-21' }, 2: { id: 'SC-03', tc: 'TC-22' } }[days],
    bookingId: booking.id,
    title: `확정된 예약을 ${days}일 전에 취소`,
    given: [
      ['로그인', '로그인한 손님. 작은 화면에는 로그인이 없어서 로그인한 상태로 시작해요'],
      ['기기', '휴대폰 크기의 웹. 크롬이 Pixel 7을 흉내 내요'],
      ['예약', `${days}일 뒤 ${booking.time}, ${booking.party}명, ${won(booking.price)}짜리. 예약금 ${won(booking.deposit)}을 먼저 냈고 상태는 확정`],
      ['날짜 기준', '한국 시간의 오늘'],
      ['시작 화면', '예약 내역. 테스트마다 처음 상태로 되돌려요'],
    ],
    ok: fee ? `예약금의 절반인 ${won(refund)}을 돌려줘요` : `예약금 ${won(refund)}을 모두 돌려줘요`,
    ng: fee
      ? `${won(booking.deposit)}을 모두 돌려줘요. 업체가 받을 수수료가 사라져요`
      : `${won(booking.deposit / 2)}만 돌려줘요. 손님이 절반을 잃어요`,
    steps: [
      { ...before, name: '예약 내역', screen: 'list', mark: '.badge', action: '예약 내역을 연다', expect: '예약 이름, 날짜, 상태 확정이 보인다', caption: '다가오는 예약이 확정으로 보여요' },
      { ...before, name: '예약 상세', screen: 'detail', mark: '.btn', action: '그 예약을 누른다', expect: `누른 예약의 상세와 예약금 ${won(booking.deposit)}이 보인다`, caption: '예약금과 취소 버튼이 나타나요' },
      { ...before, name: '취소 안내', screen: 'guide', mark: 'dl', action: '예약 취소를 누른다', expect: `수수료 ${won(fee)}, 환불 예정 ${won(refund)}을 먼저 알려 준다`, caption: '수수료와 환불 금액이 나와요. 상태는 아직 확정이에요' },
      { ...before, name: '취소 사유', screen: 'reason', picked: REASONS[0], mark: 'label', action: '계속하기를 누르고 사유를 고른다', expect: '사유를 골라야 다음으로 넘어간다', caption: '사유를 하나 골라요' },
      { ...before, name: '최종 확인', screen: 'confirm', mark: '.btn', action: '계속하기를 누른다', expect: '앞의 안내와 같은 금액이 보이고, 상태는 그대로다', caption: '여기까지는 아직 취소되지 않았어요' },
      { name: '취소 내역', screen: 'cancelled', state: cancelled, status: '취소', mark: '.badge, .cancelled-on', action: '취소하기를 누른다', expect: '예약 내역에서 빠지고, 상태 취소와 취소한 날짜가 보인다', caption: '취소 내역으로 옮겨지고 취소한 날짜가 남아요' },
      { name: '취소한 예약 상세', screen: 'detail', state: cancelled, status: '취소', mark: '.refund, [data-testid="reason"]', action: '취소한 예약을 누른다', expect: `취소 사유와 환불 금액 ${won(refund)}이 보이고, 다시 취소할 수 없다`, caption: '고른 사유와 환불 금액이 나와요' },
    ],
  };
}
