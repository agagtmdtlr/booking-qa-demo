# QA 데모 설정 가이드 — 예약 스토어 · Playwright · Jira Cloud 연동

> 대상: SW QA 포트폴리오 (목표일 **2027-01-03**)
> 흐름: **가상 예약 스토어(GitHub Pages) → Playwright 원격 테스트(GitHub Actions) → 실제 Jira Cloud 자동 등록 + 공개 GitHub Issues 병행**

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
└──────────────────────────────┬──────────────────────────────────────┘
                               │  workflow_dispatch (base_url, bug_mode)
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 2) GitHub Actions — Playwright 원격 E2E 검증                          │
│    BASE_URL=배포 주소, BUG_MODE="1,2,3" → TARGET_URL=?bug=1,2,3        │
│    npx playwright test --reporter=list,json,html                     │
│    · 실패 시 screenshot / trace / video 수집                          │
│    · 아티팩트 업로드: playwright-report/, test-results/               │
└──────────────────────────────┬──────────────────────────────────────┘
                               │  if: failure()
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 3) node scripts/report-to-jira.mjs  (Node 18+, 외부 패키지 0개)        │
│    ├─ Playwright JSON(test-results/results.json)에서 실패 TC만 추출    │
│    ├─ Jira Cloud REST API v3                                         │
│    │    · JQL: project=KEY AND labels="tc-XX" AND statusCategory!=Done│
│    │    · 있으면 → 중복 생성 없이 코멘트(ADF) + 스크린샷 첨부            │
│    │    · 없으면 → Bug 이슈 생성(labels: qa-auto, tc-XX) + 스크린샷 첨부 │
│    │    · 첨부: POST /rest/api/3/issue/{key}/attachments             │
│    │            (X-Atlassian-Token: no-check, FormData + Blob)       │
│    └─ 공개 GitHub Issues 미러링 (MIRROR_TO_GITHUB=true 기본)          │
│         · 열린 이슈 있으면 코멘트, 없으면 이슈 생성 (로그인 없이 열람 가능) │
└──────────────────────────────┬──────────────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│ 4) 포트폴리오 증빙                                                    │
│    · 실제 Jira 보드 캡처(이슈 3건 + 라벨 + 첨부 스크린샷 + 코멘트)      │
│    · 공개 GitHub Issues 링크 (면접관이 로그인 없이 클릭)                 │
│    · 정상 모드 통과 배지 + Actions 실행 로그 링크                       │
│    · 10~20초 시연 GIF (정상 → ?bug=1,2,3 → Jira 등록)                  │
└─────────────────────────────────────────────────────────────────────┘
```

### Jira Cloud 무료 플랜 제약 (미리 알아 둘 것)

| 항목 | 무료 플랜 내용 | 이 가이드의 대응 |
| --- | --- | --- |
| 비로그인 외부 공개(익명 열람) | **유료 전용** | 공개 GitHub Issues에 같은 리포트를 병행 등록 |
| 초대 사용자 | 최대 10명, 전원 관리자 권한 | Jira는 **캡처/GIF**로 증빙, 면접관 초대는 하지 않음 |
| REST API | 사용 가능 (API 토큰 인증) | GitHub Actions → REST API v3 자동 등록 |
| 자동화 실행 한도 | 월 100회 수준(무료) | 테스트 실행에는 영향 없음 (Jira 자동화 규칙만 해당) |

---

## 2. 파일 구성과 저장 위치

이 폴더(`취업준비 > QA 데모 (예약 스토어 · Jira 연동)`)의 4개 파일을 프로젝트 저장소에 아래 위치로 옮깁니다.

| 이 폴더의 파일 | 저장소 위치 | 역할 |
| --- | --- | --- |
| `SPEC_AND_TC.md` | `docs/SPEC_AND_TC.md` | 요구사항·의도적 결함 3종·TC 15건 표 |
| `qa.yml` | `.github/workflows/qa.yml` | GitHub Actions 워크플로우 |
| `report-to-jira.mjs` | `scripts/report-to-jira.mjs` | Playwright 실패 → Jira/GitHub Issues 등록 스크립트 |
| `README_SETUP.md` | `docs/README_SETUP.md` | 이 문서 |

> 저장소 구조는 `SPEC_AND_TC.md` 5장의 권장 구조(`app/`, `tests/`, `docs/`, `.github/workflows/`, `scripts/`)를 따른다고 가정합니다.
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
4. **기대 결과 자동 채우기(선택)** — 테스트에 annotation을 남기면 Jira 이슈의 "기대 결과"에 자동으로 들어갑니다.
   ```ts
   test('[TC-09] ...', async ({ page }, testInfo) => {
     testInfo.annotations.push({ type: 'expected', description: 'UI 차단 및 POST /api/bookings 409/400 반환' });
     ...
   });
   ```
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

## 3. Atlassian Jira Cloud 무료 플랜 가입 & API 토큰 발급

1. **무료 사이트 생성**
   - https://www.atlassian.com/software/jira/free 접속 → **Get it free** (또는 https://www.atlassian.com/software/jira/pricing 에서 Free 선택)
   - Atlassian 계정(이메일) 생성 → 사이트 이름 입력 (예: `qa-demo-park`) → 사이트 주소가 `https://qa-demo-park.atlassian.net` 형태로 만들어집니다.
2. **프로젝트 만들기**
   - Jira에서 **Spaces > Create space** → **Software development > Kanban**(또는 Scrum) 선택
     (Jira는 프로젝트를 Space, 이슈 타입을 Work type으로 부릅니다. 예전 화면이나 글에는 Project, Issue type으로 나옵니다.)
   - 이름: `예약 스토어 QA` / Key: **`QA`** (다른 키를 쓰면 `JIRA_PROJECT_KEY` 에 그 값을 그대로 넣습니다)
   - 만든 Space의 **Space settings > Work types** 에 **Bug** 가 있는지 확인 (없으면 **Add work type** 으로 추가). 이름이 다르면(예: 한국어 이름) 저장소 Variable `JIRA_ISSUE_TYPE` 에 그 이름을 그대로 넣습니다
3. **API 토큰 발급**
   - https://id.atlassian.com/manage-profile/security/api-tokens 접속 → **Create API token**
   - 이름: `qa-demo-ci` → 생성된 토큰을 **그 자리에서 복사** (다시 볼 수 없음)
   - **Create API token with scopes** 가 아니라 **Create API token** 을 고르세요. 스크립트는 사이트 주소(`https://<사이트>.atlassian.net`)로 호출하는데, scope 토큰은 `api.atlassian.com` 주소로만 쓸 수 있습니다.
   - 만료일은 1~365일 중에서 고릅니다. 포트폴리오를 보여 줄 기간보다 넉넉하게 잡고, 만료되면(Jira 401) 새로 발급해 Secret을 바꿉니다.
   - 토큰은 GitHub Secrets에만 저장하고 채팅·문서·커밋에 절대 남기지 않습니다.
4. **값 정리**

   | Secret 이름 | 값 예시 | 설명 |
   | --- | --- | --- |
   | `JIRA_BASE_URL` | `https://qa-demo-park.atlassian.net` | 사이트 주소 (끝에 `/` 없이) |
   | `JIRA_EMAIL` | `you@example.com` (Atlassian 가입 이메일) | Basic 인증의 사용자명 |
   | `JIRA_API_TOKEN` | (발급 직후 복사한 토큰) | 비밀번호 대신 사용 |
   | `JIRA_PROJECT_KEY` | `QA` | 프로젝트 Key (대문자, 공백 없음) |

---

## 4. GitHub Repository Secrets 설정

1. 저장소(예: `agagtmdtlr/booking-qa-demo`) → **Settings**
2. 왼쪽 메뉴 **Secrets and variables > Actions**
3. **Secrets** 탭 → **New repository secret** 로 아래 4개를 하나씩 등록

   | Name | Value |
   | --- | --- |
   | `JIRA_BASE_URL` | `https://<내-사이트>.atlassian.net` |
   | `JIRA_EMAIL` | Atlassian 로그인 이메일 |
   | `JIRA_API_TOKEN` | 발급한 API 토큰 |
   | `JIRA_PROJECT_KEY` | 예) `QA` |

4. **`GITHUB_TOKEN`** 은 GitHub Actions가 실행마다 자동 발급하는 기본 토큰이라 **Secret으로 새로 만들지 않아도 됩니다.** (`qa.yml` 의 `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}` 가 자동으로 채워집니다.)
   - 공개 GitHub Issues에 쓰려면 `qa.yml` 의 `permissions: issues: write` 가 필요합니다 — 이미 들어 있습니다.
   - 저장소의 **Settings > Actions > General > Workflow permissions** 가 기본값이어도 step/job의 `permissions` 선언이 우선합니다.
5. **Variables** 탭 → **New repository variable** (선택)
   - `QA_BASE_URL` = `https://<user>.github.io/booking-qa-demo/`
   - main 배포가 끝난 뒤 자동 실행할 때 사용할 기본 대상 URL입니다. (workflow_dispatch는 입력창 `base_url` 이 우선, pull_request는 러너에서 빌드한 스토어를 검증)
   - `JIRA_ISSUE_TYPE` = 결함용 작업 유형 이름 (기본 `Bug`, 이름이 다를 때만 등록)
6. 저장소 **Settings > Pages** → **Build and deployment > Source: GitHub Actions** (또는 데모 앱 배포 방식에 맞게) 로 GitHub Pages 활성화
7. 저장소 **Settings > General > Features > Issues** 체크 (공개 GitHub Issues 미러링용)
8. `qa.yml` 의 `workflow_dispatch` 기본값은 `https://agagtmdtlr.github.io/booking-qa-demo/` 입니다. Pages 주소가 다르면 수정하세요.
9. Pages 설정을 켠 뒤 **Actions > Deploy (GitHub Pages) > Run workflow** 로 첫 배포를 실행합니다. 배포가 끝나면 QA 워크플로우가 정상 모드로 이어서 실행됩니다.

---

## 5. 실행 및 증빙 수집 절차

### 5-1. 정상 모드 실행 (통과 배지·HTML 리포트)

1. 저장소 **Actions** 탭 → 왼쪽에서 **QA E2E (Playwright → Jira)** 선택
2. **Run workflow** 클릭
   - `base_url`: 실제 GitHub Pages 주소 (예: `https://agagtmdtlr.github.io/booking-qa-demo/`)
   - `bug_mode`: **비워 둠** (정상 모드)
   - `report_to_jira`: true
   - `mirror_to_github`: true
3. 실행 완료 후 확인
   - 초록 체크(통과) → Actions 탭 상단 배지용 URL 확보
   - 실행 페이지 하단 **Artifacts** → `playwright-report-…` 내려받아 `index.html` 열기 → 리포트 캡처
   - 증빙: 정상 모드 통과 화면 + HTML 리포트 요약 캡처

### 5-2. 결함 모드 실행 (실패 → Jira 자동 등록 → GitHub Issues)

1. 같은 워크플로우 **Run workflow**
   - `base_url`: 같은 Pages 주소
   - `bug_mode`: **`1,2,3`** (한 번에 3개 결함 검증)
     - 개별 재현: `1` → TC-09(BUG-01), `2` → TC-11(BUG-02), `3` → TC-07(BUG-03)
2. 실행이 **빨간색(실패)** 으로 끝나면 정상적인 것입니다.
3. 실행 페이지에서 순서대로 확인
   - **Artifacts**: `playwright-report-…`(실패 리포트 HTML), `test-results-…`(스크린샷·Trace·results.json)
   - **Job Summary**: `QA 실패 리포트 처리 결과` 표 (TC별 Jira 신규/코멘트 결과)
   - **로그**: `실패 리포트 → Jira Cloud · GitHub Issues` 단계에서 `✓ 생성: QA-1 …`, `✓ 첨부: …` 메시지 확인
4. **Jira 보드**에서 확인
   - 이슈 3건 생성 (`[QA-AUTO] TC-09 …`, `[QA-AUTO] TC-11 …`, `[QA-AUTO] TC-07 …`)
   - 라벨 `qa-auto`, `tc-09` 등
   - 본문: 실패 요약 / 기대 결과 / 실제 결과·오류 요약 / 증빙 위치 / 실행 로그 링크
   - 첨부파일: 실패 스크린샷 (filter-1.png 등)
5. **중복 방지 확인** — 같은 `bug_mode=1,2,3` 으로 **한 번 더** 실행
   - Jira에 새 이슈가 생기지 않고, 기존 이슈에 코멘트(`재실패 감지 — TC-XX (QA 자동)`)와 최신 스크린샷이 추가되는지 확인
   - GitHub Issues도 마찬가지로 새 이슈 대신 코멘트가 붙는지 확인
6. **공개 GitHub Issues 확인**
   - 저장소 **Issues** 탭에서 3건 확인 → **시크릿(로그아웃) 창**에서 열어 면접관이 로그인 없이 보이는지 확인
   - URL 예: `https://github.com/agagtmdtlr/booking-qa-demo/issues`

### 5-3. 포트폴리오 증빙으로 남길 것

| 증빙 | 어디서 | 포트폴리오 사용처 |
| --- | --- | --- |
| 정상 모드 통과 실행 + HTML 리포트 요약 | Actions 실행 링크, `playwright-report` 아티팩트 | README, 포트폴리오 PDF |
| 결함 모드 실패 실행 + Trace/스크린샷 | Actions 실행 링크, `test-results` 아티팩트 | README, 발표 자료 |
| Jira 보드 화면 (이슈 3건, 라벨, 상태) | Jira 보드 캡처 | PDF 1~2쪽 |
| Jira 이슈 상세 (본문 ADF + 스크린샷 첨부 + 재실패 코멘트) | Jira 이슈 상세 캡처 | PDF |
| 공개 GitHub Issues 링크 | `https://github.com/<user>/booking-qa-demo/issues` | 이력서/포트폴리오의 **체험 링크** |
| 공개 체험 링크 | `https://<user>.github.io/booking-qa-demo/` 및 `/?bug=1,2,3` | 이력서/README |
| 시연 GIF (10~20초) | 정상 → `?bug=1,2,3` → Actions 실행 → Jira 이슈 생성 화면 | README 최상단, PDF |
| 추적성 표 (요구사항 → TC → 자동화 테스트 → BUG → Jira 이슈) | README | PDF |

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
| Jira 401 | `JIRA_EMAIL` / `JIRA_API_TOKEN` 불일치. 토큰 재발급 후 Secret 갱신. |
| Jira 404 | `JIRA_BASE_URL` 에 `https://` 와 `.atlassian.net` 포함 여부, `JIRA_PROJECT_KEY` 대소문자 확인. |
| Jira 400 (이슈 생성) | 프로젝트에 `Bug` 이슈 타입이 없는 경우가 흔합니다. 저장소 Variable `JIRA_ISSUE_TYPE` 에 그 Space에 있는 작업 유형 이름을 넣으세요. 필수 필드(담당자 등)가 강제된 프로젝트/팀 관리 워크플로우면 필드 스킴을 기본값으로. |
| `POST /rest/api/3/search/jql` 실패 | 스크립트가 자동으로 구 `/rest/api/3/search` 로 재시도합니다. |
| 첨부가 안 붙음 | 파일이 없거나 0바이트, 또는 `MAX_ATTACHMENT_BYTES`(기본 10MB) 초과. Trace zip은 기본 미첨부 — 첨부하려면 `ATTACH_TRACE: 'true'` 를 env에 추가. |
| GitHub Issues mirror 권한 오류 (403) | 포크 PR에서 실행하면 `GITHUB_TOKEN` 이 읽기 전용입니다. 같은 저장소 브랜치/`workflow_dispatch` 로 실행하거나 fork PR은 `mirror_to_github` 를 끄세요. |
| 중복 이슈가 계속 생김 | (1) 테스트 제목의 TC 번호가 바뀌지 않았는지 확인(라벨 `tc-XX` 로 매칭). (2) Jira에서 이슈를 **Done 상태(완료)** 로 바꾸면 "열린 이슈"가 없으므로 다음 실패 때 새 이슈가 생성됩니다 — 포트폴리오 시연 중에는 이슈를 열린 상태로 두세요. |

### 스크립트 환경변수 요약 (`report-to-jira.mjs`)

| 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_PROJECT_KEY` | — | Jira 등록에 필수 (4개 모두 있어야 동작) |
| `JIRA_ISSUE_TYPE` | `Bug` | 생성할 이슈 타입 이름 |
| `REPORT_TO_JIRA` | `true` | `false` 면 Jira 건너뜀 |
| `MIRROR_TO_GITHUB` | `true` | 공개 GitHub Issues 미러링 |
| `GITHUB_TOKEN`, `GITHUB_REPOSITORY` | Actions 자동 제공 | GitHub Issues API 인증/대상 |
| `REPORT_FILE` | `test-results/results.json` | Playwright JSON 리포트 경로 |
| `BASE_URL`, `TARGET_URL`, `BUG_MODE`, `RUN_URL` | Actions가 전달 | 이슈 본문에 기록 |
| `ATTACH_TRACE` | `false` | `true` 면 trace.zip 도 첨부 |
| `MAX_ATTACHMENT_BYTES` | `10485760` | 첨부 1개 최대 크기 |
| `DRY_RUN` | `false` | 네트워크 호출 없이 계획만 로그(로컬 검증용) |

로컬 문법/파싱 확인:

```bash
node --check scripts/report-to-jira.mjs

# 리포트 파싱·ADF 생성만 로컬에서 확인 (네트워크 호출 없음)
DRY_RUN=true REPORT_TO_JIRA=true MIRROR_TO_GITHUB=false \
JIRA_BASE_URL=https://example.atlassian.net JIRA_EMAIL=you@example.com \
JIRA_API_TOKEN=dummy JIRA_PROJECT_KEY=QA \
REPORT_FILE=test-results/results.json \
node scripts/report-to-jira.mjs
```

---

## 7. 2027-01-03 목표일 전 체크리스트

### 데모 앱 · 테스트
- [ ] `booking-qa-demo` 공개 저장소 생성, GitHub Pages 배포 (`https://<user>.github.io/booking-qa-demo/`)
- [ ] 4개 화면(로그인/목록·검색·필터/상품 상세·예약/내 예약) + 경량 API 구현
- [ ] `?bug=1`, `?bug=2`, `?bug=3`, `?bug=1,2,3` 결함 스위치 동작 (면접관이 직접 재현 가능)
- [ ] Playwright E2E/API 테스트 15건(TC-01~15) 작성, 제목 또는 태그에 `TC-XX` 번호 포함
- [ ] `playwright.config`: `baseURL: process.env.BASE_URL`, `trace/screenshot/video` 실패 시 수집, reporter json+html
- [ ] 정상 모드 로컬 실행 전체 통과

### CI · Jira 연동
- [ ] `qa.yml` → `.github/workflows/qa.yml`, `report-to-jira.mjs` → `scripts/report-to-jira.mjs`, 문서 → `docs/`
- [ ] Atlassian Jira Cloud 무료 사이트 + 프로젝트(`QA`) + `Bug` 이슈 타입 확인
- [ ] API 토큰 발급 → GitHub Secrets 4개(`JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_PROJECT_KEY`) 등록
- [ ] (선택) Repository Variable `QA_BASE_URL` 등록
- [ ] Settings > Pages 활성화, Issues 기능 켜짐
- [ ] `qa.yml` 의 `base_url` 기본값을 실제 Pages 주소로 수정

### 증빙 실행
- [ ] `workflow_dispatch` 정상 모드(`bug_mode` 빈 값) → 통과, HTML 리포트 아티팩트 확인
- [ ] `workflow_dispatch` 결함 모드 `1,2,3` → 실패 3건(TC-07, TC-09, TC-11) 확인
- [ ] Jira 이슈 3건 생성 + 라벨(`qa-auto`, `tc-XX`) + 스크린샷 첨부 확인
- [ ] 같은 모드 재실행 → 새 이슈 없이 코멘트만 추가되는지 확인 (중복 방지 증빙)
- [ ] 공개 GitHub Issues 3건 미러링 확인 + 시크릿 창에서 로그인 없이 열리는지 확인
- [ ] 이슈/로그에 민감 정보(토큰·이메일·개인 경로) 없는지 점검

### 포트폴리오 반영
- [ ] Jira 보드 캡처 + 이슈 상세(첨부·코멘트) 캡처
- [ ] 10~20초 시연 GIF 제작 (정상 → `?bug=1,2,3` → Actions → Jira)
- [ ] README에 파이프라인 다이어그램, 체험 링크(`/?bug=1,2,3`), GitHub Issues 링크, Actions 실행 링크, 추적성 표(요구사항→TC→테스트→Jira 이슈) 정리
- [ ] `docs/BUG_REPORTS.md` 에 BUG-01~03 기록 (심각도/재현 절차/기대/실제/Jira 이슈 링크)
- [ ] 포트폴리오 PDF에 Jira 캡처·공개 링크 반영
- [ ] 최종 리허설: 새 브라우저(시크릿 창)에서 체험 링크, `?bug=1,2,3`, Issues 링크, Actions 링크 모두 열림 확인
- [ ] 2027-01-03까지 포트폴리오에 반영
