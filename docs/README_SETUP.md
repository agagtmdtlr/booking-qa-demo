# QA 데모 설정 가이드 — 예약 스토어 · Playwright · GitHub Issues

> 대상: SW QA 포트폴리오 (목표일 **2027-01-03**)
> 흐름: **가상 예약 스토어(GitHub Pages) → Playwright 원격 테스트(GitHub Actions) → GitHub Issues 자동 등록·라벨 분류**

---

## 1. 전체 파이프라인

```
┌─────────────────────────────────────────────────────────────────────┐
│ 1) 가상 예약 스토어 (공개 체험)                                       │
│    GitHub Pages 정적 SPA  https://<user>.github.io/booking-qa-demo/ │
│    · 정상 모드           : /                                          │
│    · 결함 모드 (면접관이 직접 재현) : /?bug=1,2,3                       │
│      bug=1 → BUG-01 (재고 경계값, TC-09)                              │
│      bug=2 → BUG-02 (2명+쿠폰 할인 계산, TC-11)                        │
│      bug=3 → BUG-03 (카테고리+검색 AND 조건, TC-07)                    │
│    · 수동 제보 패널      : /?qa=1                                      │
└──────────────────────────────┬──────────────────────────────────────┘
                               │  main 배포 후 자동(workflow_run) 또는 workflow_dispatch
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 2) GitHub Actions — Playwright 원격 E2E 검증 (TC 18건 회귀 스위트)      │
│    BASE_URL=배포 주소, BUG_MODE="1,2,3" → TARGET_URL=?bug=1,2,3        │
│    npx playwright test --reporter=list,json,html                     │
│    · 실패 시 screenshot / trace / video 수집                          │
│    · 아티팩트 업로드: playwright-report/, test-results/               │
└──────────────────────────────┬──────────────────────────────────────┘
                               │  if: failure()
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 3) node scripts/report-to-github.mjs  (Node 18+, 외부 패키지 0개)      │
│    ├─ Playwright JSON(test-results/results.json)에서 실패 TC만 추출    │
│    ├─ TC_META 로 심각도·우선순위·영역 분류 (미등록 TC는 Major/P1/안정성) │
│    ├─ 오류 요약 정리: expect.soft 중복 블록 제거, 다음 테스트 코드 조각 제거│
│    ├─ 같은 TC의 열린 이슈(labels=qa-auto,tc-XX)가 있으면 → 코멘트로 재실패 기록│
│    ├─ 없으면 → 새 GitHub Issue 생성                                   │
│    │    · 라벨: bug, qa-auto, tc-XX, severity:*, priority:*, area:*   │
│    │    · 본문: 심각도·우선순위·산정 이유·영향 범위·사전조건·재현 스텝·  │
│    │           기대/실제·오류 요약·Actions 링크·증빙 위치                │
│    └─ GitHub Actions Job Summary 표 작성                              │
└──────────────────────────────┬──────────────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 4) 포트폴리오 증빙                                                    │
│    · 공개 GitHub Issues (면접관이 로그인 없이 클릭) — 라벨·본문·코멘트   │
│    · 정상 모드 통과 배지 + Actions 실행 로그·아티팩트 링크              │
│    · 수동 검증: ?qa=1 패널로 만든 [QA-MANUAL] GitHub 이슈                │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 2. 파일 구성과 저장 위치

| 저장소 파일 | 역할 |
| --- | --- |
| `docs/SPEC_AND_TC.md` | 요구사항·의도적 결함 3종·TC 18건 표 |
| `.github/workflows/deploy.yml` | GitHub Pages 배포. 배포가 끝나면 `qa.yml`이 이어서 실행된다 |
| `.github/workflows/qa.yml` | Playwright 원격 검증 + 실패 시 GitHub Issues 등록 |
| `.github/workflows/manual-issue.yml` | 수동 제보(`[QA-MANUAL]`) 이슈에 라벨 붙이기 |
| `scripts/label-manual-issue.mjs` | 제보 본문의 심각도·우선순위·영역을 라벨로 바꾸는 스크립트 |
| `scripts/report-to-github.mjs` | Playwright 실패 → GitHub Issues 생성·코멘트·라벨 분류 스크립트 |
| `docs/README_SETUP.md` | 이 문서 |
| `docs/BUG_REPORTS.md` | BUG-01~03 결함 리포트 (심각도·우선순위·영향 범위·로그) |
| `.github/ISSUE_TEMPLATE/qa-manual.yml` | 수동 검증 제보(`[QA-MANUAL]`) 템플릿 |

> 저장소 구조는 `SPEC_AND_TC.md` 5장의 권장 구조(`app/`, `tests/`, `docs/`, `.github/workflows/`, `scripts/`)를 따른다.
> 저장소는 **공개(public)** 여야 합니다 — GitHub Pages와 로그인 없는 GitHub Issues 열람이 모두 공개 저장소 기준입니다.

### 워크플로우가 기대하는 Playwright 설정 (체크포인트)

1. **`playwright.config` 의 `baseURL`** 은 `process.env.BASE_URL` 을 사용합니다.
2. **대상 URL 은 끝에 `/` 가 붙어서 전달**됩니다. 테스트에서는 앞에 `/` 가 없는 상대 경로로 이동하세요.
   ```ts
   // tests/helpers/app.ts 예시
   export const BASE_URL = process.env.BASE_URL || 'http://localhost:5173/booking-qa-demo/';
   export const BUG_MODE = process.env.BUG_MODE ?? '';

   /** 현재 모드(?bug=)를 유지한 상대 경로 URL */
   export function appUrl(path = ''): string {
     const clean = path.replace(/^\/+/, '');
     const url = new URL(clean, BASE_URL);
     if (BUG_MODE) url.searchParams.set('bug', BUG_MODE);
     return url.toString();
   }
   // 예: page.goto(appUrl('login')), page.goto(appUrl('items/1'))
   ```
   > SPA가 `?bug=` 를 새로고침·화면 이동 후에도 유지해야 한다면 최초 로드 때 읽어 `sessionStorage` 등에 저장해 두게 만드세요.
3. **TC ID 추출 규칙** — 테스트 제목에 `TC-09` 처럼 번호가 있으면 label `tc-09` 로 자동 변환됩니다. 태그나 annotation도 인식합니다.
   ```ts
   test('[TC-09] 잔여 정원 1명인 슬롯에 2명 예약 시도', async ({ page }) => { ... });
   // 또는
   test.describe('[TC-07] 카테고리 필터 + 키워드 검색', { tag: ['@tc-07'] }, () => { ... });
   ```
   TC 번호가 제목에 없으면 `tc-na-<제목 해시>` 라벨로 등록됩니다(동작은 동일하지만 포트폴리오에는 번호를 붙이는 게 좋습니다).
4. **기대 결과 자동 채우기(선택)** — 테스트에 annotation을 남기면 이슈 본문의 "기대 결과"에 자동으로 들어갑니다.
   ```ts
   test('[TC-09] ...', async ({ page }, testInfo) => {
     testInfo.annotations.push({ type: 'expected', description: 'UI 차단 및 POST /api/bookings 409/400 반환' });
     ...
   });
   ```
   이 저장소는 `tests/helpers/fixtures.ts`의 `expected('...')` 헬퍼가 같은 일을 합니다.
5. **실패 증빙 수집** — `playwright.config` 에 다음을 켜 두세요.
   ```ts
   use: {
     baseURL: process.env.BASE_URL,
     trace: 'retain-on-failure',      // 실패 시 test-results/…/trace.zip
     screenshot: 'only-on-failure',   // 실패 시 test-results/…/test-failed-1.png
     video: 'retain-on-failure',      // (선택) 실패 시 webm
   },
   reporter: [['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }], ['list']],
   ```
   > 워크플로우는 `PLAYWRIGHT_JSON_OUTPUT_NAME=test-results/results.json` 도 함께 넘깁니다. CLI의 `--reporter=list,json,html` 이 config의 reporter를 대체하므로 JSON은 env 값 경로에 저장됩니다.
6. **`package.json`** 에 `@playwright/test` 와 스크립트(`"test:e2e": "playwright test"`)를 두고 `package-lock.json` 을 커밋하면 `npm ci` 로 빠르게 설치됩니다.

---

## 3. GitHub Issues 라벨 체계

| 라벨 | 색상 | 설명 | 붙는 기준 |
| --- | --- | --- | --- |
| `bug` | `#d73a4a` | 버그·결함 | 자동 등록 이슈 |
| `qa-auto` | `#0e8a16` | Playwright CI가 실패 시 자동 등록·코멘트하는 이슈 | 자동 등록 이슈 |
| `tc-XX` | `#bfd4f2` | 테스트 케이스별 라벨 (예: `tc-09`) | 실패한 TC |
| `severity:critical` | `#b60205` | 매출·데이터 정합성 손상 또는 핵심 흐름 완전 차단 | `TC_META` |
| `severity:major` | `#d93f0b` | 주요 기능 오동작 또는 사용자 혼란 유발 | `TC_META` |
| `severity:minor` | `#fbca04` | 경미한 UI/문구/비핵심 문제 | `TC_META` |
| `priority:P0` | `#b60205` | 즉시 수정 필요 (릴리즈 차단) | `TC_META` |
| `priority:P1` | `#d93f0b` | 다음 배포 전 수정 필요 | `TC_META` |
| `priority:P2` | `#0e8a16` | 일정 여유 시 개선 | `TC_META` |
| `area:booking` | `#1d76db` | 예약 생성·정원·취소 | `TC_META` |
| `area:pricing` | `#5319e7` | 쿠폰·할인·결제 금액 | `TC_META` |
| `area:search` | `#006b75` | 검색·필터·정렬 | `TC_META` |
| `area:stability` | `#c2e0c6` | 콘솔 에러·404·반응형 안정성 | `TC_META` |
| `qa-manual` | `#d4c5f9` | `?qa=1` 이슈 제보 패널로 제보된 수동 검증 이슈 | `manual-issue.yml` |

- 라벨이 없으면 `report-to-github.mjs`가 이슈를 만들기 전에 자동으로 생성합니다. 미리 만들어 두려면 `gh label create <name> --color <hex> --description "<설명>" --force`로 같은 이름·색·설명을 등록하면 됩니다.
- **심각도(severity)** 는 "결과가 얼마나 상하는가", **우선순위(priority)** 는 "언제까지 고치는가", **영역(area)** 은 "어디를 고치는가"입니다. 기준과 BUG-01~03 예시는 README의 "이슈 분류·우선순위 기준"과 [BUG_REPORTS.md](BUG_REPORTS.md)에 있습니다.
- 분류 규칙은 `scripts/report-to-github.mjs`의 `TC_META`에 있습니다. 등록되지 않은 TC는 `severity:major`, `priority:P1`, `area:stability`로 fallback 됩니다.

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
6. Pages 설정을 켠 뒤 **Actions > Deploy (GitHub Pages) > Run workflow** 로 첫 배포를 실행합니다. 배포가 끝나면 **QA E2E (Playwright → GitHub Issues)** 가 정상 모드로 이어서 실행됩니다.

---

## 5. 실행 및 증빙 수집 절차

### 5-1. 정상 모드 실행 (통과 배지·HTML 리포트)

1. 저장소 **Actions** 탭 → 왼쪽에서 **QA E2E (Playwright → GitHub Issues)** 선택
2. **Run workflow** 클릭
   - `base_url`: 실제 GitHub Pages 주소 (예: `https://agagtmdtlr.github.io/booking-qa-demo/`)
   - `bug_mode`: **비워 둠** (정상 모드)
   - `report_to_github`: true
3. 실행 완료 후 확인
   - 초록 체크(통과) → TC 18건 전체 통과
   - 실행 페이지 하단 **Artifacts** → `playwright-report-…` 내려받아 `index.html` 열기 → 리포트 캡처
   - 증빙: 정상 모드 통과 화면 + HTML 리포트 요약 캡처

### 5-2. 결함 모드 실행 (실패 → GitHub Issues 자동 등록)

1. 같은 워크플로우 **Run workflow**
   - `base_url`: 같은 Pages 주소
   - `bug_mode`: **`1,2,3`** (한 번에 3개 결함 검증)
     - 개별 재현: `1` → TC-09(BUG-01), `2` → TC-11(BUG-02), `3` → TC-07(BUG-03)
2. 실행이 **빨간색(실패)** 으로 끝나면 정상적인 것입니다.
3. 실행 페이지에서 순서대로 확인
   - **Artifacts**: `playwright-report-…`(실패 리포트 HTML), `test-results-…`(스크린샷·Trace·results.json)
   - **Job Summary**: `QA 실패 리포트 처리 결과 — GitHub Issues` 표 (TC별 처리·라벨·비고)
   - **로그**: `실패 리포트 → GitHub Issues` 단계에서 `✓ 생성: https://github.com/.../issues/N`, `✓ 라벨 생성: ...` 메시지 확인
4. **GitHub Issues** 에서 확인
   - 이슈 3건 생성 (`[QA-AUTO] TC-09 …`, `[QA-AUTO] TC-11 …`, `[QA-AUTO] TC-07 …`)
   - 라벨: `bug`, `qa-auto`, `tc-09`(등), `severity:critical`/`major`, `priority:P0`/`P1`, `area:booking`/`pricing`/`search`
   - 본문: 항목 표 → 심각도·우선순위 산정 이유 → 영향 범위 → 사전조건 → 재현 스텝 → 기대 결과 → 실제 결과 → 오류 요약 → 증빙 위치
5. **중복 방지 확인** — 같은 `bug_mode=1,2,3` 으로 **한 번 더** 실행
   - 새 이슈가 생기지 않고, 기존 열린 이슈에 코멘트(`## TC-XX 재실패 감지 (QA 자동)`, 최신 오류 요약·실행 링크)가 붙는지 확인
6. **공개 Issues 확인**
   - 저장소 **Issues** 탭에서 3건 확인 → **시크릿(로그아웃) 창**에서 열어 면접관이 로그인 없이 보이는지 확인
   - URL 예: `https://github.com/agagtmdtlr/booking-qa-demo/issues`

### 5-3. 수동 검증 제보 (`?qa=1` 패널)

1. `https://agagtmdtlr.github.io/booking-qa-demo/?qa=1` 로 접속합니다.
2. 테스트하다 찾은 문제를 **이슈 제보** 패널에 적으면 사전조건·재현 스텝·API 로그가 자동으로 채워집니다.
3. **GitHub 이슈로 열기** → GitHub 이슈 작성 화면이 열립니다(`[QA-MANUAL]` 제목, 본문 자동 채움).
4. 이슈를 올리면 **수동 제보 → 라벨** 워크플로우가 `bug`, `qa-manual`과 고른 심각도·우선순위·영역 라벨을 붙입니다. 패널 없이 쓸 때는 `.github/ISSUE_TEMPLATE/qa-manual.yml` 템플릿을 사용합니다.
5. 비밀번호·이메일·로그인 토큰은 기록하지 않으므로, 스크린샷·로그 파일은 GitHub 작성 화면에 직접 끌어다 넣습니다.

### 5-4. 포트폴리오 증빙으로 남길 것

| 증빙 | 어디서 | 포트폴리오 사용처 |
| --- | --- | --- |
| 정상 모드 통과 실행 + HTML 리포트 요약 | Actions 실행 링크, `playwright-report` 아티팩트 | README, 포트폴리오 PDF |
| 결함 모드 실패 실행 + Trace/스크린샷 | Actions 실행 링크, `test-results` 아티팩트 | README, 발표 자료 |
| GitHub Issues 3건 (라벨·분류·본문·재실패 코멘트) | `https://github.com/<user>/booking-qa-demo/issues` | 이력서/포트폴리오의 **체험 링크** |
| 수동 검증 제보 이슈 (`[QA-MANUAL]`, `qa-manual`) | 같은 Issues 탭 | 수동 검증 증빙 |
| 공개 체험 링크 | `https://<user>.github.io/booking-qa-demo/` 및 `/?bug=1,2,3`, `/?qa=1` | 이력서/README |
| 추적성 표 (요구사항 → TC → 자동화 테스트 → BUG → GitHub Issue) | README | PDF |

> 공개 GitHub Issues는 면접관에게 보이는 공개 자료입니다. 이슈 본문/로그에 토큰·이메일·내부 경로 등 민감 정보가 없는지 확인하세요. 스크립트는 토큰과 이메일을 로그와 본문 어디에도 남기지 않습니다.

---

## 6. 트러블슈팅

| 증상 | 원인 / 해결 |
| --- | --- |
| Actions에 워크플로우가 보이지 않음 | `workflow_dispatch` 워크플로우는 **기본 브랜치(main)** 에 파일이 있어야 목록에 뜹니다. `qa.yml` 을 main에 머지하세요. |
| `npm ci` 실패 | `package-lock.json` 이 없으면 워크플로우가 `npm install` 로 대체합니다. lock 파일이 있다면 `package.json` 과 같은 커밋인지 확인. |
| Playwright 브라우저 오류 | `npx playwright install --with-deps chromium` 단계가 로그에 있는지 확인. 다른 브라우저 프로젝트를 쓰면 `playwright.config` 의 projects 이름을 맞추거나 설치 명령에 추가. |
| 테스트가 전부 0건 실행됨 | `tests/` 경로와 `playwright.config` 의 `testDir` 확인. |
| `reporter` JSON 파일이 없음 (`리포트 파일이 없어 건너뜁니다`) | `playwright.config` 의 reporter 설정과 `PLAYWRIGHT_JSON_OUTPUT_NAME` 경로를 확인. 테스트가 실행 전에 죽은 경우에는 리포트가 없을 수 있음 — Actions 로그 확인. |
| GitHub API 403 | `GITHUB_TOKEN` 권한(`issues: write`) 확인. 포크 PR에서는 읽기 전용이라 등록할 수 없습니다. |
| GitHub API 404 | `GITHUB_REPOSITORY`(owner/repo) 이름과 저장소 공개 여부 확인. |
| GitHub API 422 | 라벨·필드 값이 거부됨. 저장소에 Issues 기능이 켜져 있는지, 라벨 이름이 유효한지 확인. |
| 중복 이슈가 계속 생김 | (1) 테스트 제목의 TC 번호가 바뀌지 않았는지 확인(라벨 `tc-XX` 로 매칭). (2) 이슈가 닫히면(closed) "열린 이슈"가 없으므로 다음 실패 때 새 이슈가 생성됩니다 — 시연 중에는 이슈를 열린 상태로 두세요. |
| 실패 리포트 단계가 건너뛰어짐 | 테스트가 실패했을 때만(`if: failure()`) 돕니다. workflow_dispatch의 `report_to_github` 가 false인지 확인. |

### 스크립트 환경변수 요약 (`report-to-github.mjs`)

| 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `REPORT_TO_GITHUB` | `true` | `false` 면 GitHub Issues 등록을 건너뜀 |
| `GITHUB_TOKEN`, `GITHUB_REPOSITORY` | Actions 자동 제공 | GitHub Issues API 인증/대상 |
| `REPORT_FILE` | `test-results/results.json` | Playwright JSON 리포트 경로 |
| `BASE_URL`, `TARGET_URL`, `BUG_MODE`, `RUN_URL` | Actions가 전달 | 이슈 본문에 기록 |
| `GITHUB_SHA`, `GITHUB_REF_NAME` | Actions가 전달 | 이슈 본문의 코드 버전 |
| `MAX_ERROR_CHARS` | `4000` | 오류 요약 1건에 담는 최대 글자 수 |
| `DRY_RUN` | `false` | 네트워크 호출 없이 계획·본문만 로그(로컬 검증용) |

로컬 문법/파싱 확인:

```bash
node --check scripts/report-to-github.mjs

# 리포트 파싱·본문 생성만 로컬에서 확인 (네트워크 호출 없음)
DRY_RUN=true REPORT_TO_GITHUB=true \
GITHUB_TOKEN=dummy GITHUB_REPOSITORY=agagtmdtlr/booking-qa-demo \
REPORT_FILE=test-results/results.json \
node scripts/report-to-github.mjs
```

---

## 7. 2027-01-03 목표일 전 체크리스트

### 데모 앱 · 테스트
- [ ] `booking-qa-demo` 공개 저장소 생성, GitHub Pages 배포 (`https://<user>.github.io/booking-qa-demo/`)
- [ ] 4개 화면(로그인/목록·검색·필터/상품 상세·예약/내 예약) + 경량 API 구현
- [ ] `?bug=1`, `?bug=2`, `?bug=3`, `?bug=1,2,3` 결함 스위치 동작 (면접관이 직접 재현 가능)
- [ ] Playwright E2E/API 테스트 TC-01~18 작성, 제목 또는 태그에 `TC-XX` 번호 포함
- [ ] `playwright.config`: `baseURL: process.env.BASE_URL`, `trace/screenshot/video` 실패 시 수집, reporter json+html
- [ ] 정상 모드 로컬 실행 전체 통과

### CI · GitHub Issues 연동
- [ ] `qa.yml` → `.github/workflows/qa.yml`, `report-to-github.mjs` → `scripts/report-to-github.mjs`, 문서 → `docs/`
- [ ] (선택) Repository Variable `QA_BASE_URL` 등록
- [ ] Settings > Pages 활성화, Issues 기능 켜짐
- [ ] `qa.yml` 의 `base_url` 기본값을 실제 Pages 주소로 수정
- [ ] 라벨 체계(`bug`, `qa-auto`, `tc-XX`, `severity:*`, `priority:*`, `area:*`, `qa-manual`) 확인

### 증빙 실행
- [ ] `workflow_dispatch` 정상 모드(`bug_mode` 빈 값) → 통과, HTML 리포트 아티팩트 확인
- [ ] `workflow_dispatch` 결함 모드 `1,2,3` → 실패 3건(TC-07, TC-09, TC-11) 확인
- [ ] GitHub Issues 이슈 3건 생성 + 라벨(`bug`, `qa-auto`, `tc-XX`, `severity:*`, `priority:*`, `area:*`) + 구조화된 본문 확인
- [ ] 같은 모드 재실행 → 새 이슈 없이 코멘트만 추가되는지 확인 (중복 방지 증빙)
- [ ] 공개 GitHub Issues 3건 확인 + 시크릿 창에서 로그인 없이 열리는지 확인
- [ ] 이슈/로그에 민감 정보(토큰·이메일·개인 경로) 없는지 점검
- [ ] `?qa=1` 패널로 수동 제보 이슈 1건 생성 → `qa-manual`, `severity:*`, `priority:*`, `area:*` 라벨 확인

### 포트폴리오 반영
- [ ] GitHub Issues 이슈 상세(라벨·분류·본문·코멘트) 캡처
- [ ] 10~20초 시연 GIF 제작 (정상 → `?bug=1,2,3` → Actions → GitHub Issues 생성)
- [ ] README에 파이프라인 다이어그램, 체험 링크(`/?bug=1,2,3`), GitHub Issues 링크, Actions 실행 링크, 추적성 표(요구사항→TC→테스트→GitHub Issue) 정리
- [ ] `docs/BUG_REPORTS.md` 에 BUG-01~03 기록 (심각도·우선순위·영향 범위·재현 절차·기대/실제·GitHub Issue 링크)
- [ ] 포트폴리오 PDF에 GitHub Issues 캡처·공개 링크 반영
- [ ] 최종 리허설: 새 브라우저(시크릿 창)에서 체험 링크, `?bug=1,2,3`, Issues 링크, Actions 링크 모두 열림 확인
- [ ] 2027-01-03까지 포트폴리오에 반영
