# 스크립트 쓰는 방법

TC-21~23은 [`tests/scenarios/cancel.spec.ts`](../tests/scenarios/cancel.spec.ts)에 있다. 단계와 기대 결과는 [ANALYSIS.md](ANALYSIS.md)의 시나리오를 따른다.

1. 새 TC는 `test.fixme(`로 자리를 먼저 만들고, 다 쓰면 `test(`로 바꾼다. 바꾸기 전에는 건너뛰고, 첫 화면에는 "직접 작성 예정"으로 보인다.
2. 첫 줄의 가져오기를 필요한 만큼 늘린다.

   ```ts
   import { expect, test } from '../helpers/booking.ts';
   import { DEPOSIT, dayAfter, won } from '../helpers/data.ts';
   ```

3. 번호가 붙은 주석 아래에 그 단계의 조작과 확인을 적는다. 첫 화면이 이 번호로 단계와 코드를 잇는다.
4. `npm test`로 돌린다.

## 쓸 수 있는 조작

| 단계 | 조작 | 확인할 수 있는 곳 |
| --- | --- | --- |
| 1. 예약 내역 | `await booking.openHistory()` | `booking.row(dayAfter(3))`, `booking.status(row)` |
| 2. 예약 상세 | `await booking.openDetail(row)` | `booking.detail`, `booking.status(booking.detail)` |
| 3. 취소 안내 | `await booking.askCancel()` | `booking.fee`, `booking.expectedRefund` |
| 4. 취소 사유 | `await booking.next()`, `await booking.chooseReason('일정이 바뀌었어요')` | `booking.reasonError` |
| 5. 최종 확인 | `await booking.next()` | `booking.title`, `booking.expectedRefund` |
| 6. 취소 내역 | `await booking.confirmCancel()` | `booking.status(row)`, `booking.cancelledOn(row)` |
| 7. 취소한 예약 상세 | `await booking.openDetail(row)` | `booking.reason(booking.detail)`, `booking.refund(booking.detail)` |

- 사전 조건은 따로 만들지 않아도 된다. 휴대폰 크기(Pixel 7)와 한국 시간은 `playwright.config.ts`가 맞추고, 로그인은 이 화면에 없다.
- 화면에는 이용일이 2일, 3일, 4일 뒤인 예약이 하나씩 확정으로 준비되어 있고, 모두 예약금 10,000원을 먼저 냈다. 테스트마다 처음 상태에서 시작한다.
- 취소한 날짜는 `monthDay(dayAfter(0))`으로 적는다. 오늘이 1월 1일이면 `1월 1일`이 된다.
- `booking.refund(booking.detail)`은 `10,000원`처럼 금액만 담고 있다.
- 기대값은 앱의 계산을 가져오지 않고 사양을 보고 직접 적는다. 앱이 틀리면 테스트도 같이 틀리지 않게 하려는 것이다.
