# QA 데모 설정 가이드 — 예약 스토어 · Playwright · GitHub Issues

흐름과 판정 규칙, 이렇게 만든 이유는 [README](../README.md)에 있습니다. 이 문서는 저장소를 설정하고 실행하는 순서를 다룹니다.

---

## 1. 파일 구성

| 저장소 파일 | 역할 |
| --- | --- |
| `qa/spec.json` | 사양 문장, 이슈를 찾는 구조(`methods`), TC별 심각도·우선순위·영역. 안내 화면과 이슈가 함께 쓴다 |
| `qa/cancel-rule.json` | 취소 규칙 테스트가 결함을 잡는지 확인한 기록. `npm run check:cancel-rule`로 다시 돌려 비교한다 |
| `qa/planted-defects.json` | v1.0에 심은 결함의 정답표. 판정이 끝난 뒤 채점에만 쓴다 |
| `scripts/run-qa.mjs` | 두 버전을 차례로 검증하고 결과 파일을 만든다 (`npm run qa`) |
| `scripts/verdict.mjs` | 결함, 환경 문제, 확인 필요를 가르는 규칙 |
| `scripts/results.mjs` | 실행 기록에 판정과 사양을 붙여 `qa-results/results.json`을 만든다. 돌아간 테스트의 코드는 `qa-results/code.json`에 담는다 |
| `scripts/report-to-github.mjs` | 결함으로 판정된 TC를 GitHub Issues에 등록 |
| `scripts/label-manual-issue.mjs` | 제보 본문의 심각도·우선순위·영역을 라벨로 바꾼다 |
| `.github/workflows/deploy.yml` | 빌드 → 두 버전 검증 → 기록을 넣어 GitHub Pages 배포 |
| `.github/workflows/qa.yml` | 배포된 주소 또는 PR의 빌드를 검증 |
| `.github/workflows/manual-issue.yml` | 수동 제보(`[QA-MANUAL]`) 이슈에 라벨 붙이기 |

## 2. 테스트를 추가할 때

1. 제목을 `[TC-21] ...`처럼 번호로 시작하고, `expected('...')`로 기대 결과를 적습니다.
2. `qa/spec.json`의 `cases`에 같은 번호를 추가하고 근거 사양을 연결합니다. 없는 사양이면 `requirements`와 `docs/SPEC_AND_TC.md`에 먼저 적습니다.
3. `expect(값, '확인하는 것의 이름')`처럼 이름을 붙입니다. 이름이 있는 확인만 안내 화면의 근거에 나옵니다.
4. 화면 조작은 `tests/features/`의 기능별 모듈에 `test.step('...')`으로 이름을 붙여 둡니다. 결과 화면의 "수행한 동작"이 됩니다.

---

## 3. GitHub Issues 라벨 체계

| 라벨 | 색상 | 설명 | 붙는 기준 |
| --- | --- | --- | --- |
| `bug` | `#d73a4a` | 버그·결함 | 자동 등록 이슈 |
| `qa-auto` | `#0e8a16` | Playwright CI가 실패 시 자동 등록·코멘트하는 이슈 | 자동 등록 이슈 |
| `tc-XX` | `#bfd4f2` | 테스트 케이스별 라벨 (예: `tc-09`) | 실패한 TC |
| `severity:critical` | `#b60205` | 매출·데이터 정합성 손상 또는 핵심 흐름 완전 차단 | `qa/spec.json` |
| `severity:major` | `#d93f0b` | 주요 기능 오동작 또는 사용자 혼란 유발 | `qa/spec.json` |
| `severity:minor` | `#fbca04` | 경미한 UI/문구/비핵심 문제 | `qa/spec.json` |
| `priority:P0` | `#b60205` | 즉시 수정 필요 (릴리즈 차단) | `qa/spec.json` |
| `priority:P1` | `#d93f0b` | 다음 배포 전 수정 필요 | `qa/spec.json` |
| `priority:P2` | `#0e8a16` | 일정 여유 시 개선 | `qa/spec.json` |
| `area:booking` | `#1d76db` | 예약 생성·정원·취소 | `qa/spec.json` |
| `area:pricing` | `#5319e7` | 쿠폰·할인·결제 금액 | `qa/spec.json` |
| `area:search` | `#006b75` | 검색·필터·정렬 | `qa/spec.json` |
| `area:stability` | `#c2e0c6` | 콘솔 에러·404·반응형 안정성 | `qa/spec.json` |
| `qa-manual` | `#d4c5f9` | `?qa=1` 이슈 제보 패널로 제보된 수동 검증 이슈 | `manual-issue.yml` |

- 라벨이 없으면 `report-to-github.mjs`가 이슈를 만들기 전에 자동으로 생성합니다. 미리 만들어 두려면 `gh label create <name> --color <hex> --description "<설명>" --force`로 같은 이름·색·설명을 등록하면 됩니다.
- **심각도(severity)** 는 "결과가 얼마나 상하는가", **우선순위(priority)** 는 "언제까지 고치는가", **영역(area)** 은 "어디를 고치는가"입니다. 기준은 README의 "이슈 분류·우선순위 기준"에 있습니다.
- 분류 규칙은 `qa/spec.json`에 있습니다. 등록되지 않은 TC는 `severity:major`, `priority:P1`, `area:stability`로 fallback 됩니다.

---

## 4. GitHub 저장소 설정

1. 저장소(예: `agagtmdtlr/booking-qa-demo`) → **Settings > General > Features > Issues** 체크 (공개 Issues 사용)
2. **Settings > Pages > Build and deployment > Source: GitHub Actions** 로 GitHub Pages 활성화
3. **Secrets 등록은 필요 없습니다.** `GITHUB_TOKEN`은 GitHub Actions가 실행마다 자동 발급하며, `qa.yml`의 `permissions: issues: write`로 이슈를 만들고 코멘트를 답니다.
   - 저장소의 **Settings > Actions > General > Workflow permissions** 가 기본값이어도 step/job의 `permissions` 선언이 우선합니다.
   - 포크에서 올린 PR은 `GITHUB_TOKEN`이 읽기 전용이라 실패 리포트 등록이 403으로 실패할 수 있습니다(같은 저장소 브랜치나 `workflow_dispatch`로 실행하세요).
4. **Variables** 탭 → **New repository variable** (선택): `QA_BASE_URL` = `https://<user>.github.io/booking-qa-demo/`
   - main 배포가 끝난 뒤 자동 실행할 때 사용할 기본 대상 URL입니다. (workflow_dispatch는 입력창 `base_url` 이 우선, pull_request는 러너에서 빌드한 스토어를 검증)
5. `qa.yml` 의 `workflow_dispatch` 기본값은 `https://agagtmdtlr.github.io/booking-qa-demo/` 입니다. Pages 주소가 다르면 수정하세요.
6. Pages 설정을 켠 뒤 **Actions > Deploy (GitHub Pages) > Run workflow** 로 첫 배포를 실행합니다. 배포가 끝나면 **QA E2E (Playwright → GitHub Issues)** 가 배포된 주소를 이어서 검증합니다.

---

## 5. 실행 및 증빙 수집 절차

### 5-1. 검증 실행

1. 저장소 **Actions** 탭 → **QA E2E (Playwright → GitHub Issues)** → **Run workflow**
   - `base_url`: 검증할 사이트 주소. `local`이면 러너에서 빌드해 검증합니다.
   - `report_to_github`: v1.0에서 찾은 결함도 이슈로 등록하려면 켭니다.
2. 초록 체크는 **v1.1이 전부 통과했고, v1.0에 심은 결함을 빠짐없이 찾았으며, 다른 TC를 결함으로 잘못 판정하지 않았다**는 뜻입니다.
3. 실행 페이지의 **Summary**에 TC별 판정 표가, **Artifacts**에 HTML 리포트와 실행 기록이 있습니다.

안내 화면(사이트 첫 화면)의 기록은 배포할 때마다 새로 만들어집니다. 다시 만들려면 **Deploy (GitHub Pages)** 를 실행합니다.

### 5-2. GitHub Issues 등록

- v1.1에서 결함이 나오면 자동으로 등록합니다.
- 라벨은 `bug`, `qa-auto`, `tc-XX`, `severity:*`, `priority:*`, `area:*`이고, 본문에는 근거 사양, 재현 스텝, 기대·실제 값, 오류 요약이 들어갑니다.
- 같은 TC의 열린 이슈가 있으면 새 이슈 대신 코멘트를 남깁니다.

### 5-3. 수동 검증 제보 (`?qa=1` 패널)

1. `https://agagtmdtlr.github.io/booking-qa-demo/v1.0/?qa=1` 로 접속합니다.
2. 테스트하다 찾은 문제를 **이슈 제보** 패널에 적으면 사전조건·재현 스텝·API 로그가 자동으로 채워집니다.
3. **GitHub 이슈로 열기** → GitHub 이슈 작성 화면이 열립니다(`[QA-MANUAL]` 제목, 본문 자동 채움).
4. 이슈를 올리면 **수동 제보 → 라벨** 워크플로우가 `bug`, `qa-manual`과 고른 심각도·우선순위·영역 라벨을 붙입니다. 패널 없이 쓸 때는 `.github/ISSUE_TEMPLATE/qa-manual.yml` 템플릿을 사용합니다.
5. 비밀번호·이메일·로그인 토큰은 기록하지 않으므로, 스크린샷·로그 파일은 GitHub 작성 화면에 직접 끌어다 넣습니다.

---

## 6. 트러블슈팅

| 증상 | 원인 / 해결 |
| --- | --- |
| Actions에 워크플로우가 보이지 않음 | `workflow_dispatch` 워크플로우는 **기본 브랜치(main)** 에 파일이 있어야 목록에 뜹니다. `qa.yml` 을 main에 머지하세요. |
| `npm ci` 실패 | `package-lock.json`이 `package.json`과 같은 커밋인지 확인. |
| Playwright 브라우저 오류 | `npx playwright install --with-deps chromium` 단계가 로그에 있는지 확인. 다른 브라우저 프로젝트를 쓰면 `playwright.config` 의 projects 이름을 맞추거나 설치 명령에 추가. |
| 테스트가 전부 0건 실행됨 | `tests/` 경로와 `playwright.config` 의 `testDir` 확인. |
| `실행 기록이 없습니다`로 멈춤 | Playwright가 시작하지 못한 경우입니다. 브라우저 설치 단계와 주소를 확인하세요. |
| 안내 화면이 `검증 기록을 불러오지 못했어요`로 나옴 | 로컬이라면 `npm run qa`를 먼저 실행하세요. 배포된 주소라면 배포 워크플로우의 검증 단계를 확인하세요. |
| GitHub API 403 | `GITHUB_TOKEN` 권한(`issues: write`) 확인. 포크 PR에서는 읽기 전용이라 등록할 수 없습니다. |
| GitHub API 404 | `GITHUB_REPOSITORY`(owner/repo) 이름과 저장소 공개 여부 확인. |
| GitHub API 422 | 라벨·필드 값이 거부됨. 저장소에 Issues 기능이 켜져 있는지, 라벨 이름이 유효한지 확인. |
| 중복 이슈가 계속 생김 | (1) 테스트 제목의 TC 번호가 바뀌지 않았는지 확인(라벨 `tc-XX` 로 매칭). (2) 이슈가 닫히면(closed) "열린 이슈"가 없으므로 다음 실패 때 새 이슈가 생성됩니다 — 시연 중에는 이슈를 열린 상태로 두세요. |

### 스크립트 환경변수 요약 (`report-to-github.mjs`)

| 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `REPORT_TO_GITHUB` | `true` | `false` 면 GitHub Issues 등록을 건너뜀 |
| `GITHUB_TOKEN`, `GITHUB_REPOSITORY` | Actions 자동 제공 | GitHub Issues API 인증/대상 |
| `RELEASE` | `1.1` | 등록할 버전 |
| `REPORT_FILE` | `test-results/v{RELEASE}/evidence.json` | 실행 기록 경로 |
| `BASE_URL`, `RUN_URL` | Actions가 전달 | 이슈 본문에 기록 |
| `GITHUB_SHA`, `GITHUB_REF_NAME` | Actions가 전달 | 이슈 본문의 코드 버전 |
| `MAX_ERROR_CHARS` | `4000` | 오류 요약 1건에 담는 최대 글자 수 |
| `DRY_RUN` | `false` | 네트워크 호출 없이 계획·본문만 로그(로컬 검증용) |

로컬 문법/파싱 확인:

```bash
node --check scripts/report-to-github.mjs

# 리포트 파싱·본문 생성만 로컬에서 확인 (네트워크 호출 없음)
DRY_RUN=true RELEASE=1.0 \
GITHUB_TOKEN=dummy GITHUB_REPOSITORY=agagtmdtlr/booking-qa-demo \
node scripts/report-to-github.mjs
```
