#!/usr/bin/env node
// =============================================================================
// report-to-github.mjs — Playwright 실패 리포트 → GitHub Issues
//
// 대상: SW QA 포트폴리오 — 가상 예약 스토어 QA 데모
// 요구사항: Node 18+ (전역 fetch 사용), 외부 패키지 0개
//
// 저장 위치: 저장소의 scripts/report-to-github.mjs
//
// 동작:
//   1) Playwright JSON 리포트(REPORT_FILE)에서 실패한 테스트만 추린다.
//      - 테스트 제목/태그/annotation의 TC 번호(예: "TC-09")를 label "tc-09" 로 변환
//      - expect.soft 로 생기는 중복 오류 블록과 다음 테스트 코드 조각을 정리해 오류 요약을 만든다.
//   2) TC_META 의 심각도·우선순위·영역·산정 이유·영향 범위로 이슈를 분류한다.
//      - 미등록 TC는 severity:major / priority:P1 / area:stability 기본값
//   3) 열린 동일 이슈(labels: qa-auto,tc-09)가 있으면 새로 만들지 않고 코멘트로
//      재실패 사실·실행 링크·오류 요약을 추가한다.
//      없으면 bug, qa-auto, tc-XX, severity:*, priority:*, area:* 라벨과 구조화된 본문으로
//      새 GitHub Issue를 만든다. (저장소에 없는 라벨은 자동 생성)
//   4) 처리 결과를 GitHub Actions Job Summary 표로 남긴다.
//
// 환경변수(민감 정보는 절대 하드코딩하지 않는다 — 전부 환경변수로만 읽는다):
//   선택: REPORT_TO_GITHUB(기본 true), GITHUB_TOKEN, GITHUB_REPOSITORY,
//         REPORT_FILE(기본 test-results/results.json),
//         BASE_URL, TARGET_URL, BUG_MODE, RUN_URL,
//         GITHUB_SHA, GITHUB_REF_NAME, GITHUB_SERVER_URL, GITHUB_RUN_ID,
//         MAX_ERROR_CHARS(기본 4000), DRY_RUN(기본 false)
//
// 로컬 확인 예:
//   DRY_RUN=true REPORT_FILE=test-results/results.json \
//     GITHUB_REPOSITORY=agagtmdtlr/booking-qa-demo GITHUB_TOKEN=dummy \
//     node scripts/report-to-github.mjs
// =============================================================================

import { existsSync } from 'node:fs';
import { appendFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// -----------------------------------------------------------------------------
// 1. 설정 (환경변수)
// -----------------------------------------------------------------------------

/** "false"/"0"/"no"/"off" 만 거짓으로 본다. 비어 있으면 기본값 사용. */
function envBool(value, defaultValue = true) {
  if (value === undefined || value === null || String(value).trim() === '') return defaultValue;
  return !/^(0|false|no|off)$/i.test(String(value).trim());
}

function derivedRunUrl() {
  const server = process.env.GITHUB_SERVER_URL || 'https://github.com';
  const repo = process.env.GITHUB_REPOSITORY || '';
  const runId = process.env.GITHUB_RUN_ID || '';
  if (repo && runId) return `${server}/${repo}/actions/runs/${runId}`;
  return process.env.RUN_URL || '';
}

const CFG = {
  reportFile: process.env.REPORT_FILE || 'test-results/results.json',
  baseUrl: process.env.BASE_URL || '',
  targetUrl: process.env.TARGET_URL || '',
  bugMode: (process.env.BUG_MODE || '').trim(),
  runUrl: process.env.RUN_URL || derivedRunUrl(),
  sha: process.env.GITHUB_SHA || '',
  refName: process.env.GITHUB_REF_NAME || '',

  reportToGithub: envBool(process.env.REPORT_TO_GITHUB, true),
  githubToken: (process.env.GITHUB_TOKEN || '').trim(),
  githubRepo: (process.env.GITHUB_REPOSITORY || '').trim(),

  maxErrorChars: Number(process.env.MAX_ERROR_CHARS || 4000),
  dryRun: envBool(process.env.DRY_RUN, false),
};

// 처리 중 오류가 하나라도 나면 종료 코드 1 (단, 설정 없음/리포트 없음은 건너뛰기로 0)
let hadErrors = false;

// -----------------------------------------------------------------------------
// 2. 분류 체계 — 라벨 정의와 TC 메타데이터
// -----------------------------------------------------------------------------

const SEVERITIES = {
  critical: {
    title: 'Critical',
    label: 'severity:critical',
    color: 'b60205',
    description: '매출·데이터 정합성 손상 또는 핵심 흐름 완전 차단',
  },
  major: {
    title: 'Major',
    label: 'severity:major',
    color: 'd93f0b',
    description: '주요 기능 오동작 또는 사용자 혼란 유발',
  },
  minor: {
    title: 'Minor',
    label: 'severity:minor',
    color: 'fbca04',
    description: '경미한 UI/문구/비핵심 문제',
  },
};

const PRIORITIES = {
  P0: { label: 'priority:P0', color: 'b60205', description: '즉시 수정 필요 (릴리즈 차단)' },
  P1: { label: 'priority:P1', color: 'd93f0b', description: '다음 배포 전 수정 필요' },
  P2: { label: 'priority:P2', color: '0e8a16', description: '일정 여유 시 개선' },
};

const AREAS = {
  booking: { label: 'area:booking', color: '1d76db', description: '예약 생성·정원·취소' },
  pricing: { label: 'area:pricing', color: '5319e7', description: '쿠폰·할인·결제 금액' },
  search: { label: 'area:search', color: '006b75', description: '검색·필터·정렬' },
  stability: { label: 'area:stability', color: 'c2e0c6', description: '콘솔 에러·404·반응형 안정성' },
};

const BASE_LABELS = {
  bug: { color: 'd73a4a', description: "버그·결함" },
  'qa-auto': { color: '0e8a16', description: 'Playwright CI가 실패 시 자동 등록·코멘트하는 이슈' },
};

const TC_LABEL_COLOR = 'bfd4f2';
const TC_LABEL_DESCRIPTIONS = {
  'tc-07': 'TC-07 카테고리 필터 유지 상태에서 키워드 검색',
  'tc-09': 'TC-09 잔여 정원 1명 슬롯에 2명 예약 시도',
  'tc-11': 'TC-11 2명 + 정액/정률 쿠폰 총액 검증',
  'tc-15': 'TC-15 모바일·데스크톱 주요 4화면 안정성 순회',
};

/**
 * 테스트 케이스별 분류 메타데이터.
 * - severity: 결과의 심각도 (손상 범위)
 * - priority: 수정 시점의 우선순위 (일정·릴리즈 기준)
 * - area: 영향 영역 라벨
 * - triageReason: 심각도·우선순위를 그렇게 산정한 이유
 * - impact: 영향 범위 (화면·API·데이터)
 * - preconditions / steps: 이슈 본문에 넣을 사전조건과 재현 스텝 (선택)
 */
const TC_META = {
  'tc-01': {
    severity: 'critical',
    priority: 'P0',
    area: 'booking',
    triageReason: '로그인이 막히면 예약·취소 등 핵심 흐름 전체가 시작되지 않는다.',
    impact: '로그인 화면(`LoginPage`)·`POST /api/auth/login`·세션 저장 전체.',
  },
  'tc-02': {
    severity: 'critical',
    priority: 'P0',
    area: 'booking',
    triageReason: '잘못된 비밀번호로 세션이 생기면 계정 인증이 우회된다.',
    impact: '로그인 화면(`LoginPage`)·`POST /api/auth/login`·세션 발급.',
  },
  'tc-03': {
    severity: 'critical',
    priority: 'P0',
    area: 'booking',
    triageReason: '비로그인 사용자가 예약 내역을 보거나 취소할 수 있으면 데이터가 노출·훼손된다.',
    impact: '예약 화면 접근 가드와 `GET/DELETE /api/bookings` 인증 검사 전체.',
  },
  'tc-04': {
    severity: 'major',
    priority: 'P1',
    area: 'search',
    triageReason: '카테고리 필터가 동작하지 않으면 원하지 않는 상품이 섞여 노출된다. 예약 자체는 가능하다.',
    impact: '목록 화면(`ListPage`)의 카테고리 필터와 `GET /api/items`의 `category` 처리.',
  },
  'tc-05': {
    severity: 'major',
    priority: 'P1',
    area: 'search',
    triageReason: '검색·정렬 결과가 틀리면 사용자가 원하는 상품을 찾지 못하고 다른 상품을 선택할 수 있다.',
    impact: '목록 화면(`ListPage`)의 검색·정렬과 `GET /api/items`의 `q`·`sort` 처리.',
  },
  'tc-06': {
    severity: 'minor',
    priority: 'P2',
    area: 'search',
    triageReason: '검색 결과가 없을 때의 안내 문구 문제로, 핵심 흐름은 막지 않는다.',
    impact: '목록 화면(`ListPage`)의 빈 결과 안내.',
  },
  'tc-07': {
    severity: 'major',
    priority: 'P1',
    area: 'search',
    triageReason:
      '예약 자체는 가능하지만 카테고리 필터가 풀려 필터와 다른 상품이 섞여 노출된다. 사용자가 조건을 잘못 이해하거나 다른 상품을 예약할 수 있으나 결제·재고 훼손은 없다.',
    impact:
      '목록 화면의 필터·검색 결과 전체. `GET /api/items`의 `q` 처리 시 `category` 조건이 누락된다(`app/src/server/handler.ts`의 `listItems`).',
    preconditions: ['카테고리 `클래스`를 선택한 상태에서 검색어 `제주`를 입력한다.'],
    steps: [
      '`/?bug=3`(또는 `?bug=1,2,3`)으로 접속한다.',
      '카테고리에서 `클래스`를 고른다.',
      '검색어에 `제주`를 입력한다.',
      '노출된 상품명과 카테고리를 확인한다.',
    ],
  },
  'tc-08': {
    severity: 'critical',
    priority: 'P0',
    area: 'booking',
    triageReason: '예약 확정은 서비스의 핵심 흐름으로, 완료 안내·정원 차감·내역 반영이 어긋나면 예약 데이터가 손상된다.',
    impact: '예약 생성(`DetailPage`)·`POST /api/bookings`·예약 내역(`BookingsPage`).',
  },
  'tc-09': {
    severity: 'critical',
    priority: 'P0',
    area: 'booking',
    triageReason:
      '잔여 정원을 넘는 예약이 확정되어 오버부킹이 발생한다. 현장에서 손님을 받을 수 없고 예약·잔여 정원 데이터의 정합성도 훼손된다.',
    impact:
      '화면 `app/src/client/pages/DetailPage.tsx`의 정원 초과 검사(경고·버튼 비활성화·마감 슬롯 비활성화)와 API `POST /api/bookings`(`app/src/server/handler.ts`의 `createBooking` 재고 검사)가 함께 누락된다. 예약 생성·잔여 정원·마감 슬롯 전체.',
    preconditions: [
      '`제주 돌담 도자기 클래스`의 내일 11:00 슬롯은 잔여 1명, 14:00 슬롯은 마감(0명) 상태다.',
      '11:00 슬롯을 고른 뒤 인원을 2명으로 올린다.',
    ],
    steps: [
      '로그인 후 `/?bug=1`(또는 `?bug=1,2,3`)로 접속한다.',
      '`제주 돌담 도자기 클래스` 상세를 연다.',
      '`잔여 1명`인 11:00 슬롯을 고르고 인원을 2명으로 올린다.',
      '`예약하기`를 누른다.',
      '같은 시나리오를 `POST /api/bookings`로도 호출한다.',
    ],
  },
  'tc-10': {
    severity: 'major',
    priority: 'P1',
    area: 'booking',
    triageReason: '인원 0명·과거 날짜 같은 유효하지 않은 예약이 차단되지 않으면 예약 데이터가 오염된다.',
    impact: '상품 상세(`DetailPage`)의 날짜·인원 유효성 검사와 예약 버튼 활성화 조건.',
  },
  'tc-11': {
    severity: 'critical',
    priority: 'P0',
    area: 'pricing',
    triageReason:
      '받아야 할 금액보다 적게 결제되어 직접적인 금전 손실이 발생한다. 정액·정률 할인이 인원수만큼 중복 적용된다.',
    impact:
      '화면과 API가 함께 쓰는 공용 계산 `app/src/shared/pricing.ts`의 `quote()` 오류로, 표시 금액과 응답 금액이 똑같이 틀어져 화면·API 값을 일치 비교하는 것만으로는 탐지할 수 없다. 할인·결제 금액·예약 내역 금액 전체. 인원이 1명이면 값이 같아 드러나지 않는다.',
    preconditions: [
      '`제주 돌담 도자기 클래스` 45,000원 × 2명 = 90,000원.',
      '쿠폰 `WELCOME5000`(5,000원 정액)과 `HARU10`(10% 정률)을 차례로 적용한다.',
    ],
    steps: [
      '로그인 후 `/?bug=2`(또는 `?bug=1,2,3`)로 접속한다.',
      '`제주 돌담 도자기 클래스`(45,000원)를 열고 인원을 2명으로 올린다.',
      '`WELCOME5000`을 적용한 뒤 `HARU10`으로 바꿔 적용한다.',
      '예약을 확정한다.',
      '같은 요청을 `POST /api/bookings`에 `couponCode`와 함께 호출한다.',
    ],
  },
  'tc-12': {
    severity: 'major',
    priority: 'P1',
    area: 'pricing',
    triageReason: '만료되거나 최소 금액에 못 미치는 쿠폰이 적용되면 할인 금액만큼 매출이 줄어든다.',
    impact: '쿠폰 검증(`pricing.ts`의 `checkCoupon`)과 상품 상세(`DetailPage`)의 쿠폰 안내.',
  },
  'tc-13': {
    severity: 'critical',
    priority: 'P0',
    area: 'booking',
    triageReason: '예약 취소·환불·정원 복구가 어긋나면 고객 환불과 재고 데이터가 함께 훼손된다.',
    impact: '예약 내역(`BookingsPage`)·`DELETE /api/bookings/:id`·잔여 정원 복구.',
  },
  'tc-14': {
    severity: 'major',
    priority: 'P1',
    area: 'booking',
    triageReason: '이미 취소된 예약을 다시 취소하면 잔여 정원이 중복 복구되어 재고가 실제보다 늘어난다.',
    impact: '`DELETE /api/bookings/:id`의 상태 검사와 잔여 정원 복구.',
  },
  'tc-15': {
    severity: 'minor',
    priority: 'P2',
    area: 'stability',
    triageReason:
      '핵심 예약 흐름의 기능 오류는 아니고 특정 환경·타이밍에서 드러나는 리소스 요청 실패·콘솔 경고·가로 스크롤 같은 안정성 문제다.',
    impact:
      '모바일(390×844)·데스크톱(1280×720)에서 로그인·목록·상세·내 예약 4개 화면을 순회하며 콘솔 에러, 4xx/5xx·요청 실패, 가로 스크롤을 점검한다.',
    preconditions: ['정상 모드 주소에서 로그인 후 4개 화면(로그인·목록·상세·내 예약)을 순회한다.'],
    steps: [
      '정상 모드 주소(`/`)로 접속한다.',
      '모바일(390×844)과 데스크톱(1280×720)에서 각각 로그인 → 목록 → 상세·예약 → 내 예약 순으로 이동한다.',
      '각 화면의 콘솔 에러, 4xx/5xx 응답, 요청 실패, 가로 스크롤을 기록한다.',
    ],
  },
  'tc-16': {
    severity: 'minor',
    priority: 'P2',
    area: 'stability',
    triageReason: '수동 검증용 제보 패널의 표시·유지 문제로, 서비스 기능과 무관하다.',
    impact: '`?qa=1` 이슈 제보 패널(`QaPanel`)의 표시 조건.',
  },
  'tc-17': {
    severity: 'major',
    priority: 'P1',
    area: 'stability',
    triageReason: '제보에 비밀번호·이메일·토큰 같은 민감 정보가 기록되면 공개 이슈로 유출될 수 있다.',
    impact: '제보 패널(`QaPanel`)의 자동 기록(`recorder.ts`)과 로그 파일.',
  },
  'tc-18': {
    severity: 'minor',
    priority: 'P2',
    area: 'stability',
    triageReason: '제보 내용이 이슈 작성 주소에 담기지 않거나 길이 제한을 넘는 문제로, 서비스 기능과 무관하다.',
    impact: '제보 패널(`QaPanel`)의 GitHub 이슈 작성 주소 생성(`report.ts`).',
  },
};

const DEFAULT_META = {
  severity: 'major',
  priority: 'P1',
  area: 'stability',
  triageReason:
    'TC_META에 등록되지 않은 테스트 케이스라 기본값(주요 기능 오동작·다음 배포 전 수정)으로 분류했다. 테스트 내용을 확인해 분류를 조정한다.',
  impact: '개별 테스트가 검증하는 화면·API 범위. 테스트 제목과 오류 요약을 참고한다.',
  preconditions: [],
  steps: [],
};

function metaFor(label) {
  const meta = TC_META[label] || DEFAULT_META;
  return {
    ...DEFAULT_META,
    ...meta,
  };
}

function labelsFor(ctx) {
  const meta = ctx.meta;
  const labels = [
    'bug',
    'qa-auto',
    ctx.label,
    (SEVERITIES[meta.severity] || SEVERITIES.major).label,
    (PRIORITIES[meta.priority] || PRIORITIES.P1).label,
    (AREAS[meta.area] || AREAS.stability).label,
  ];
  return [...new Set(labels)];
}

function labelDefinition(name) {
  if (BASE_LABELS[name]) return BASE_LABELS[name];
  if (name.startsWith('severity:')) {
    const s = SEVERITIES[name.slice('severity:'.length)];
    if (s) return { color: s.color, description: s.description };
  }
  if (name.startsWith('priority:')) {
    const p = PRIORITIES[name.slice('priority:'.length)];
    if (p) return { color: p.color, description: p.description };
  }
  if (name.startsWith('area:')) {
    const a = AREAS[name.slice('area:'.length)];
    if (a) return { color: a.color, description: a.description };
  }
  if (name.startsWith('tc-')) {
    return {
      color: TC_LABEL_COLOR,
      description: TC_LABEL_DESCRIPTIONS[name] || `테스트 케이스 ${name.toUpperCase()}`,
    };
  }
  return { color: 'ededed', description: '' };
}

// -----------------------------------------------------------------------------
// 3. 공통 유틸
// -----------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function log(message) {
  console.log(String(message));
}

function truncate(text, max) {
  const s = String(text ?? '');
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

const stripAnsi = (text) => String(text ?? '').replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '');

function nowKst() {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return `${kst.toISOString().slice(0, 19).replace('T', ' ')} KST (UTC ${now.toISOString().slice(0, 19)}Z)`;
}

/** URL에서 호스트/쿼리(혹시 모를 민감값)를 가려 로그용으로 짧게 만든다. */
function shortUrl(url) {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return String(url).split('?')[0];
  }
}

/** 실행 로그가 공개되므로 토큰은 일부도 남기지 않고 설정 여부만 알린다. */
function maskToken(token) {
  return token ? '(설정됨)' : '(없음)';
}

// -----------------------------------------------------------------------------
// 4. Playwright JSON 리포트 파싱과 오류 요약 정리
// -----------------------------------------------------------------------------

/**
 * Playwright JSON 리포트 구조:
 * { suites: [ { title, suites: [...], specs: [ { title, tags, tests: [ {
 *     projectName, status('expected'|'unexpected'|'flaky'|'skipped'),
 *     annotations: [{type, description}],
 *     results: [{ status('passed'|'failed'|'timedOut'|'interrupted'|'skipped'),
 *                 duration, error: {message, stack}, errors: [], attachments: [{name, contentType, path}] }]
 * } ] } ] } ] }
 */
function collectFailedTests(report) {
  const failed = [];
  const seen = new Set();

  const walkSuite = (suite, trail) => {
    const suiteTitle = typeof suite?.title === 'string' ? suite.title.trim() : '';
    const nextTrail = suiteTitle ? [...trail, suiteTitle] : trail;

    for (const spec of suite?.specs || []) {
      for (const test of spec?.tests || []) {
        const results = Array.isArray(test.results) ? test.results : [];
        const failedResult =
          results.find((r) => ['failed', 'timedOut', 'interrupted'].includes(r?.status)) || null;
        const testStatus = test.status || results[results.length - 1]?.status || '';
        const isFailed = Boolean(failedResult) || ['unexpected', 'failed', 'timedOut', 'interrupted'].includes(testStatus);
        if (!isFailed) continue;

        const result = failedResult || results[results.length - 1] || {};
        const title = spec.title || test.title || '(제목 없음)';
        const titlePath = [...nextTrail, title].filter(Boolean).join(' › ');
        const projectName = test.projectName || spec.projectName || '';
        const dedupeKey = `${projectName}::${titlePath}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        failed.push({
          title,
          titlePath,
          projectName,
          status: result.status || testStatus || 'failed',
          duration: result.duration || 0,
          tags: [...(spec.tags || []), ...(test.tags || [])].map(String),
          annotations: [...(spec.annotations || []), ...(test.annotations || [])],
          error: result.error || null,
          errors: Array.isArray(result.errors) ? result.errors : [],
          attachments: Array.isArray(result.attachments) ? result.attachments : [],
          retry: result.retry ?? 0,
        });
      }
    }

    for (const child of suite?.suites || []) walkSuite(child, nextTrail);
  };

  for (const suite of report?.suites || []) walkSuite(suite, []);
  return failed;
}

/** 테스트에서 TC 번호(TC-09 → tc-09)를 뽑는다. 없으면 제목 해시로 안정적인 label 생성. */
function extractIdentity(failure) {
  const annotationText = (failure.annotations || [])
    .map((a) => `${a?.type || ''} ${a?.description || ''}`)
    .join(' ');
  const haystack = [failure.title, failure.titlePath, ...(failure.tags || []), annotationText].join(' ');

  const match = haystack.match(/\bTC[\s_:-]*0*(\d{1,3})\b/i);
  if (match) {
    const num = String(Number(match[1])).padStart(2, '0');
    return { tcId: `TC-${num}`, label: `tc-${num}` };
  }
  const hash = createHash('sha1').update(failure.titlePath).digest('hex').slice(0, 8);
  return { tcId: `TC-NA-${hash}`, label: `tc-na-${hash}` };
}

/** 테스트에 남긴 기대 결과 annotation (type: 'expected' | '기대결과') */
function expectedFrom(failure) {
  const found = (failure.annotations || []).find((a) =>
    /^(expected|기대\s*결과)$/i.test(String(a?.type || '').trim()),
  );
  return found?.description ? String(found.description).trim() : '';
}

const ERROR_BLOCK_START = /^(?:Error|TimeoutError|AssertionError)\b|^Test timeout of \d+ms exceeded/;
/** 코드 프레임에 섞여 나오는 다음 테스트 선언 줄 (예: `22 | test('[TC-11] ...`, `5 | test.describe('...`) */
const NEXT_TEST_DECLARATION = /\btest(?:\.(?:describe|beforeEach|afterEach|only|skip|fixme|use))?\s*\(/;

/**
 * expect.soft 오류 메시지는 여러 `Error:` 블록이 한 문자열에 이어 붙는다.
 * `Error:` 줄을 기준으로 블록을 나눈다.
 */
function splitErrorBlocks(message) {
  const text = stripAnsi(message).replace(/\r\n?/g, '\n').trim();
  if (!text) return [];
  const blocks = [];
  let current = null;
  for (const line of text.split('\n')) {
    if (ERROR_BLOCK_START.test(line)) {
      if (current) blocks.push(current.join('\n'));
      current = [line];
    } else if (current) {
      current.push(line);
    } else {
      current = [line];
    }
  }
  if (current) blocks.push(current.join('\n'));
  return blocks;
}

/**
 * 코드 프레임에서 다음 테스트 코드 조각을 잘라낸다.
 * 예) `  20 | });` 다음의 `  22 | test('[TC-11] API: ...` 줄과 그 이후 줄은 오류와 관계없다.
 */
function cleanErrorBlock(block) {
  const out = [];
  let cutting = false;
  for (const line of block.split('\n')) {
    if (/^\s+at\s/.test(line)) {
      cutting = false;
      out.push(line);
      continue;
    }
    if (/^\s*>?\s*\d*\s*\|/.test(line)) {
      if (cutting) continue;
      const pipe = line.indexOf('|');
      const code = line.slice(pipe + 1);
      if (NEXT_TEST_DECLARATION.test(code)) {
        cutting = true;
        continue;
      }
      out.push(line);
      continue;
    }
    if (cutting) continue;
    out.push(line);
  }
  while (out.length && out[out.length - 1].trim() === '') out.pop();
  return out.join('\n').trim();
}

/** 코드 프레임·스택 위치를 뺀 오류 본문 — 같은 오류가 반복됐는지 비교하는 지문. */
function errorFingerprint(cleaned) {
  return cleaned
    .split('\n')
    .filter((line) => !/^\s*>?\s*\d*\s*\|/.test(line) && !/^\s+at\s/.test(line))
    .join('\n')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasCodeFrame(text) {
  return text.split('\n').some((line) => /^\s*>?\s*\d+\s*\|/.test(line));
}

/**
 * expect.soft 중복 오류 블록을 하나만 남기고, 코드 프레임을 정리한 요약을 만든다.
 * Playwright는 soft 오류를 (1) 코드 프레임 없는 짧은 블록과 (2) 코드 프레임이 붙은 블록으로
 * 두 번 이어 붙이므로, 지문이 같으면 코드 프레임이 있는 더 자세한 블록을 남긴다.
 */
function errorSummary(failure) {
  const sources = [];
  const add = (value) => {
    const text = String(value ?? '').trim();
    if (text) sources.push(text);
  };
  add(failure.error?.message);
  for (const err of failure.errors || []) add(err?.message);
  if (!sources.length && failure.error?.value) add(String(failure.error.value));

  const blocks = [];
  const indexByKey = new Map();
  for (const source of sources) {
    for (const raw of splitErrorBlocks(source)) {
      const cleaned = cleanErrorBlock(raw);
      if (!cleaned) continue;
      const key = errorFingerprint(cleaned);
      if (!key) continue;
      if (indexByKey.has(key)) {
        const index = indexByKey.get(key);
        const existing = blocks[index];
        if (cleaned.length > existing.length && (hasCodeFrame(cleaned) || !hasCodeFrame(existing))) {
          blocks[index] = cleaned;
        }
        continue;
      }
      indexByKey.set(key, blocks.length);
      blocks.push(cleaned);
    }
  }
  const joined = blocks.join('\n\n');
  return joined ? truncate(joined, CFG.maxErrorChars) : `(오류 메시지 없음 — 상태: ${failure.status})`;
}

/** 같은 TC(label)로 묶는다. 한 TC가 여러 프로젝트(데스크톱/모바일)에서 실패해도 이슈 1건. */
function groupByLabel(failedTests) {
  const groups = new Map();
  for (const failure of failedTests) {
    const { tcId, label } = extractIdentity(failure);
    if (!groups.has(label)) {
      groups.set(label, { tcId, label, failures: [], meta: metaFor(label) });
    }
    groups.get(label).failures.push(failure);
  }
  return groups;
}

// -----------------------------------------------------------------------------
// 5. HTTP 헬퍼 (재시도·에러 메시지 정리)
// -----------------------------------------------------------------------------

function hintForStatus(status, service) {
  if (service === 'GitHub') {
    if (status === 401 || status === 403) return 'GITHUB_TOKEN 권한(issues: write)을 확인하세요. 포크 PR 실행에서는 쓰기 권한이 없습니다.';
    if (status === 404) return 'GITHUB_REPOSITORY(owner/repo) 이름과 저장소 공개 여부를 확인하세요.';
    if (status === 422) return '이슈 필드 값(라벨 등)이 거부되었습니다.';
  }
  if (status === 429) return '요청 한도(rate limit)에 걸렸습니다. 잠시 후 다시 시도하세요.';
  return '';
}

async function httpJson(url, { method = 'GET', headers = {}, body, service = 'HTTP', retries = 3 } = {}) {
  let lastError = null;

  for (let attempt = 1; attempt <= retries + 1; attempt += 1) {
    let res;
    try {
      res = await fetch(url, { method, headers, body });
    } catch (err) {
      lastError = err;
      if (attempt <= retries) {
        await sleep(500 * 2 ** (attempt - 1));
        continue;
      }
      throw new Error(`${service} 요청 실패 (${method} ${shortUrl(url)}): ${err.message}`);
    }

    if (res.ok) {
      const text = await res.text();
      if (!text) return {};
      try {
        return JSON.parse(text);
      } catch {
        return { raw: text };
      }
    }

    const detail = await res.text().catch(() => '');

    if ((res.status === 429 || res.status >= 500) && attempt <= retries) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 800 * 2 ** (attempt - 1);
      await sleep(waitMs);
      continue;
    }

    const hint = hintForStatus(res.status, service);
    const err = new Error(
      `${service} API 오류 ${res.status} ${res.statusText} (${method} ${shortUrl(url)})` +
        `${hint ? ` — ${hint}` : ''} ${detail.slice(0, 400)}`,
    );
    err.status = res.status;
    err.detail = detail;
    throw err;
  }
  throw lastError || new Error('알 수 없는 요청 오류');
}

function githubFetch(pathname, { method = 'GET', body } = {}) {
  return httpJson(`https://api.github.com${pathname}`, {
    method,
    body,
    service: 'GitHub',
    headers: {
      Authorization: `Bearer ${CFG.githubToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'qa-demo-report-to-github',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

// -----------------------------------------------------------------------------
// 6. GitHub Issues 조회·라벨·등록
// -----------------------------------------------------------------------------

/** 같은 TC 라벨을 가진 열린 이슈를 찾는다. */
async function findOpenGithubIssue(label) {
  const query = new URLSearchParams({
    state: 'open',
    labels: `qa-auto,${label}`,
    per_page: '10',
  });
  const issues = await githubFetch(`/repos/${CFG.githubRepo}/issues?${query.toString()}`);
  if (!Array.isArray(issues)) return null;
  const found = issues.find((issue) => !issue.pull_request);
  return found ? found.number : null;
}

/** 저장소에 없는 라벨을 만든다. 이미 있으면 그대로 둔다 (색·설명은 저장소 설정을 따른다). */
async function ensureLabel(name) {
  const def = labelDefinition(name);
  try {
    await githubFetch(`/repos/${CFG.githubRepo}/labels/${encodeURIComponent(name)}`);
    return false;
  } catch (err) {
    if (err.status !== 404) throw err;
    await githubFetch(`/repos/${CFG.githubRepo}/labels`, {
      method: 'POST',
      body: JSON.stringify({ name, color: def.color, description: def.description }),
    });
    log(`  ✓ 라벨 생성: ${name}`);
    return true;
  }
}

function mdFence(text) {
  const body = String(text ?? '').replace(/\r\n?/g, '\n');
  const runs = body.match(/`+/g) || [];
  const size = Math.max(3, ...runs.map((run) => run.length + 1));
  const fence = '`'.repeat(size);
  return `${fence}text\n${body}\n${fence}`;
}

function inlineCode(text) {
  return `\`${String(text ?? '').replace(/`/g, "'").replace(/\|/g, '\\|')}\``;
}

/** 제목 앞에 이미 붙은 "TC-09" 를 떼어 요약 중복을 막는다. */
function stripTcPrefix(title) {
  return String(title)
    .replace(/^\s*\[?\s*TC[\s_:-]*0*\d{1,3}\s*\]?\s*[-:–—]?\s*/i, '')
    .trim();
}

function buildSummary(ctx) {
  const primary = ctx.failures[0];
  const title = stripTcPrefix(primary.title) || primary.title;
  return truncate(`[QA-AUTO] ${ctx.tcId} ${title}`, 250);
}

function testList(ctx) {
  return ctx.failures
    .map((failure) => inlineCode([failure.projectName, failure.titlePath].filter(Boolean).join(' · ')))
    .join('<br>');
}

function buildIssueMarkdown(ctx) {
  const meta = ctx.meta;
  const severity = SEVERITIES[meta.severity] || SEVERITIES.major;
  const priority = PRIORITIES[meta.priority] || PRIORITIES.P1;
  const area = AREAS[meta.area] || AREAS.stability;
  const primary = ctx.failures[0];
  const target = CFG.targetUrl || CFG.baseUrl || '(미지정)';
  const bugMode = CFG.bugMode ? `\`?bug=${CFG.bugMode}\`` : '없음 (정상 모드)';
  const lines = [];

  lines.push(`## ${ctx.tcId} 자동 실패 리포트`);
  lines.push('');
  lines.push('| 항목 | 내용 |');
  lines.push('| --- | --- |');
  lines.push(`| 테스트 케이스 | \`${ctx.tcId}\` |`);
  lines.push(`| 테스트 | ${testList(ctx)} |`);
  lines.push(`| 심각도 | **${severity.title}** · \`${severity.label}\` — ${severity.description} |`);
  lines.push(`| 우선순위 | **${meta.priority}** · \`${priority.label}\` — ${priority.description} |`);
  lines.push(`| 영역 | \`${area.label}\` — ${area.description} |`);
  lines.push(`| 대상 URL | ${target} |`);
  lines.push(`| 결함 모드 | ${bugMode} |`);
  lines.push(`| 감지 시각 | ${nowKst()} |`);
  if (CFG.runUrl) lines.push(`| 실행 로그·아티팩트 | [GitHub Actions 실행](${CFG.runUrl}) |`);
  lines.push('');

  lines.push('### 심각도·우선순위 산정 이유');
  lines.push('');
  lines.push(meta.triageReason);
  lines.push('');

  lines.push('### 영향 범위');
  lines.push('');
  lines.push(meta.impact);
  lines.push('');

  lines.push('### 사전조건');
  lines.push('');
  lines.push('- 환경: Chromium (Playwright), 1280×720 (모바일 TC는 390×844), ko-KR, Asia/Seoul');
  lines.push('- 테스트 계정: `demo@example.com` / `demo1234` (체험 계정)');
  lines.push(`- 대상 URL: ${target}`);
  lines.push(`- 결함 모드: ${bugMode}`);
  for (const item of meta.preconditions || []) lines.push(`- ${item}`);
  lines.push('');

  if ((meta.steps || []).length) {
    lines.push('### 재현 스텝');
    lines.push('');
    meta.steps.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
    lines.push('');
  }

  lines.push('### 기대 결과');
  lines.push('');
  lines.push(expectedFrom(primary) || `docs/SPEC_AND_TC.md 의 ${ctx.tcId} 기대 결과를 참고한다.`);
  lines.push('');

  lines.push('### 실제 결과');
  lines.push('');
  for (const failure of ctx.failures) {
    const tag = [failure.projectName, failure.status].filter(Boolean).join(' · ');
    lines.push(`- **${tag}** — ${failure.title}`);
  }
  lines.push('');

  lines.push('### 오류 요약');
  lines.push('');
  for (const failure of ctx.failures) {
    if (ctx.failures.length > 1) {
      const tag = [failure.projectName, failure.status].filter(Boolean).join(' · ');
      lines.push(`**${tag}** — ${failure.title}`);
      lines.push('');
    }
    lines.push(mdFence(errorSummary(failure)));
    lines.push('');
  }

  lines.push('### 증빙 위치');
  lines.push('');
  lines.push(
    '> 실패 스크린샷·Trace·HTML 리포트·results.json은 위 GitHub Actions 실행의 `playwright-report`, `test-results` 아티팩트에서 내려받을 수 있다.',
  );
  return lines.join('\n').trim();
}

function buildCommentMarkdown(ctx) {
  const meta = ctx.meta;
  const severity = SEVERITIES[meta.severity] || SEVERITIES.major;
  const priority = PRIORITIES[meta.priority] || PRIORITIES.P1;
  const area = AREAS[meta.area] || AREAS.stability;
  const target = CFG.targetUrl || CFG.baseUrl || '(미지정)';
  const bugMode = CFG.bugMode ? `\`?bug=${CFG.bugMode}\`` : '없음 (정상 모드)';
  const lines = [];

  lines.push(`## ${ctx.tcId} 재실패 감지 (QA 자동)`);
  lines.push('');
  lines.push('같은 TC의 열린 이슈가 있어 새 이슈를 만들지 않고 이 코멘트로 재실패를 기록했다.');
  lines.push('');
  lines.push(`- **테스트**: ${testList(ctx)}`);
  lines.push(`- **분류**: \`${severity.label}\` · \`${priority.label}\` · \`${area.label}\``);
  lines.push(`- **대상 URL**: ${target}`);
  lines.push(`- **결함 모드**: ${bugMode}`);
  lines.push(`- **감지 시각**: ${nowKst()}`);
  if (CFG.sha || CFG.refName) {
    const parts = [];
    if (CFG.refName) parts.push(`브랜치/태그 ${CFG.refName}`);
    if (CFG.sha) parts.push(`커밋 ${CFG.sha.slice(0, 7)}`);
    lines.push(`- **코드 버전**: ${parts.join(' · ')}`);
  }
  if (CFG.runUrl) lines.push(`- **실행 로그·아티팩트**: [GitHub Actions 실행](${CFG.runUrl})`);
  lines.push('');
  lines.push('### 최신 오류 요약');
  lines.push('');
  for (const failure of ctx.failures) {
    if (ctx.failures.length > 1) {
      const tag = [failure.projectName, failure.status].filter(Boolean).join(' · ');
      lines.push(`**${tag}** — ${failure.title}`);
      lines.push('');
    }
    lines.push(mdFence(errorSummary(failure)));
    lines.push('');
  }
  return lines.join('\n').trim();
}

// -----------------------------------------------------------------------------
// 7. 실행 요약 (GitHub Actions Job Summary)
// -----------------------------------------------------------------------------

async function writeStepSummary(rows) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath || rows.length === 0) return;
  const cell = (value) => String(value || '').replace(/\|/g, '\\|');
  const lines = [
    '### QA 실패 리포트 처리 결과 — GitHub Issues',
    '',
    '| TC | 처리 | 라벨 | 비고 |',
    '| --- | --- | --- | --- |',
    ...rows.map((row) => `| ${row.tcId} | ${row.status} | ${cell((row.labels || []).join(', '))} | ${cell(row.detail)} |`),
    '',
    `생성 시각: ${nowKst()}`,
    '',
  ];
  try {
    await appendFile(summaryPath, `${lines.join('\n')}\n`, 'utf8');
  } catch (err) {
    log(`! Job Summary 작성 실패: ${err.message}`);
  }
}

// -----------------------------------------------------------------------------
// 8. 메인
// -----------------------------------------------------------------------------

function indentBlock(text) {
  return String(text)
    .split('\n')
    .map((line) => `    ${line}`)
    .join('\n');
}

async function processGroup(ctx) {
  const labels = labelsFor(ctx);
  const summary = buildSummary(ctx);
  const result = { tcId: ctx.tcId, status: 'skip', detail: '', labels };

  try {
    let existingNumber = null;
    if (CFG.dryRun) {
      log(`  [dry-run] GitHub Issues 조회: labels=qa-auto,${ctx.label}, state=open`);
    } else {
      existingNumber = await findOpenGithubIssue(ctx.label);
    }

    if (existingNumber) {
      const markdown = buildCommentMarkdown(ctx);
      log(`  • GitHub Issues #${existingNumber} 에 재실패 코멘트 추가`);
      if (CFG.dryRun) {
        log('  [dry-run] POST 코멘트 — 본문 미리보기:');
        log(indentBlock(markdown));
      } else {
        await githubFetch(`/repos/${CFG.githubRepo}/issues/${existingNumber}/comments`, {
          method: 'POST',
          body: JSON.stringify({ body: markdown }),
        });
      }
      result.status = 'GitHub 코멘트';
      result.detail = `#${existingNumber} 재실패 기록`;
    } else {
      const markdown = buildIssueMarkdown(ctx);
      log(`  • GitHub Issues 신규 이슈 생성: ${summary}`);
      if (CFG.dryRun) {
        log(`  [dry-run] 라벨 적용 예정: ${labels.join(', ')}`);
        for (const name of labels) {
          const def = labelDefinition(name);
          log(`    - ${name} (#${def.color}) ${def.description}`);
        }
        log('  [dry-run] 이슈 본문 미리보기:');
        log(indentBlock(markdown));
      } else {
        for (const name of labels) await ensureLabel(name);
        const created = await githubFetch(`/repos/${CFG.githubRepo}/issues`, {
          method: 'POST',
          body: JSON.stringify({ title: summary, body: markdown, labels }),
        });
        const url = created.html_url || (created.number ? `#${created.number}` : '');
        log(`    ✓ 생성: ${url}`);
        result.detail = url || '생성됨';
      }
      result.status = 'GitHub 신규';
    }
  } catch (err) {
    hadErrors = true;
    log(`  ! GitHub Issues 등록 실패(${ctx.tcId}): ${err.message}`);
    result.status = 'GitHub 실패';
    result.detail = err.message.slice(0, 120);
  }

  return result;
}

async function main() {
  log('=== Playwright 실패 리포트 → GitHub Issues ===');
  log(`리포트: ${CFG.reportFile}`);
  log(
    `설정: GitHub ${CFG.githubRepo || '(없음)'} / token=${maskToken(CFG.githubToken)} / ` +
      `report=${CFG.reportToGithub} / dryRun=${CFG.dryRun}`,
  );

  if (!existsSync(CFG.reportFile)) {
    log(`! 리포트 파일이 없어 건너뜁니다: ${CFG.reportFile}`);
    log('  (Playwright가 테스트를 시작하지 못한 경우일 수 있습니다. Actions 로그를 확인하세요.)');
    return;
  }

  let report;
  try {
    report = JSON.parse(await readFile(CFG.reportFile, 'utf8'));
  } catch (err) {
    log(`! JSON 리포트 파싱 실패(${CFG.reportFile}): ${err.message}`);
    process.exitCode = 1;
    return;
  }

  if (Array.isArray(report.errors) && report.errors.length > 0) {
    log(`! 리포트에 전역 오류 ${report.errors.length}건이 있습니다. (예: 설정/훅 오류)`);
  }

  const failedTests = collectFailedTests(report);
  const stats = report.stats
    ? ` (expected ${report.stats.expected ?? '?'} / unexpected ${report.stats.unexpected ?? '?'} / flaky ${report.stats.flaky ?? '?'} / skipped ${report.stats.skipped ?? '?'})`
    : '';
  log(`실패한 테스트: ${failedTests.length}건${stats}`);

  if (failedTests.length === 0) {
    log('실패한 테스트가 없어 등록할 리포트가 없습니다.');
    return;
  }

  const githubReady = CFG.reportToGithub && Boolean(CFG.githubToken && CFG.githubRepo);
  if (!CFG.reportToGithub) {
    log('! REPORT_TO_GITHUB=false 설정으로 GitHub Issues 등록을 건너뜁니다.');
    return;
  }
  if (!githubReady) {
    log('! GITHUB_TOKEN/GITHUB_REPOSITORY 가 없어 GitHub Issues 등록을 건너뜁니다.');
    return;
  }

  const groups = groupByLabel(failedTests);
  const rows = [];

  for (const ctx of groups.values()) {
    log('');
    log(`▶ ${ctx.tcId} (${ctx.label}) — 실패 ${ctx.failures.length}건 · ${ctx.meta.severity}/${ctx.meta.priority}/${ctx.meta.area}`);
    const row = await processGroup(ctx);
    rows.push(row);
  }

  log('');
  log('=== 처리 결과 요약 ===');
  for (const row of rows) log(`- ${row.tcId}: ${row.status}${row.detail ? ` (${row.detail})` : ''}`);

  await writeStepSummary(rows);

  if (hadErrors) {
    log('! 일부 등록에 실패했습니다. 위 로그의 오류 메시지를 확인하세요.');
    process.exitCode = 1;
  }
}

// 테스트 하네스에서 함수만 불러 쓸 수 있도록 QA_REPORT_LIBRARY=1 이면 main 을 실행하지 않는다.
if (process.env.QA_REPORT_LIBRARY !== '1') {
  main().catch((err) => {
    console.error(`! 예기치 못한 오류: ${err?.stack || err}`);
    process.exitCode = 1;
  });
}

export {
  CFG,
  TC_META,
  DEFAULT_META,
  SEVERITIES,
  PRIORITIES,
  AREAS,
  labelsFor,
  labelDefinition,
  metaFor,
  truncate,
  buildSummary,
  buildIssueMarkdown,
  buildCommentMarkdown,
  collectFailedTests,
  extractIdentity,
  expectedFrom,
  errorSummary,
  splitErrorBlocks,
  cleanErrorBlock,
  groupByLabel,
  githubFetch,
  ensureLabel,
};
