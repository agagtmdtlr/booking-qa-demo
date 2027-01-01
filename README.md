# 하루예약: 예약 상태가 바뀔 때, 어디서 이슈가 날까?

[![Deploy](https://github.com/agagtmdtlr/booking-qa-demo/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/agagtmdtlr/booking-qa-demo/actions/workflows/deploy.yml)

실제 서비스인 **네이버 예약**의 예약 상태 흐름을 분석하고, 정상과 결함의 기준, 테스트 시나리오, 스크립트로 옮기는 과정을 보여 주는 SW QA 포트폴리오입니다.

> 네이버와 관계없는 비공식 개인 포트폴리오입니다. 순서와 규칙만 참고했고 화면, 로고, 문구는 쓰지 않습니다. 자동 테스트는 직접 만든 작은 화면에서만 돌리고 네이버에서는 돌리지 않습니다. 예약과 금액은 모두 가상입니다.

| 바로 가기 | 주소 |
| --- | --- |
| 분석부터 스크립트까지 | https://agagtmdtlr.github.io/booking-qa-demo/ |
| 테스트하는 작은 화면 | https://agagtmdtlr.github.io/booking-qa-demo/app/ |
| 사양과 근거, 시나리오 | [docs/ANALYSIS.md](docs/ANALYSIS.md) |
| 스크립트 쓰는 방법 | [docs/WRITING_TESTS.md](docs/WRITING_TESTS.md) |

## 순서

```mermaid
flowchart LR
  A[기능 분석<br/>예약 상태의 흐름] --> B[정상과 결함 기준<br/>사양과 근거]
  B --> C[시나리오<br/>단계와 기대 결과]
  C --> D[스크립트<br/>작은 화면에서 실행]
```

1. **분석**: 예약 상태를 그래프로 그리고, 상태를 잇는 길마다 사양을 적습니다. 앱에서 본 것, 공개 자료, 데모 규칙을 나누어 표시합니다.
2. **기준**: 길마다 무엇이 정상이고 무엇이 결함인지 정합니다.
3. **시나리오**: 사전 조건(로그인, 기기, 예약, 날짜 기준)을 정하고, 화면이 바뀌는 순서대로 동작, 기대 결과, 예약 상태를 적습니다.
4. **스크립트**: 시나리오의 단계 번호를 그대로 따라 Playwright로 씁니다.

## 지금 볼 수 있는 것

| 길 | 상태 |
| --- | --- |
| 확정 → 취소 | 작은 화면과 시나리오 3개(7단계). 스크립트는 TC-21까지 썼고 TC-22, 23은 직접 작성 예정 |
| 나머지 6개 | 사양과 확인할 질문까지. 화면은 다음 단계 |

취소한 예약의 목록과 상세, 이용완료 화면은 네이버 앱에서 직접 확인했습니다(2027-01-01, 안드로이드). 취소하는 과정은 아직 공개된 이용 글을 따랐고, 앱을 확인한 뒤 맞춥니다.

## 누가 만들었나

- **직접**: 분석할 서비스와 흐름, 확인할 날짜 고르기, TC 스크립트(`tests/scenarios`). TC-21은 직접 쓴 흐름에서 함수 이름과 값을 AI 에이전트와 함께 고쳤습니다
- **AI 에이전트**: 첫 화면과 작은 화면, 화면 조작 모음(`tests/helpers`), 화면 점검(`tests/checks`)

## 실행

Node.js 20.19 이상이 필요합니다.

```bash
npm ci
npx playwright install chromium
npm test        # 빌드하고 띄운 뒤 모두 돌린다
npm run dev     # http://localhost:5173/booking-qa-demo/
```

main에 올리면 배포 전에 모든 테스트를 돌리고, 하나라도 실패하면 배포하지 않습니다. 배포한 뒤에는 그 주소에서 한 번 더 돌립니다. TC의 결과와 날짜는 이 기록에서 첫 화면으로 들어갑니다.

## 한계

- 서버가 없어 여러 명이 동시에 예약하는 상황, 느린 네트워크, 결제 오류는 재현할 수 없습니다.
- 작은 화면은 네이버 예약의 순서를 따라 만든 것이라, 여기서 통과해도 실제 서비스에 결함이 없다는 뜻은 아닙니다.
- TC는 휴대폰 크기의 Chromium에서만 돌립니다. 실제 휴대폰, 사파리, 비로그인 상태는 확인하지 않습니다.

## 폴더

```text
src/index.html, src/site   첫 화면: 분석, 기준, 시나리오, 스크립트
src/app                    테스트하는 작은 화면
tests/scenarios            직접 쓰는 TC
tests/checks               화면 점검
tests/helpers              화면 조작 모음과 날짜, 금액
docs                       사양과 시나리오, 스크립트 쓰는 방법
```
