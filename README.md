# 하루예약: 예약 스토어 QA 자동화 데모

[![QA E2E](https://github.com/agagtmdtlr/booking-qa-demo/actions/workflows/qa.yml/badge.svg?event=workflow_run)](https://github.com/agagtmdtlr/booking-qa-demo/actions/workflows/qa.yml?query=event%3Aworkflow_run)

가상 예약 스토어를 직접 만들고, 테스트 케이스 15건을 Playwright로 자동화한 SW QA 포트폴리오입니다.
결함 3건을 스위치로 켜면 CI가 잡아내고, Jira Cloud와 GitHub Issues에 스스로 등록합니다.

| 바로 가기 | 주소 |
| --- | --- |
| 정상 모드 체험 | https://agagtmdtlr.github.io/booking-qa-demo/ |
| 결함 모드 체험 | https://agagtmdtlr.github.io/booking-qa-demo/?bug=1,2,3 |
| 자동 등록된 결함 | https://github.com/agagtmdtlr/booking-qa-demo/issues |
| 결함 리포트 | [docs/BUG_REPORTS.md](docs/BUG_REPORTS.md) |

체험 계정은 `demo@example.com` / `demo1234`입니다. 실제 예약과 결제는 없고, 데이터는 방문자의 브라우저에만 남습니다.

![상품 목록 화면](docs/images/list.png)

## 동작 흐름

```mermaid
flowchart LR
  A[main에 푸시] --> B[GitHub Pages 배포]
  B --> C[Playwright 정상 모드 검증]
  D[수동 실행<br/>bug_mode=1,2,3] --> E[Playwright 결함 모드 검증]
  C -- 실패 시 --> F[report-to-jira.mjs]
  E -- 실패 --> F
  F --> G[Jira Cloud 이슈·코멘트·스크린샷]
  F --> H[GitHub Issues]
```

## 추적성 표

| TC | 요구사항 | 기대 결과 | 자동화 코드 | 잡아내는 결함 |
| --- | --- | --- | --- | --- |
| TC-01 | 로그인 | 메인으로 이동, 사용자명 표시 | [e2e/auth](tests/e2e/auth.spec.ts) | |
| TC-02 | 로그인 | 잘못된 비밀번호 안내, 세션 없음 | [e2e/auth](tests/e2e/auth.spec.ts) | |
| TC-03 | 접근 권한 | 비로그인은 로그인 화면으로, API는 401 | [e2e/auth](tests/e2e/auth.spec.ts), [api/auth](tests/api/auth.spec.ts) | |
| TC-04 | 필터 | 고른 카테고리만 노출 | [e2e/search](tests/e2e/search.spec.ts) | |
| TC-05 | 검색·정렬 | 검색어 포함 상품만 가격 오름차순 | [e2e/search](tests/e2e/search.spec.ts) | |
| TC-06 | 검색 | 결과가 없다는 안내, 에러 없음 | [e2e/search](tests/e2e/search.spec.ts) | |
| TC-07 | 필터+검색 | 두 조건을 동시에 적용 | [e2e/search](tests/e2e/search.spec.ts) | BUG-03 |
| TC-08 | 예약 | 완료 안내, 정원 1 감소, 내역 반영 | [e2e/booking](tests/e2e/booking.spec.ts) | |
| TC-09 | 정원 경계값 | 화면 차단, API 409 | [e2e/booking](tests/e2e/booking.spec.ts), [api/bookings](tests/api/bookings.spec.ts) | BUG-01 |
| TC-10 | 입력 경계값 | 0명과 과거 날짜 차단 | [e2e/booking](tests/e2e/booking.spec.ts) | |
| TC-11 | 쿠폰 계산 | (단가 × 인원) - 할인액 | [e2e/booking](tests/e2e/booking.spec.ts), [api/bookings](tests/api/bookings.spec.ts) | BUG-02 |
| TC-12 | 쿠폰 예외 | 할인 없음, 사유 안내 | [e2e/booking](tests/e2e/booking.spec.ts) | |
| TC-13 | 예약 취소 | 취소 상태, 환불 금액, 정원 복구 | [e2e/booking](tests/e2e/booking.spec.ts), [api/bookings](tests/api/bookings.spec.ts) | |
| TC-14 | 재취소 | 409, 정원 중복 복구 없음 | [api/bookings](tests/api/bookings.spec.ts) | |
| TC-15 | 안정성 | 모바일·데스크톱에서 콘솔 에러, 404, 가로 스크롤 0건 | [e2e/stability](tests/e2e/stability.spec.ts) | |

TC 15건은 테스트 20개로 구현했습니다. 화면과 API를 따로 확인하는 TC가 4건, 화면 크기 두 가지로 도는 TC가 1건입니다.
결함 모드 `1,2,3`에서는 TC-07, TC-09, TC-11의 테스트 5개가 실패하고 나머지 15개는 통과합니다.

## 실행

Node.js 20.19 이상이 필요합니다.

```bash
npm ci
npx playwright install chromium
npm run test:e2e
```

결함 모드로 돌리려면 `BUG_MODE`를 넘깁니다.

```bash
# macOS, Linux
BUG_MODE=1,2,3 npm run test:e2e
```

```powershell
# Windows PowerShell
$env:BUG_MODE='1,2,3'; npm run test:e2e
```

배포된 주소를 검증하려면 `BASE_URL`에 그 주소를 넣습니다. 스토어만 띄우려면 `npm run dev`를 씁니다.
GitHub에서는 **Actions > QA E2E (Playwright → Jira) > Run workflow**에서 실행합니다. `base_url`에 `local`을 넣으면 배포 없이 검증합니다.

## 설계에서 고른 것

- **서버 없는 REST API**: GitHub Pages는 서버를 돌릴 수 없어 Service Worker가 `/api/*` 요청에 응답합니다. 상태 코드와 JSON이 실제 네트워크 응답으로 오가서 개발자 도구와 Playwright Trace에서 그대로 볼 수 있습니다.
- **API 테스트**: 같은 이유로 브라우저 안에서 `fetch`로 호출합니다. 화면의 입력 제한을 건너뛴 요청도 API가 막는지 확인합니다.
- **격리**: 데이터가 브라우저 컨텍스트마다 따로 있어 테스트끼리 영향을 주지 않고 동시에 돕니다.
- **재시도 없음**: 재시도로 결함이 가려지지 않게 `retries: 0`으로 두었습니다.
- **경계값 고정**: 모든 상품의 내일 11:00은 잔여 1명, 14:00은 마감입니다. 언제 열어도 같은 조건을 재현할 수 있습니다.
- **배포 후 검증**: 푸시 직후가 아니라 배포가 끝난 뒤에 테스트가 시작되어 이전 버전을 검증하는 일이 없습니다.

## 폴더

```text
app/       예약 스토어 (React, Vite) · src/server 가 REST API
tests/     e2e 화면 테스트 · api API 테스트 · pages Page Object · helpers
scripts/   report-to-jira.mjs 실패 등록 · serve-pages.mjs 로컬 서버
docs/      요구사항과 TC · 설정 가이드 · 결함 리포트
```

Jira 연동과 증빙 수집 순서는 [설정 가이드](docs/README_SETUP.md)에 있습니다.
