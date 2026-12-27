# 하루예약: 예약 스토어 QA 자동화 데모

[![QA E2E](https://github.com/agagtmdtlr/booking-qa-demo/actions/workflows/qa.yml/badge.svg?event=workflow_run)](https://github.com/agagtmdtlr/booking-qa-demo/actions/workflows/qa.yml?query=event%3Aworkflow_run)

가상 예약 스토어를 직접 만들고, 자동 검증과 수동 검증을 모두 다룬 SW QA 포트폴리오입니다.

- **자동 검증**: 예약·결제·검색·안정성을 다루는 **TC 18건(테스트 23개)이 배포 때마다 핵심 흐름 전체를 지키는 회귀 테스트 스위트**입니다. 의도적 결함 3건을 스위치로 켜면 CI가 잡아내 GitHub Issues에 라벨(`severity:*`, `priority:*`, `area:*`)과 구조화된 본문으로 등록합니다.
- **수동 검증**: 테스트하다 이슈를 찾으면 `?qa=1` **이슈 제보** 패널이 재현 스텝·사전조건·로그·버전이 채워진 GitHub 이슈를 바로 열어 줍니다.

| 바로 가기 | 주소 |
| --- | --- |
| 정상 모드 체험 | https://agagtmdtlr.github.io/booking-qa-demo/ |
| 결함 모드 체험 | https://agagtmdtlr.github.io/booking-qa-demo/?bug=1,2,3 |
| 이슈 제보 패널 체험 | https://agagtmdtlr.github.io/booking-qa-demo/?qa=1 |
| 등록된 결함 (GitHub Issues) | https://github.com/agagtmdtlr/booking-qa-demo/issues |
| 결함 리포트 | [docs/BUG_REPORTS.md](docs/BUG_REPORTS.md) |

체험 계정은 `demo@example.com` / `demo1234`입니다. 실제 예약과 결제는 없고, 데이터는 방문자의 브라우저에만 남습니다.

![상품 목록 화면](docs/images/list.png)

## 동작 흐름

```mermaid
flowchart LR
  A[main에 푸시] --> B[GitHub Pages 배포]
  B --> C[Playwright 정상 모드 회귀 검증<br/>TC 18건 · 테스트 23개]
  D[수동 실행<br/>bug_mode=1,2,3] --> E[Playwright 결함 모드 검증]
  C -- 실패 시 --> F[report-to-github.mjs]
  E -- 실패 --> F
  F --> G[GitHub Issues<br/>bug · qa-auto · tc-XX<br/>severity:* · priority:* · area:*]
  G -- 같은 TC가 다시 실패 --> H[열린 이슈에 재실패 코멘트]
  I[수동 검증<br/>?qa=1 이슈 제보 패널] --> J["내용이 채워진 GitHub 이슈<br/>QA-MANUAL"] --> K["라벨 자동 분류<br/>severity · priority · area"]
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
| TC-11 | 쿠폰 계산 | (단가 × 인원) - 할인액 | [e2e/pricing](tests/e2e/pricing.spec.ts), [api/bookings](tests/api/bookings.spec.ts) | BUG-02 |
| TC-12 | 쿠폰 예외 | 할인 없음, 사유 안내 | [e2e/pricing](tests/e2e/pricing.spec.ts) | |
| TC-13 | 예약 취소 | 취소 상태, 환불 금액, 정원 복구 | [e2e/booking](tests/e2e/booking.spec.ts), [api/bookings](tests/api/bookings.spec.ts) | |
| TC-14 | 재취소 | 409, 정원 중복 복구 없음 | [api/bookings](tests/api/bookings.spec.ts) | |
| TC-15 | 안정성 | 모바일·데스크톱에서 콘솔 에러, 404, 가로 스크롤 0건 | [e2e/stability](tests/e2e/stability.spec.ts) | |
| TC-16 | 이슈 제보 패널 | ?qa=1에서만 표시, 화면 이동에도 유지 | [e2e/qa-panel](tests/e2e/qa-panel.spec.ts) | |
| TC-17 | 자동 기록 | 스텝·사전조건·로그 기록, 비밀번호·이메일·토큰 제외 | [e2e/qa-panel](tests/e2e/qa-panel.spec.ts) | |
| TC-18 | 이슈 만들기 | 필수 항목 확인, 모든 항목 포함, 주소 길이 제한 | [e2e/qa-panel](tests/e2e/qa-panel.spec.ts) | |

TC 18건은 테스트 23개로 구현했습니다. 화면과 API를 따로 확인하는 TC가 4건, 화면 크기 두 가지로 도는 TC가 1건입니다.
**정상 모드에서는 배포할 때마다 이 23개가 전부 통과해야 배포가 안전하다고 볼 수 있고**, 결함 모드 `1,2,3`에서는 TC-07, TC-09, TC-11의 테스트 5개가 실패하고 나머지 18개는 통과합니다.

## 테스트 코드 구조

화면이 바뀌면 고칠 곳이 한 군데가 되도록, 화면 조작을 기능별 모듈로 나누고 무엇을 확인하는지는 테스트에 남겼습니다.

| 기능 | 모듈 | 맡는 조작 | 쓰는 테스트 |
| --- | --- | --- | --- |
| 로그인 | [`features/auth.ts`](tests/features/auth.ts) | 로그인 화면 열기, 계정 입력, 사용자명 | [e2e/auth](tests/e2e/auth.spec.ts) |
| 탐색 | [`features/search.ts`](tests/features/search.ts) | 카테고리 필터, 검색, 정렬 | [e2e/search](tests/e2e/search.spec.ts) |
| 예약 | [`features/booking.ts`](tests/features/booking.ts) | 날짜·시간·인원 선택, 예약, 내역, 취소 | [e2e/booking](tests/e2e/booking.spec.ts) |
| 금액 | [`features/pricing.ts`](tests/features/pricing.ts) | 쿠폰 적용, 소계·할인·총액 | [e2e/pricing](tests/e2e/pricing.spec.ts) |
| 이슈 제보 | [`features/qa-panel.ts`](tests/features/qa-panel.ts) | `?qa=1` 패널 열기, 입력, 로그 받기 | [e2e/qa-panel](tests/e2e/qa-panel.spec.ts) |

- **모듈에는 조작만**: 요소 찾기, 클릭·입력, 화면이 준비될 때까지 기다리기를 둡니다. 기대 결과(`expect`)는 테스트에만 있어, 테스트만 읽어도 무엇을 검증하는지 알 수 있습니다.
- **준비는 fixture로**: [`helpers/fixtures.ts`](tests/helpers/fixtures.ts)가 모듈을 만들어 넘기고 로그인도 맡습니다. 로그인이 필요한 화면 테스트는 `test.use({ signedInAs: USER })` 한 줄을, API 테스트는 `memberApi`를 씁니다. 테스트마다 새로 로그인하므로 앞 테스트의 결과에 기대지 않습니다.
- **예약과 금액은 따로**: 같은 화면에 있지만 바뀌는 이유가 다릅니다. 정원 규칙이 바뀌면 예약을, 할인 규칙이 바뀌면 금액을 고칩니다. 이슈 라벨 `area:booking`, `area:pricing`과도 나뉘는 기준이 같습니다.
- **결제 모듈은 없음**: 이 스토어에는 결제 단계가 없습니다. 결제할 금액이 정해지는 곳까지를 금액 모듈이 다룹니다.

## 이슈 분류·우선순위 기준

자동 리포트는 `scripts/report-to-github.mjs`의 `TC_META`를 보고 라벨과 본문을 만듭니다.

| 구분 | 묻는 질문 | 값 | 이 데모의 예 |
| --- | --- | --- | --- |
| **심각도** (`severity:*`) | 문제가 일어나면 무엇이 얼마나 상하나 | `critical` 매출·데이터 정합성 손상 또는 핵심 흐름 완전 차단 / `major` 주요 기능 오동작 또는 사용자 혼란 유발 / `minor` 경미한 UI·문구·비핵심 문제 | BUG-01 오버부킹 `severity:critical` · BUG-03 필터 풀림 `severity:major` · TC-15 favicon 요청 실패(오탐) `severity:minor` |
| **우선순위** (`priority:*`) | 언제까지 고쳐야 하나 | `P0` 즉시 수정 필요(릴리즈 차단) / `P1` 다음 배포 전 수정 필요 / `P2` 일정 여유 시 개선 | BUG-01·BUG-02 금전·데이터 손상 `priority:P0` · BUG-03 사용자 혼란 `priority:P1` |
| **영역** (`area:*`) | 어디를 고쳐야 하나 | `area:booking` 예약 생성·정원·취소 / `area:pricing` 쿠폰·할인·결제 금액 / `area:search` 검색·필터·정렬 / `area:stability` 콘솔 에러·404·반응형 안정성 | BUG-01 `area:booking` · BUG-02 `area:pricing` · BUG-03 `area:search` |

| 결함 | 심각도 | 우선순위 | 영역 | 산정 이유 |
| --- | --- | --- | --- | --- |
| BUG-01 정원을 넘겨도 예약이 확정됨 | Critical | P0 | `area:booking` | 오버부킹으로 현장 수용 불가 · 예약 데이터 정합성 훼손 |
| BUG-02 2명 이상이면 쿠폰 할인 중복 계산 | Critical | P0 | `area:pricing` | 금전 손실 · 화면·API 공용 `pricing.ts` 오류라 일치 비교만으로는 탐지 불가 |
| BUG-03 검색하면 카테고리 필터가 풀림 | Major | P1 | `area:search` | 예약은 가능하나 조건과 다른 상품이 섞여 노출 |

같은 TC의 열린 이슈가 있으면 새 이슈 대신 코멘트로 재실패를 기록합니다. 이슈 본문 예시는 [#1](https://github.com/agagtmdtlr/booking-qa-demo/issues/1), [#2](https://github.com/agagtmdtlr/booking-qa-demo/issues/2), [#3](https://github.com/agagtmdtlr/booking-qa-demo/issues/3)에서 볼 수 있습니다.

## 수동 검증과 이슈 제보

테스트 케이스 밖의 시나리오를 탐색하다 이슈를 찾으면, 그때까지의 조작과 상태를 다시 떠올려 적기 어렵습니다.
주소에 `?qa=1`을 붙이면 이 기록을 대신하는 **이슈 제보** 패널이 켜집니다.

| 항목 | 채우는 방법 | 내용 |
| --- | --- | --- |
| 제목, 기대 결과, 실제 결과 | 직접 | 제목에는 `[QA-MANUAL]`이 붙습니다 |
| 심각도, 우선순위, 영역, 재현 빈도 | 선택 | Critical·Major·Minor, P0·P1·P2, 예약·금액·검색·안정성, 항상·가끔·한 번 |
| 사전조건 | 자동 | 앱 버전(커밋, 빌드 시각), 화면 주소, 결함 모드, 로그인, 예약 전 잔여 정원, 브라우저, 화면 크기 |
| 재현 스텝 | 자동, 수정 가능 | 클릭, 입력, 화면 이동 순서 |
| 로그 | 자동 | API 요청과 응답, 콘솔 오류 |

**GitHub 이슈로 열기**를 누르면 내용이 채워진 GitHub 이슈 작성 화면이 열립니다. 이슈를 올리면 `manual-issue.yml`이 본문을 읽어 `qa-manual`과 심각도·우선순위·영역 라벨을 붙이므로, 자동 등록 이슈와 같은 기준으로 모아 볼 수 있습니다.

- 비밀번호, 이메일, 로그인 토큰은 기록하지 않습니다.
- 기록은 이 탭에만 있고, 이슈를 올리기 전에는 어디로도 보내지 않습니다.
- GitHub 주소 길이 제한을 넘으면 로그부터 줄입니다. 전체 기록은 **로그 파일 받기**로 첨부합니다.

## 이 데모의 한계와 실무 확장 계획

1. **Service Worker 모킹의 한계** — `/api/*`는 Service Worker가 응답하므로 실제 서버가 아니다. 동시 요청 경합(동시 예약으로 정원 경쟁), 네트워크 지연·타임아웃, 500 에러, DB 트랜잭션 롤백은 재현하지 못하며 부하·성능 테스트(k6 등)도 없다. 실무에서는 실제 API 서버를 대상으로 동시성·장애 주입·성능 시나리오를 별도 계층으로 추가해야 한다.
2. **단일 브라우저(Chromium)·뷰포트 중심** — 지금은 Chromium의 두 뷰포트(390×844, 1280×720)만 돈다. Safari(WebKit)·Firefox, 실제 모바일 기기(브라우저스택/실기기 클라우드)로의 확장이 필요하다.
3. **`retries: 0`의 양날의 검** — 데모에서는 재시도로 결함이 가려지지 않게 할 일부러 재시도를 끄었다. 실무에서는 플래키(flake)와 실제 결함을 구분하는 격리 정책, 실패 시 재시도·`trace`/영상 보존, 주기적 플래키 리포트가 함께 필요하다.
4. **의도적 결함 스위치(`?bug=`)와 실제 회귀 결함의 차이** — 여기서 잡는 결함은 스위치로 켠 계획된 결함이라 통제된 시나리오다. 실제 회귀 결함은 예고 없이 다른 경로로 나타나고, 기대 문구를 하드코딩한 단언은 UI 문구 변경에 취약해 오탐(False Positive)이 날 수 있다. 문구는 역할(`role`)/상태 속성·데이터 계약 기준으로 단언하고, `TC-15`의 favicon 요청 실패처럼 환경·타이밍 오탐(예: 화면 이동 중 `net::ERR_ABORTED`)을 구분해 거르는 보정을 계속 넣어야 한다.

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
GitHub에서는 **Actions > QA E2E (Playwright → GitHub Issues) > Run workflow**에서 실행합니다. `base_url`에 `local`을 넣으면 배포 없이 검증합니다.

## 설계에서 고른 것

- **서버 없는 REST API**: GitHub Pages는 서버를 돌릴 수 없어 Service Worker가 `/api/*` 요청에 응답합니다. 상태 코드와 JSON이 실제 네트워크 응답으로 오가서 개발자 도구와 Playwright Trace에서 그대로 볼 수 있습니다.
- **API 테스트**: 같은 이유로 브라우저 안에서 `fetch`로 호출합니다. 화면의 입력 제한을 건너뛴 요청도 API가 막는지 확인합니다.
- **격리**: 데이터가 브라우저 컨텍스트마다 따로 있어 테스트끼리 영향을 주지 않고 동시에 돕니다.
- **재시도 없음**: 재시도로 결함이 가려지지 않게 `retries: 0`으로 두었습니다.
- **경계값 고정**: 모든 상품의 내일 11:00은 잔여 1명, 14:00은 마감입니다. 언제 열어도 같은 조건을 재현할 수 있습니다.
- **배포 후 검증**: 푸시 직후가 아니라 배포가 끝난 뒤에 테스트가 시작되어 이전 버전을 검증하는 일이 없습니다.
- **실패 리포트는 GitHub Issues 단일 흐름**: `scripts/report-to-github.mjs`가 Playwright JSON에서 실패 TC를 뽑아 라벨·분류·본문을 만들고, 같은 TC의 열린 이슈가 있으면 코멘트로 재실패를 남깁니다. 공개 저장소라 면접관이 로그인 없이 결과를 볼 수 있습니다.

## 폴더

```text
app/       예약 스토어 (React, Vite) · src/server 가 REST API
tests/     e2e 화면 테스트 · api API 테스트 · features 기능별 모듈 · helpers fixture와 데이터
scripts/   report-to-github.mjs 실패 등록 · label-manual-issue.mjs 제보 라벨 · serve-pages.mjs 로컬 서버
docs/      요구사항과 TC · 설정 가이드 · 결함 리포트
.github/   workflows(deploy.yml, qa.yml, manual-issue.yml) · ISSUE_TEMPLATE(qa-manual.yml)
```

GitHub Issues 연동과 증빙 수집 순서는 [설정 가이드](docs/README_SETUP.md)에 있습니다.
