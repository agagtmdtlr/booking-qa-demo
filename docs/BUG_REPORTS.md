# 결함 리포트: v1.0에서 찾은 3건

> **스포일러.** 자동 검증이 결함을 실제로 찾아내는지 보려고 v1.0에 일부러 심은 결함의 정답이다.
> 테스트와 판정 규칙은 이 문서와 `qa/planted-defects.json`을 읽지 않는다. 판정이 끝난 뒤 얼마나 찾았는지 채점할 때만 쓴다.

v1.0은 `/v1.0/`에서, 모두 고친 v1.1은 `/v1.1/`에서 열린다.

| ID | 제목 | 심각도 | 우선순위 | 영역 | 발견 TC | GitHub Issue |
| --- | --- | --- | --- | --- | --- | --- |
| BUG-01 | 정원을 넘겨도 예약이 확정됨 | Critical (`severity:critical`) | P0 (`priority:P0`) | `area:booking` | TC-09 (E2E, API) | [#1](https://github.com/agagtmdtlr/booking-qa-demo/issues/1) |
| BUG-02 | 2명 이상이면 쿠폰 할인이 인원수만큼 중복 계산됨 | Critical (`severity:critical`) | P0 (`priority:P0`) | `area:pricing` | TC-11 (E2E, API) | [#2](https://github.com/agagtmdtlr/booking-qa-demo/issues/2) |
| BUG-03 | 검색하면 카테고리 필터가 풀림 | Major (`severity:major`) | P1 (`priority:P1`) | `area:search` | TC-07 (E2E) | [#3](https://github.com/agagtmdtlr/booking-qa-demo/issues/3) |

결과는 [안내 화면](https://agagtmdtlr.github.io/booking-qa-demo/)에서 바로 볼 수 있다. GitHub Issues에는 `QA E2E` 워크플로우를 수동 실행하며 `report_to_github`를 켰을 때 등록한다.
이슈 #1~#3은 결함을 주소의 `?bug=`로 켜던 때 등록되어 본문의 주소가 지금과 다르다.
이슈 라벨은 `bug`, `qa-auto`, `tc-XX`와 함께 **`severity:*` · `priority:*` · `area:*`**로 분류된다.

## 심각도·우선순위 기준

| 구분 | 묻는 질문 | 값 | 이 데모의 예 |
| --- | --- | --- | --- |
| **심각도** (`severity:*`) | 문제가 일어나면 **무엇이 얼마나 상하나** (결과의 손상 범위) | `critical` 매출·데이터 정합성 손상 또는 핵심 흐름 완전 차단 / `major` 주요 기능 오동작 또는 사용자 혼란 유발 / `minor` 경미한 UI·문구·비핵심 문제 | BUG-01 오버부킹 → `severity:critical` · BUG-03 필터 풀림 → `severity:major` · TC-15 favicon 요청 실패(오탐) → `severity:minor` |
| **우선순위** (`priority:*`) | **언제까지 고쳐야 하나** (일정·릴리즈 기준) | `P0` 즉시 수정 필요(릴리즈 차단) / `P1` 다음 배포 전 수정 필요 / `P2` 일정 여유 시 개선 | BUG-01·BUG-02 금전·데이터 손상 → `priority:P0` · BUG-03 사용자 혼란 → `priority:P1` |
| **영역** (`area:*`) | **어디를 고쳐야 하나** | `area:booking` 예약 생성·정원·취소 / `area:pricing` 쿠폰·할인·결제 금액 / `area:search` 검색·필터·정렬 / `area:stability` 콘솔 에러·404·반응형 안정성 | BUG-01 `area:booking` · BUG-02 `area:pricing` · BUG-03 `area:search` |

> 심각도는 "얼마나 나쁜가", 우선순위는 "언제 할 일인가"다. 손상은 크지만 다른 릴리즈에 묶어 고칠 수 있는 결함은 `severity:critical` + `priority:P1`처럼 조합될 수 있다.
> 분류 규칙과 산정 이유·영향 범위는 `qa/spec.json`에 있어 안내 화면과 이슈 본문에 함께 쓰인다.

공통 환경: Chromium(Playwright), 1280×720, ko-KR, Asia/Seoul. 계정 `demo@example.com` / `demo1234`.
아래 실제 결과와 오류 로그는 2026-12-23 GitHub Actions 실행에서 가져왔다. 지금의 TC-07, 09, 11은 같은 결함을 앞뒤 값과 나란히 비교하도록 넓혀, 제목과 시도한 값이 조금 다르다.

---

## BUG-01 정원을 넘겨도 예약이 확정됨

- **심각도 / 우선순위 / 영역**: Critical / P0 · `area:booking`. 잔여 정원을 넘는 예약이 확정되어 **오버부킹**이 발생한다. 현장에서 손님을 받을 수 없고 예약·잔여 정원 데이터 정합성이 훼손된다.
- **영향 범위**: 화면 `app/src/client/pages/DetailPage.tsx`의 정원 초과 검사(경고·버튼 비활성화·마감 슬롯 비활성화)와 API `POST /api/bookings`(`handler.ts`의 `createBooking` 재고 검사)가 **동시에 누락**된다. 예약 생성·잔여 정원·마감 슬롯 전체.
- **분류**: 경계값, 재고

**재현 절차**

1. `/v1.0/`로 접속해 로그인한다.
2. `제주 돌담 도자기 클래스`를 연다. 날짜는 내일(기본값) 그대로 둔다.
3. `잔여 1명`인 11:00을 고르고 인원을 2명으로 올린다.
4. `예약하기`를 누른다.

**기대 결과**: "잔여 정원은 1명이에요." 안내가 나오고 버튼이 비활성화된다. `POST /api/bookings`는 409를 반환하고 잔여 정원은 1명 그대로다.

**실제 결과**: 안내 없이 예약이 확정된다. API가 201을 반환하고 잔여 정원이 0명이 된다. 마감(0명)인 14:00 슬롯도 선택과 예약이 된다.

```text
[TC-09] API: 정원을 넘는 예약 요청
Error: 잔여 1명 슬롯에 2명
Expected: 409
Received: 201
```

![BUG-01: 잔여 1명 슬롯에 2명 예약이 확정된 화면](images/bug-01.png)

**원인**: 화면(`DetailPage.tsx`)과 API(`handler.ts`)에서 `인원 > 잔여 정원` 검사가 함께 빠진다.

---

## BUG-02 2명 이상이면 쿠폰 할인이 인원수만큼 중복 계산됨

- **심각도 / 우선순위 / 영역**: Critical / P0 · `area:pricing`. 받아야 할 금액보다 적게 결제되어 직접적인 금전 손실이 발생한다. 정액·정률 할인이 인원수만큼 중복 적용된다.
- **영향 범위**: 화면과 API가 함께 쓰는 공용 계산 `app/src/shared/pricing.ts`의 `quote()` 오류로, 표시 금액과 응답 금액이 똑같이 틀어져 **화면·API 값을 일치 비교하는 것만으로는 탐지할 수 없다**. 할인·결제 금액·예약 내역 금액 전체. 인원이 1명이면 값이 같아 드러나지 않는다.
- **분류**: 결제, 할인 계산

**재현 절차**

1. `/v1.0/`로 접속해 로그인한다.
2. `제주 돌담 도자기 클래스`(45,000원)를 열고 인원을 2명으로 올린다.
3. 쿠폰 `WELCOME5000`(5,000원 할인) 또는 `HARU10`(10% 할인)을 적용한다.

**기대 결과**: 할인은 예약 1건에 한 번만 적용된다. 총액은 각각 85,000원, 81,000원이다.

**실제 결과**: 할인액이 인원수만큼 곱해진다. 화면과 API 응답 금액이 똑같이 틀리므로 두 값이 일치하는지만 비교해서는 찾을 수 없다.

| 쿠폰 | 상품 금액 | 기대 총액 | 실제 총액 |
| --- | --- | --- | --- |
| `WELCOME5000` | 90,000원 | 85,000원 | 80,000원 |
| `HARU10` | 90,000원 | 81,000원 | 72,000원 |

```text
[TC-11] 2명 + 정액/정률 쿠폰 총액 검증
Error: 정액 쿠폰 총액
Expected: "85,000원"
Received: "80,000원"
```

![BUG-02: 10% 쿠폰인데 18,000원이 할인된 화면](images/bug-02.png)

**원인**: 공용 계산 함수(`pricing.ts`의 `quote`)가 할인액에 인원수를 곱한다. 인원이 1명이면 값이 같아서 1명 테스트로는 드러나지 않는다.

---

## BUG-03 검색하면 카테고리 필터가 풀림

- **심각도 / 우선순위 / 영역**: Major / P1 · `area:search`. 예약 자체는 가능하지만 필터와 다른 상품이 섞여 노출된다. 사용자가 조건을 잘못 이해하거나 다른 상품을 예약할 수 있으나 결제·재고 훼손은 없다.
- **영향 범위**: 목록 화면의 필터·검색 결과 전체. `GET /api/items`의 `q` 처리 시 `category` 조건이 누락된다(`app/src/server/handler.ts`의 `listItems`).
- **분류**: 필터, 검색 상태

**재현 절차**

1. `/v1.0/`로 접속한다.
2. 카테고리에서 `클래스`를 고른다.
3. `제주`를 검색한다.

**기대 결과**: 두 조건을 모두 만족하는 `제주 돌담 도자기 클래스` 1건만 나온다.

**실제 결과**: `클래스`가 선택된 상태로 보이지만 식당과 뷰티 상품까지 3건이 나온다.

```text
[TC-07] 카테고리 필터 유지 상태에서 키워드 검색
Error: expect(locator).toHaveText(expected) failed
- Expected  - 0
+ Received  + 2
```

![BUG-03: 클래스 필터인데 식당과 뷰티가 함께 나온 화면](images/bug-03.png)

**원인**: `GET /api/items`에 검색어 `q`가 들어오면 `category` 조건을 버린다.

---

## 운영 메모

- 고친 버전에서 발견된 TC-15(`favicon.svg` 요청 실패)는 화면 이동 중 브라우저가 취소한 요청(`net::ERR_ABORTED`)을 테스트가 실패로 세던 **오탐**이었다. `bae7afe`에서 수정한 뒤 재검증에서 통과해 [#4](https://github.com/agagtmdtlr/booking-qa-demo/issues/4)는 종료(closed)했다. 오탐은 `severity:minor` · `priority:P2` · `area:stability`로 분류한다.
