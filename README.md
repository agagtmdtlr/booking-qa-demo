# 하루예약: 예약 스토어 QA 자동화 데모

[![QA E2E](https://github.com/agagtmdtlr/booking-qa-demo/actions/workflows/qa.yml/badge.svg?event=workflow_run)](https://github.com/agagtmdtlr/booking-qa-demo/actions/workflows/qa.yml?query=event%3Aworkflow_run)

**어떤 구조로 보면 이런 이슈를 탐지할 수 있을까?** 이 질문에 제가 고른 방법을 정리하고, 가상 예약 서비스에 적용한 사례와 결과를 첫 화면에서 단계별로 보여 주는 SW QA 포트폴리오입니다. 서비스는 네이버 예약의 공개된 이용 규칙을 참고해 만들었습니다.

> 네이버와 관계없는 비공식 개인 포트폴리오입니다. 규칙만 참고했고 화면, 로고, 문구는 쓰지 않습니다. 예약과 금액은 모두 가상이고, 데이터는 방문자의 브라우저에만 남습니다.

| 바로 가기 | 주소 |
| --- | --- |
| 이슈를 찾는 구조와 적용 결과 | https://agagtmdtlr.github.io/booking-qa-demo/ |
| 슬라이드로 보기 (방향키로 넘기고 PDF로 저장) | https://agagtmdtlr.github.io/booking-qa-demo/slides.html |
| TC별 테스트 코드 | https://agagtmdtlr.github.io/booking-qa-demo/code.html |
| 스토어 v1.0 (결함이 숨은 버전) | https://agagtmdtlr.github.io/booking-qa-demo/v1.0/ |
| 스토어 v1.1 (고친 버전) | https://agagtmdtlr.github.io/booking-qa-demo/v1.1/ |
| 이슈 제보 패널 | https://agagtmdtlr.github.io/booking-qa-demo/v1.0/?qa=1 |
| 사양과 TC, 참고한 규칙의 출처 | [docs/SPEC_AND_TC.md](docs/SPEC_AND_TC.md) |

체험 계정은 `demo@example.com` / `demo1234`입니다.

![스토어의 상품 목록 화면](docs/images/list.png)

## 어떤 구조로 어떤 이슈를 찾나

정답은 아니고, 놓치기 쉬운 이슈를 찾으려고 고른 방법입니다.

| 놓치기 쉬운 이슈 | 찾는 구조 | 적용 사례 | v1.0 결과 |
| --- | --- | --- | --- |
| 한도를 넘는 순간에만 깨진다 | **경계값 분석**: 한도의 앞, 그 값, 뒤를 화면과 서버에서 나란히 시도 | TC-09 잔여 3명에 2, 3, 4명 예약 | 4명은 거절(409)이어야 하는데 예약됨(201) |
| 화면과 서버가 똑같이 틀린다 | **독립 계산**: 둘을 서로 비교하지 않고 사양의 식으로 기대값을 따로 계산. 1명과 2명을 나란히 확인 | TC-11 5,000원 쿠폰의 총액 | 1명은 맞고, 2명은 화면과 서버 모두 85,000원이 아닌 80,000원 |
| 따로는 되는데 함께 쓰면 깨진다 | **조건 조합**: 하나씩 쓴 결과와 함께 쓴 결과를 나란히 비교 | TC-07 카테고리와 검색 | 하나씩은 맞고, 함께 쓰면 1개가 아닌 3개 |

세 가지 모두 그다음은 같습니다.

1. **재현하고 나누기**: 새로 만든 같은 환경에서 두 번 더 돌려 결함, 환경 문제, 확인 필요로 가립니다.
2. **고친 버전에 다시 적용하기**: 같은 TC를 v1.1에 돌려 고쳐졌는지, 다른 곳이 망가지지 않았는지 봅니다.

**이 구조로 탐지하기 어려운 이슈**도 있습니다. 마지막 한 자리에 여러 명이 동시에 예약하는 문제는 실제 서버가 없어 재현할 수 없고, 사양에 적혀 있지 않은 문제는 놓칠 수 있습니다.

설명은 [`qa/spec.json`](qa/spec.json)의 `methods`에 있습니다. 설명에 적은 시도나 기대값이 실제 테스트와 다르면 결과 파일을 만들 때 멈추므로, 화면의 말과 테스트가 어긋나지 않습니다.

### 직접 고른 테스트가 정말 결함을 잡을까

취소 규칙(이용 3일 전까지 전액, 그 뒤 절반)은 확인할 날짜를 직접 골라 테스트했습니다.

- **고른 이유**: 실수는 규칙이 바뀌는 경계에서 나기 쉬워 3일 전과 그 앞뒤인 4일 전, 2일 전을 골랐습니다. 원래는 5일 전과 1일 전만 확인했습니다.
- **증거**: 사본의 코드를 일부러 `days >= 3`에서 `days > 3`으로 바꾸고 같은 테스트를 돌렸습니다. 3일 전(TC-21)만 실패했고, 기대는 45,000원, 실제는 22,500원이었습니다. ([실행 기록](https://github.com/agagtmdtlr/booking-qa-demo/actions/runs/52300556159))
- **작성자**: TC-22(2일 전)와 TC-23(4일 전)은 직접 썼습니다. TC-21(3일 전)은 케이스와 값을 직접 정하고 틀은 AI 에이전트가 만들었습니다. 나머지 TC는 AI 에이전트가 작성했습니다.

기록은 [`qa/cancel-rule.json`](qa/cancel-rule.json)에 있고, 화면에서 펼쳐 보는 코드는 테스트 파일에서 그대로 가져옵니다. PR마다 사본을 다시 만들어 돌리고(`npm run check:cancel-rule`), 기록과 다르면 실패합니다.

## 동작 흐름

```mermaid
flowchart LR
  A[main에 푸시] --> B[빌드<br/>안내 화면 · v1.0 · v1.1]
  B --> C[Playwright<br/>같은 TC로 두 버전 검증]
  C --> D[판정<br/>결함 · 환경 문제 · 확인 필요]
  D --> E[안내 화면에 기록 넣고<br/>GitHub Pages 배포]
  E --> F[배포된 주소에서 다시 검증]
  F -- v1.1에서 결함 --> G[GitHub Issues 자동 등록]
  I["수동 검증<br/>?qa=1 이슈 제보 패널"] --> J["내용이 채워진 GitHub 이슈"] --> K["라벨 자동 분류<br/>severity · priority · area"]
```

첫 화면의 숫자와 판정은 손으로 적지 않고 이 실행 기록(`qa-results/results.json`)에서 읽습니다. 재생되는 화면은 실시간 실행이 아니라, 같은 작업에서 같은 빌드를 자동으로 조작하며 찍은 것입니다.

## 판정 규칙

실패한 테스트는 두 번 더 돌린 뒤 [`scripts/verdict.mjs`](scripts/verdict.mjs)가 가릅니다. 규칙은 어느 TC가 틀려야 하는지 모르고, 실행 기록만 봅니다.

| 판정 | 조건 | 다음에 할 일 |
| --- | --- | --- |
| 통과 | 첫 실행에서 모든 확인이 사양과 같음 | |
| 결함 | 세 번 모두 같은 값으로 사양과 다름 | 근거와 함께 전달 |
| 환경 문제 | 사양과 비교하기 전에 접속이 끊김 | 환경을 고치고 다시 실행 |
| 확인 필요 | 다시 돌리면 통과하거나, 값이 매번 다르거나, 비교하기 전에 멈춤 | 사람이 확인 |

다시 돌려 통과한 테스트를 통과로 세지 않으므로, 재시도가 결함을 가리지 않습니다. 환경 문제와 확인 필요는 평소 실행에 잘 나오지 않아 [단위 테스트](scripts/verdict.test.mjs)로 확인합니다.

v1.0에는 결함 3건을 **일부러 심었습니다**. 코드가 공개라 완전히 숨길 수는 없지만 테스트와 판정에는 정답을 적지 않았고, 판정이 끝난 뒤 정답표([`qa/planted-defects.json`](qa/planted-defects.json))와 비교해 놓치거나 잘못 잡은 것이 없는지 채점합니다. 정답은 [docs/BUG_REPORTS.md](docs/BUG_REPORTS.md)에 있습니다.

## 추적성 표

| TC | 요구사항 | 기대 결과 | 자동화 코드 |
| --- | --- | --- | --- |
| TC-01 | 로그인 | 메인으로 이동, 사용자명 표시 | [e2e/auth](tests/e2e/auth.spec.ts) |
| TC-02 | 로그인 | 잘못된 비밀번호 안내, 세션 없음 | [e2e/auth](tests/e2e/auth.spec.ts) |
| TC-03 | 접근 권한 | 비로그인은 로그인 화면으로, API는 401 | [e2e/auth](tests/e2e/auth.spec.ts), [api/auth](tests/api/auth.spec.ts) |
| TC-04 | 필터 | 고른 카테고리만 노출 | [e2e/search](tests/e2e/search.spec.ts) |
| TC-05 | 검색·정렬 | 검색어 포함 상품만 가격 오름차순 | [e2e/search](tests/e2e/search.spec.ts) |
| TC-06 | 검색 | 결과가 없다는 안내, 에러 없음 | [e2e/search](tests/e2e/search.spec.ts) |
| TC-07 | 필터+검색 | 하나씩 쓰면 그 조건만, 함께 쓰면 두 조건을 모두 적용 | [e2e/search](tests/e2e/search.spec.ts) |
| TC-08 | 예약 | 완료 안내, 정원 1 감소, 내역 반영 | [e2e/booking](tests/e2e/booking.spec.ts) |
| TC-09 | 정원 경계값 | 잔여 3명에 2명과 3명은 예약, 4명은 화면 차단과 API 409 | [e2e/booking](tests/e2e/booking.spec.ts), [api/bookings](tests/api/bookings.spec.ts) |
| TC-10 | 입력 경계값 | 0명과 과거 날짜 차단 | [e2e/booking](tests/e2e/booking.spec.ts) |
| TC-11 | 쿠폰 계산 | 1명과 2명 모두 따로 계산한 (단가 × 인원) - 할인액 | [e2e/pricing](tests/e2e/pricing.spec.ts), [api/bookings](tests/api/bookings.spec.ts) |
| TC-12 | 쿠폰 예외 | 할인 없음, 사유 안내 | [e2e/pricing](tests/e2e/pricing.spec.ts) |
| TC-13 | 예약 취소 | 취소 상태, 환불 금액, 정원 복구 | [e2e/booking](tests/e2e/booking.spec.ts), [api/bookings](tests/api/bookings.spec.ts) |
| TC-14 | 재취소 | 409, 정원 중복 복구 없음 | [api/bookings](tests/api/bookings.spec.ts) |
| TC-15 | 안정성 | 모바일·데스크톱에서 콘솔 에러, 404, 가로 스크롤 0건 | [e2e/stability](tests/e2e/stability.spec.ts) |
| TC-16 | 이슈 제보 패널 | ?qa=1에서만 표시, 화면 이동에도 유지 | [e2e/qa-panel](tests/e2e/qa-panel.spec.ts) |
| TC-17 | 자동 기록 | 스텝·사전조건·로그 기록, 비밀번호·이메일·토큰 제외 | [e2e/qa-panel](tests/e2e/qa-panel.spec.ts) |
| TC-18 | 이슈 만들기 | 필수 항목 확인, 모든 항목 포함, 주소 길이 제한 | [e2e/qa-panel](tests/e2e/qa-panel.spec.ts) |
| TC-19 | 업체 확인 상품 | 확정이 아니라 확인중으로 접수 | [e2e/booking](tests/e2e/booking.spec.ts) |
| TC-20 | 취소 수수료 | 취소 전에 안내한 금액과 취소 뒤 환불 금액이 같음 | [e2e/booking](tests/e2e/booking.spec.ts) |
| TC-21 | 이용 3일 전 취소 | 전액 환불 | [e2e/booking](tests/e2e/booking.spec.ts) |
| TC-22 | 이용 2일 전 취소 | 절반 환불 | [e2e/booking](tests/e2e/booking.spec.ts) |
| TC-23 | 이용 4일 전 취소 | 전액 환불 | [e2e/booking](tests/e2e/booking.spec.ts) |

TC 23건은 테스트 28개로 구현했습니다. 화면과 API를 따로 확인하는 TC가 4건, 화면 크기 두 가지로 도는 TC가 1건입니다. 사양 문장과의 연결은 [docs/SPEC_AND_TC.md](docs/SPEC_AND_TC.md)에 있습니다.

## 테스트 코드 구조

화면이 바뀌면 고칠 곳이 한 군데가 되도록, 화면 조작을 기능별 모듈로 나누고 무엇을 확인하는지는 테스트에 남겼습니다.

| 기능 | 모듈 | 맡는 조작 | 쓰는 테스트 |
| --- | --- | --- | --- |
| 로그인 | [`features/auth.ts`](tests/features/auth.ts) | 로그인 화면 열기, 계정 입력, 사용자명 | [e2e/auth](tests/e2e/auth.spec.ts) |
| 탐색 | [`features/search.ts`](tests/features/search.ts) | 카테고리 필터, 검색, 정렬 | [e2e/search](tests/e2e/search.spec.ts) |
| 예약 | [`features/booking.ts`](tests/features/booking.ts) | 날짜·시간·인원 선택, 예약, 내역, 취소 | [e2e/booking](tests/e2e/booking.spec.ts) |
| 금액 | [`features/pricing.ts`](tests/features/pricing.ts) | 쿠폰 적용, 소계·할인·총액 | [e2e/pricing](tests/e2e/pricing.spec.ts) |
| 이슈 제보 | [`features/qa-panel.ts`](tests/features/qa-panel.ts) | `?qa=1` 패널 열기, 입력, 로그 받기 | [e2e/qa-panel](tests/e2e/qa-panel.spec.ts) |

- **모듈에는 조작만**: 요소 찾기, 클릭·입력, 화면이 준비될 때까지 기다리기를 둡니다. 조작마다 이름을 붙여, 결과 화면에 수행한 동작으로 그대로 나옵니다. 기대 결과(`expect`)는 테스트에만 있어, 테스트만 읽어도 무엇을 검증하는지 알 수 있습니다.
- **준비는 fixture로**: [`helpers/fixtures.ts`](tests/helpers/fixtures.ts)가 모듈을 만들어 넘기고 로그인도 맡습니다. 로그인이 필요한 화면 테스트는 `test.use({ signedInAs: USER })` 한 줄을, API 테스트는 `memberApi`를 씁니다. 테스트마다 새로 로그인하므로 앞 테스트의 결과에 기대지 않습니다.
- **예약과 금액은 따로**: 같은 화면에 있지만 바뀌는 이유가 다릅니다. 정원 규칙이 바뀌면 예약을, 할인 규칙이 바뀌면 금액을 고칩니다. 이슈 라벨 `area:booking`, `area:pricing`과도 나뉘는 기준이 같습니다.
- **결제 모듈은 없음**: 이 스토어에는 결제 단계가 없습니다. 결제할 금액이 정해지는 곳까지를 금액 모듈이 다룹니다.

## 이슈 분류·우선순위 기준

TC마다 심각도, 우선순위, 이유를 사양의 위험도로 미리 정해 [`qa/spec.json`](qa/spec.json)에 두고, 안내 화면과 GitHub 이슈가 함께 씁니다.

| 구분 | 묻는 질문 | 값 |
| --- | --- | --- |
| **심각도** (`severity:*`) | 문제가 일어나면 무엇이 얼마나 상하나 | `critical` 매출·데이터 정합성 손상 또는 핵심 흐름 완전 차단 / `major` 주요 기능 오동작 또는 사용자 혼란 유발 / `minor` 경미한 UI·문구·비핵심 문제 |
| **우선순위** (`priority:*`) | 언제까지 고쳐야 하나 | `P0` 즉시 수정 필요(릴리즈 차단) / `P1` 다음 배포 전 수정 필요 / `P2` 일정 여유 시 개선 |
| **영역** (`area:*`) | 어디를 고쳐야 하나 | `area:booking` 예약 생성·정원·취소 / `area:pricing` 쿠폰·할인·결제 금액 / `area:search` 검색·필터·정렬 / `area:stability` 콘솔 에러·404·반응형 안정성 |

v1.1에서 결함이 나오면 진짜 회귀이므로 GitHub Issues에 자동 등록하고, 같은 TC의 열린 이슈가 있으면 코멘트로 재실패를 기록합니다. v1.0에 심은 결함은 워크플로우를 수동 실행할 때 고르면 등록합니다.

## 수동 검증과 이슈 제보

테스트 케이스 밖의 시나리오를 탐색하다 이슈를 찾으면, 그때까지의 조작과 상태를 다시 떠올려 적기 어렵습니다.
스토어 주소에 `?qa=1`을 붙이면 이 기록을 대신하는 **이슈 제보** 패널이 켜집니다.

| 항목 | 채우는 방법 | 내용 |
| --- | --- | --- |
| 제목, 기대 결과, 실제 결과 | 직접 | 제목에는 `[QA-MANUAL]`이 붙습니다 |
| 심각도, 우선순위, 영역, 재현 빈도 | 선택 | Critical·Major·Minor, P0·P1·P2, 예약·금액·검색·안정성, 항상·가끔·한 번 |
| 사전조건 | 자동 | 앱 버전(커밋, 빌드 시각), 화면 주소, 로그인, 예약 전 잔여 정원, 브라우저, 화면 크기 |
| 재현 스텝 | 자동, 수정 가능 | 클릭, 입력, 화면 이동 순서 |
| 로그 | 자동 | API 요청과 응답, 콘솔 오류 |

**GitHub 이슈로 열기**를 누르면 내용이 채워진 GitHub 이슈 작성 화면이 열립니다. 이슈를 올리면 `manual-issue.yml`이 본문을 읽어 `qa-manual`과 심각도·우선순위·영역 라벨을 붙이므로, 자동 등록 이슈와 같은 기준으로 모아 볼 수 있습니다.

- 비밀번호, 이메일, 로그인 토큰은 기록하지 않습니다.
- 기록은 이 탭에만 있고, 이슈를 올리기 전에는 어디로도 보내지 않습니다.
- GitHub 주소 길이 제한을 넘으면 로그부터 줄입니다. 전체 기록은 **로그 파일 받기**로 첨부합니다.

## 이 데모의 한계와 실무 확장 계획

1. **Service Worker 모킹의 한계** — `/api/*`는 Service Worker가 응답하므로 실제 서버가 아니다. 동시 요청 경합(동시 예약으로 정원 경쟁), 네트워크 지연·타임아웃, 500 에러, DB 트랜잭션 롤백은 재현하지 못하며 부하·성능 테스트(k6 등)도 없다. 실무에서는 실제 API 서버를 대상으로 동시성·장애 주입·성능 시나리오를 별도 계층으로 추가해야 한다.
2. **단일 브라우저(Chromium)·뷰포트 중심** — 지금은 Chromium의 두 뷰포트(390×844, 1280×720)만 돈다. Safari(WebKit)·Firefox, 실제 모바일 기기(브라우저스택/실기기 클라우드)로의 확장이 필요하다.
3. **판정 규칙의 한계** — 세 번 같은 값으로 틀렸다고 반드시 서비스 결함인 것은 아니다. 사양이나 테스트가 틀렸을 수도 있어, 결함으로 나온 것도 근거를 보고 사람이 마지막으로 확인해야 한다. 드물게 나는 결함은 확인 필요로 남으므로 실무에서는 기록을 모아 추세를 봐야 한다.
4. **심은 결함과 실제 회귀 결함의 차이** — v1.0의 결함은 계획해서 심은 것이다. 실제 회귀 결함은 예고 없이 다른 경로로 나타나고, 문구를 그대로 비교하는 확인은 UI 문구 변경에 취약해 오탐이 날 수 있다. TC-15처럼 화면 이동 중 취소된 요청(`net::ERR_ABORTED`)을 거르는 보정을 계속 넣어야 한다.
5. **참고한 규칙의 한계** — 네이버 예약의 규칙은 공개된 정리 글에서 확인한 것만 썼고, 업체가 예약을 확인하는 화면이나 예약 변경은 만들지 않았다.

## 실행

Node.js 20.19 이상이 필요합니다.

```bash
npm ci
npx playwright install chromium
npm run test:e2e     # v1.1 회귀 테스트. 빌드와 로컬 서버까지 알아서 띄운다
npm run test:unit    # 판정 규칙
```

안내 화면까지 내 컴퓨터에서 보려면 두 버전을 검증해 기록을 만듭니다.

```bash
npm run build
npm run serve        # http://localhost:5173/booking-qa-demo/
npm run qa           # 다른 창에서. 끝나면 새로 고침
```

v1.0만 돌리려면 환경변수 `RELEASE=1.0`을, 배포된 주소를 검증하려면 `BASE_URL`에 그 주소를 넣습니다. 스토어만 띄우려면 `npm run dev`를 씁니다.
GitHub에서는 **Actions > QA E2E (Playwright → GitHub Issues) > Run workflow**에서 실행합니다. `base_url`에 `local`을 넣으면 배포 없이 검증합니다.

## 설계에서 고른 것

- **서버 없는 REST API**: GitHub Pages는 서버를 돌릴 수 없어 Service Worker가 `/api/*` 요청에 응답합니다. 상태 코드와 JSON이 실제 네트워크 응답으로 오가서 개발자 도구와 Playwright Trace에서 그대로 볼 수 있습니다.
- **API 테스트**: 같은 이유로 브라우저 안에서 `fetch`로 호출합니다. 화면의 입력 제한을 건너뛴 요청도 API가 막는지 확인합니다.
- **격리**: 데이터가 브라우저 컨텍스트마다 따로 있어 테스트끼리 영향을 주지 않고 동시에 돕니다.
- **버전마다 따로 빌드**: 결함을 주소로 켜고 끄지 않고 v1.0과 v1.1을 각각 빌드합니다. v1.1 파일에는 결함 코드가 남지 않습니다.
- **기록은 배포 전에**: 배포할 바로 그 빌드를 검증한 기록을 화면에 넣고, 배포한 뒤 실제 주소에서 한 번 더 돌립니다.
- **경계값 만들기**: 다른 손님의 예약으로 잔여 정원을 3명에 맞춘 뒤 시도합니다. 내일 14:00은 언제 열어도 마감이라 마감 조건도 바로 재현할 수 있습니다.
- **배포 후 검증**: 푸시 직후가 아니라 배포가 끝난 뒤에 테스트가 시작되어 이전 버전을 검증하는 일이 없습니다.
- **결과는 데모 안에서 먼저**: 평가자가 GitHub를 돌아다니지 않아도 첫 화면에서 TC, 결함, 근거를 볼 수 있습니다. GitHub Issues는 등록과 추적에 씁니다.

## 폴더

```text
site/      첫 화면: 단계별 안내와 검증 결과 (React, Vite)
app/       예약 스토어 (React, Vite) · src/server 가 REST API
qa/        사양, 찾는 구조, 분류(spec.json) · 심은 결함 정답표
tests/     e2e 화면 · api API · replay 안내에 쓸 장면 촬영 · site 안내 화면 확인 · features 기능별 모듈 · helpers
scripts/   run-qa 두 버전 실행 · verdict 판정 · results 결과 파일 · report-to-github 이슈 등록 · serve-pages 로컬 서버
docs/      사양과 TC · 설정 가이드 · 결함 리포트(정답)
.github/   workflows(deploy.yml, qa.yml, manual-issue.yml) · ISSUE_TEMPLATE(qa-manual.yml)
```

GitHub Issues 연동과 증빙 수집 순서는 [설정 가이드](docs/README_SETUP.md)에 있습니다.
