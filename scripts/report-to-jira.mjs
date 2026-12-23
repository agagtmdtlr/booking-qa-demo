#!/usr/bin/env node
// =============================================================================
// report-to-jira.mjs — Playwright 실패 리포트 → Jira Cloud REST API v3 + GitHub Issues
//
// 대상: SW QA 포트폴리오 — 가상 예약 스토어 QA 데모
// 요구사항: Node 18+ (전역 fetch / FormData / Blob 사용), 외부 패키지 0개
//
// 저장 위치: 저장소의 scripts/report-to-jira.mjs
//
// 동작:
//   1) Playwright JSON 리포트(REPORT_FILE)에서 실패한 테스트만 추린다.
//      - 테스트 제목/태그/annotation에서 TC 번호(예: "TC-09")를 뽑아 label "tc-09" 로 변환
//   2) Jira JQL로 "같은 TC + 열린 이슈"를 찾는다.
//        project = KEY AND labels = "tc-09" AND statusCategory != Done
//   3) 있으면 → 새로 만들지 않고 코멘트(ADF)로 재실패 사실·실행 URL·오류 요약 추가
//      없으면 → Bug 이슈 신규 생성(labels: qa-auto, tc-09) (설명은 ADF)
//   4) 실패 스크린샷이 있으면 이슈 첨부파일로 업로드 (X-Atlassian-Token: no-check)
//   5) MIRROR_TO_GITHUB=true(기본) 이면 같은 리포트를 공개 GitHub Issues에도 등록
//      (이미 열린 이슈가 있으면 코멘트 추가)
//
// 환경변수(민감 정보는 절대 하드코딩하지 않는다 — 전부 환경변수로만 읽는다):
//   필수(Jira 사용 시): JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN, JIRA_PROJECT_KEY
//   선택: JIRA_ISSUE_TYPE(기본 Bug), REPORT_TO_JIRA(기본 true),
//         MIRROR_TO_GITHUB(기본 true), GITHUB_TOKEN, GITHUB_REPOSITORY,
//         REPORT_FILE(기본 test-results/results.json),
//         BASE_URL, TARGET_URL, BUG_MODE, RUN_URL,
//         GITHUB_SHA, GITHUB_REF_NAME, GITHUB_SERVER_URL, GITHUB_RUN_ID,
//         ATTACH_TRACE(기본 false — trace.zip은 용량이 커서 기본 미첨부),
//         MAX_ATTACHMENT_BYTES(기본 10485760 = 10MB), DRY_RUN(기본 false)
//
// 로컬 확인 예:
//   DRY_RUN=true MIRROR_TO_GITHUB=false REPORT_FILE=test-results/results.json \
//     node scripts/report-to-jira.mjs
// =============================================================================

import { existsSync } from 'node:fs';
import { appendFile, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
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

  jiraBaseUrl: (process.env.JIRA_BASE_URL || '').trim().replace(/\/+$/, ''),
  jiraEmail: (process.env.JIRA_EMAIL || '').trim(),
  jiraToken: (process.env.JIRA_API_TOKEN || '').trim(),
  jiraProjectKey: (process.env.JIRA_PROJECT_KEY || '').trim(),
  jiraIssueType: (process.env.JIRA_ISSUE_TYPE || 'Bug').trim(),
  reportToJira: envBool(process.env.REPORT_TO_JIRA, true),

  mirrorToGithub: envBool(process.env.MIRROR_TO_GITHUB, true),
  githubToken: (process.env.GITHUB_TOKEN || '').trim(),
  githubRepo: (process.env.GITHUB_REPOSITORY || '').trim(),

  attachTrace: envBool(process.env.ATTACH_TRACE, false),
  maxAttachmentBytes: Number(process.env.MAX_ATTACHMENT_BYTES || 10 * 1024 * 1024),
  maxAttachmentsPerIssue: 10,
  maxErrorChars: 4000,

  dryRun: envBool(process.env.DRY_RUN, false),
};

// 처리 중 오류가 하나라도 나면 종료 코드 1 (단, 설정 없음/리포트 없음은 건너뛰기로 0)
let hadErrors = false;

// -----------------------------------------------------------------------------
// 2. 공통 유틸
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

/** ADF 텍스트에 허용되지 않는 제어문자를 제거한다. multiline=true면 줄바꿈/탭은 유지. */
function cleanText(text, multiline = false) {
  let s = String(text ?? '').replace(/\r\n?/g, '\n');
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (!multiline) s = s.replace(/\s*\n\s*/g, ' ');
  return s;
}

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

function maskToken(token) {
  if (!token) return '(없음)';
  return token.length <= 8 ? '***' : `${token.slice(0, 3)}***${token.slice(-2)}`;
}

// -----------------------------------------------------------------------------
// 3. Playwright JSON 리포트 파싱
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

function errorSummary(failure) {
  const messages = [];
  const push = (value) => {
    const text = stripAnsi(value).trim();
    if (text && !messages.includes(text)) messages.push(text);
  };
  push(failure.error?.message);
  for (const err of failure.errors || []) push(err?.message);
  if (!messages.length && failure.error?.value) push(String(failure.error.value));
  return messages.join('\n\n') || `(오류 메시지 없음 — 상태: ${failure.status})`;
}

/** 같은 TC(label)로 묶는다. 한 TC가 여러 프로젝트(데스크톱/모바일)에서 실패해도 이슈 1건. */
function groupByLabel(failedTests) {
  const groups = new Map();
  for (const failure of failedTests) {
    const { tcId, label } = extractIdentity(failure);
    if (!groups.has(label)) groups.set(label, { tcId, label, failures: [] });
    groups.get(label).failures.push(failure);
  }
  return groups;
}

/** 이슈에 첨부할 실패 파일(스크린샷·영상·텍스트)만 고른다. Trace zip은 기본 제외. */
function selectAttachments(failures) {
  const picked = [];
  const seenPaths = new Set();

  for (const failure of failures) {
    for (const attachment of failure.attachments || []) {
      if (!attachment || !attachment.path) continue;
      const filePath = attachment.path;
      if (seenPaths.has(filePath)) continue;

      const contentType = String(attachment.contentType || '').toLowerCase();
      const baseName = path.basename(filePath);
      const name = String(attachment.name || baseName);
      const isImage = contentType.startsWith('image/');
      const isVideo = contentType.startsWith('video/');
      const isText = contentType.startsWith('text/') || /\.(txt|log|json)$/i.test(filePath);
      const isTrace = /trace/i.test(name) || /\.zip$/i.test(filePath);

      if (isTrace && !CFG.attachTrace) continue;
      if (!(isImage || isVideo || isText || (isTrace && CFG.attachTrace))) continue;

      seenPaths.add(filePath);
      // 같은 이름(예: test-failed-1.png)이 여러 테스트에 있을 수 있어, 디렉터리명을 앞에 붙여 충돌을 피한다.
      const parentDir = path.basename(path.dirname(filePath));
      const filename =
        parentDir && parentDir !== '.' ? `${parentDir.slice(0, 60)}__${baseName}` : baseName;
      picked.push({
        path: filePath,
        name,
        filename: sanitizeFileName(filename),
        contentType: attachment.contentType || guessContentType(filePath),
      });
    }
  }
  return picked.slice(0, CFG.maxAttachmentsPerIssue);
}

function guessContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.md' || ext === '.txt' || ext === '.log') return 'text/plain';
  if (ext === '.json') return 'application/json';
  if (ext === '.zip') return 'application/zip';
  return 'application/octet-stream';
}

function sanitizeFileName(name) {
  return String(name).replace(/[^\w.\-가-힣]+/g, '_').slice(-150);
}

// -----------------------------------------------------------------------------
// 4. Atlassian Document Format (ADF) 빌더
// -----------------------------------------------------------------------------

function adfText(text, marks) {
  const node = { type: 'text', text: cleanText(text) || '-' };
  if (marks) node.marks = marks;
  return node;
}

function adfLink(text, href) {
  return { type: 'text', text: cleanText(text) || href, marks: [{ type: 'link', attrs: { href } }] };
}

function adfParagraph(content) {
  const nodes = Array.isArray(content) ? content : [adfText(content)];
  return { type: 'paragraph', content: nodes };
}

function adfHeading(level, text) {
  return { type: 'heading', attrs: { level }, content: [adfText(text)] };
}

function adfBulletList(items) {
  return {
    type: 'bulletList',
    content: items.map((item) => ({
      type: 'listItem',
      content: [adfParagraph(Array.isArray(item) ? item : [adfText(item)])],
    })),
  };
}

function adfCodeBlock(text, language = 'text') {
  const body = truncate(cleanText(text, true), CFG.maxErrorChars) || '(비어 있음)';
  return { type: 'codeBlock', attrs: { language }, content: [{ type: 'text', text: body }] };
}

function adfDoc(content) {
  return { type: 'doc', version: 1, content };
}

/** 공통: 실행 환경 bullet 목록 */
function buildEnvBullets(ctx) {
  const items = [];
  items.push([adfText('TC ID: '), adfText(ctx.tcId)]);
  items.push([adfText('테스트: '), adfText(ctx.failures[0].titlePath)]);

  const projects = [...new Set(ctx.failures.map((f) => f.projectName).filter(Boolean))];
  if (ctx.failures.length > 1) {
    items.push([adfText(`실패 항목: ${ctx.failures.length}건${projects.length ? ` (${projects.join(', ')})` : ''}`)]);
  }
  items.push([adfText('실행 시각: '), adfText(nowKst())]);
  items.push([adfText('대상 URL: '), adfText(CFG.targetUrl || CFG.baseUrl || '(미지정)')]);
  items.push([adfText('결함 모드(?bug=): '), adfText(CFG.bugMode || '없음 (정상 모드)')]);
  if (CFG.sha || CFG.refName) {
    const parts = [];
    if (CFG.refName) parts.push(`브랜치/태그 ${CFG.refName}`);
    if (CFG.sha) parts.push(`커밋 ${CFG.sha.slice(0, 7)}`);
    items.push([adfText(`코드 버전: ${parts.join(' · ')}`)]);
  }
  if (CFG.runUrl) {
    items.push([adfText('실행 로그·아티팩트: '), adfLink('GitHub Actions 실행 페이지', CFG.runUrl)]);
  }
  return items;
}

function buildIssueDescriptionAdf(ctx) {
  const primary = ctx.failures[0];
  const content = [];

  content.push(adfHeading(3, '실패 요약'));
  content.push(adfBulletList(buildEnvBullets(ctx)));
  content.push(adfBulletList([[adfText(`상태: ${[...new Set(ctx.failures.map((f) => f.status))].join(', ')}`)]]));

  content.push(adfHeading(3, '기대 결과'));
  const expected = expectedFrom(primary);
  content.push(
    adfParagraph(
      expected ||
        `SPEC_AND_TC.md 의 ${ctx.tcId} 기대 결과를 참고하세요. (테스트에 { type: 'expected', description: '...' } annotation을 추가하면 자동으로 채워집니다.)`,
    ),
  );

  content.push(adfHeading(3, '실제 결과 / 오류 요약'));
  for (const failure of ctx.failures) {
    if (ctx.failures.length > 1) {
      const tag = [failure.projectName, failure.status].filter(Boolean).join(' · ');
      content.push(adfParagraph(`[${tag}] ${failure.titlePath}`));
    }
    content.push(adfCodeBlock(errorSummary(failure)));
  }

  content.push(adfHeading(3, '증빙 위치'));
  content.push(
    adfParagraph(
      '실패 스크린샷은 이 이슈의 첨부파일에, HTML 리포트·Trace·test-results 전체는 GitHub Actions 실행 페이지의 아티팩트(playwright-report, test-results)에 있습니다.',
    ),
  );

  return adfDoc(content);
}

function buildCommentAdf(ctx) {
  const content = [];
  content.push(adfHeading(4, `재실패 감지 — ${ctx.tcId} (QA 자동)`));
  content.push(adfBulletList(buildEnvBullets(ctx)));
  content.push(adfParagraph('같은 TC가 열린 이슈 상태에서 다시 실패하여 새 이슈를 만들지 않고 코멘트를 추가했습니다.'));
  content.push(adfParagraph('최신 오류 요약:'));
  for (const failure of ctx.failures) {
    if (ctx.failures.length > 1) {
      const tag = [failure.projectName, failure.status].filter(Boolean).join(' · ');
      content.push(adfParagraph(`[${tag}] ${failure.titlePath}`));
    }
    content.push(adfCodeBlock(errorSummary(failure)));
  }
  content.push(adfParagraph('최신 실패 스크린샷은 이 이슈의 첨부파일에 추가했습니다.'));
  return adfDoc(content);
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

function buildIssuePayload(ctx) {
  const primary = ctx.failures[0];
  const summary = buildSummary(ctx);
  return {
    fields: {
      project: { key: CFG.jiraProjectKey },
      issuetype: { name: CFG.jiraIssueType },
      summary,
      description: buildIssueDescriptionAdf(ctx),
      labels: ['qa-auto', ctx.label],
    },
  };
}

// -----------------------------------------------------------------------------
// 5. HTTP 헬퍼 (재시도·에러 메시지 정리)
// -----------------------------------------------------------------------------

function hintForStatus(status, service) {
  if (service === 'Jira') {
    if (status === 401) return 'JIRA_EMAIL / JIRA_API_TOKEN 을 확인하세요 (토큰 만료·오타).';
    if (status === 403) return '계정의 프로젝트 권한 또는 API 토큰 권한을 확인하세요.';
    if (status === 404) return 'JIRA_BASE_URL(https://<site>.atlassian.net)과 JIRA_PROJECT_KEY 를 확인하세요.';
    if (status === 400) return 'JQL/필드 오류 — 프로젝트 키, 이슈 타입 이름(JIRA_ISSUE_TYPE), 필수 필드를 확인하세요.';
    if (status === 413) return '첨부 파일이 너무 큽니다 (MAX_ATTACHMENT_BYTES 조정 필요).';
  }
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

function jiraFetch(pathname, opts = {}) {
  const url = `${CFG.jiraBaseUrl}${pathname}`;
  const auth = Buffer.from(`${CFG.jiraEmail}:${CFG.jiraToken}`).toString('base64');
  const isFormBody = typeof FormData !== 'undefined' && opts.body instanceof FormData;

  return httpJson(url, {
    ...opts,
    service: 'Jira',
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: 'application/json',
      ...(opts.body !== undefined && !isFormBody ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {}),
    },
  });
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
      'User-Agent': 'qa-demo-report-to-jira',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

// -----------------------------------------------------------------------------
// 6. Jira 조회·등록
// -----------------------------------------------------------------------------

/** 같은 TC 라벨을 가진 "완료되지 않은" 이슈를 찾는다. */
async function findOpenJiraIssue(label) {
  const project = CFG.jiraProjectKey.replace(/"/g, '\\"');
  const jql = `project = "${project}" AND labels = "${label}" AND statusCategory != Done ORDER BY created ASC`;

  try {
    // Jira Cloud의 최신 JQL 검색 엔드포인트 (기존 /rest/api/3/search 는 단계적 제거 예정)
    const res = await jiraFetch('/rest/api/3/search/jql', {
      method: 'POST',
      body: JSON.stringify({ jql, fields: ['summary', 'status', 'labels'], maxResults: 5 }),
    });
    return (res.issues || [])[0] || null;
  } catch (err) {
    if (![400, 404, 410].includes(err.status)) throw err;
    log('  · POST /rest/api/3/search/jql 사용 불가 — 구 /rest/api/3/search 로 재시도');
    const res = await jiraFetch(
      `/rest/api/3/search?jql=${encodeURIComponent(jql)}&fields=summary,status,labels&maxResults=5`,
    );
    return (res.issues || [])[0] || null;
  }
}

async function uploadJiraAttachments(issueKey, files) {
  const uploaded = [];
  for (const file of files) {
    try {
      if (!existsSync(file.path)) continue;
      const info = await stat(file.path);
      if (!info.isFile() || info.size === 0) continue;

      if (info.size > CFG.maxAttachmentBytes) {
        log(
          `  ! 첨부 건너뜀(용량 ${(info.size / 1048576).toFixed(1)}MB > ${(CFG.maxAttachmentBytes / 1048576).toFixed(0)}MB): ${file.filename}`,
        );
        continue;
      }

      if (CFG.dryRun) {
        log(`  [dry-run] 첨부 예정: ${issueKey} ← ${file.filename} (${info.size}B, ${file.contentType})`);
        uploaded.push(file.filename);
        continue;
      }

      const buffer = await readFile(file.path);
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: file.contentType }), file.filename);

      await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/attachments`, {
        method: 'POST',
        body: form,
        headers: { 'X-Atlassian-Token': 'no-check' },
      });
      uploaded.push(file.filename);
      log(`  ✓ 첨부: ${file.filename} → ${issueKey}`);
    } catch (err) {
      hadErrors = true;
      log(`  ! 첨부 실패(${file.filename}): ${err.message}`);
    }
  }
  return uploaded;
}

// -----------------------------------------------------------------------------
// 7. GitHub Issues 미러링
// -----------------------------------------------------------------------------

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

function mdFence(text) {
  const body = String(text ?? '').replace(/\r\n?/g, '\n');
  const runs = body.match(/`+/g) || [];
  const size = Math.max(3, ...runs.map((run) => run.length + 1));
  const fence = '`'.repeat(size);
  return `${fence}text\n${body}\n${fence}`;
}

function buildGithubMarkdown(ctx, jiraKey) {
  const primary = ctx.failures[0];
  const lines = [];

  lines.push(`## ${ctx.tcId} 자동 실패 리포트`);
  lines.push('');
  lines.push(`- **테스트**: \`${String(primary.titlePath).replace(/`/g, "'")}\``);
  lines.push(`- **대상 URL**: ${CFG.targetUrl || CFG.baseUrl || '(미지정)'}`);
  lines.push(`- **결함 모드**: ${CFG.bugMode ? `\`?bug=${CFG.bugMode}\`` : '없음 (정상 모드)'}`);
  lines.push(`- **감지 시각**: ${nowKst()}`);
  if (CFG.runUrl) lines.push(`- **실행 로그·아티팩트**: [GitHub Actions 실행](${CFG.runUrl})`);
  if (jiraKey && CFG.jiraBaseUrl) lines.push(`- **Jira 이슈**: [${jiraKey}](${CFG.jiraBaseUrl}/browse/${jiraKey})`);
  lines.push('');

  const expected = expectedFrom(primary);
  if (expected) {
    lines.push('### 기대 결과');
    lines.push('');
    lines.push(expected);
    lines.push('');
  }

  lines.push('### 실제 결과 / 오류 요약');
  lines.push('');
  for (const failure of ctx.failures) {
    if (ctx.failures.length > 1) {
      const tag = [failure.projectName, failure.status].filter(Boolean).join(' · ');
      lines.push(`**${tag}** — ${failure.title}`);
    }
    lines.push(mdFence(errorSummary(failure)));
    lines.push('');
  }

  lines.push(
    '> 스크린샷·Trace·HTML 리포트는 위 Actions 실행의 `playwright-report`, `test-results` 아티팩트에서 내려받을 수 있습니다.',
  );
  return lines.join('\n');
}

// -----------------------------------------------------------------------------
// 8. 실행 요약 (GitHub Actions Job Summary)
// -----------------------------------------------------------------------------

async function writeStepSummary(rows) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath || rows.length === 0) return;
  const lines = [
    '### QA 실패 리포트 처리 결과',
    '',
    '| TC | 처리 | 비고 |',
    '| --- | --- | --- |',
    ...rows.map((row) => `| ${row.tcId} | ${row.status} | ${String(row.detail || '').replace(/\|/g, '\\|')} |`),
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
// 9. 메인
// -----------------------------------------------------------------------------

async function processGroup(ctx, targets) {
  const { jiraReady, githubReady } = targets;
  const summary = buildSummary(ctx);
  const attachments = selectAttachments(ctx.failures);
  let jiraKey = null;
  const result = { tcId: ctx.tcId, status: 'skip', detail: '' };

  // --- Jira Cloud ---
  if (jiraReady) {
    try {
      let existing = null;
      if (CFG.dryRun) {
        log(
          `  [dry-run] JQL: project = "${CFG.jiraProjectKey}" AND labels = "${ctx.label}" AND statusCategory != Done`,
        );
      } else {
        existing = await findOpenJiraIssue(ctx.label);
      }

      if (existing) {
        jiraKey = existing.key;
        log(`• ${ctx.tcId} (${ctx.label}) → 기존 열린 이슈 ${jiraKey} 에 재실패 코멘트 추가`);
        if (!CFG.dryRun) {
          await jiraFetch(`/rest/api/3/issue/${encodeURIComponent(jiraKey)}/comment`, {
            method: 'POST',
            body: JSON.stringify({ body: buildCommentAdf(ctx) }),
          });
        } else {
          log(`  [dry-run] POST /rest/api/3/issue/${jiraKey}/comment (ADF 코멘트)`);
        }
        await uploadJiraAttachments(jiraKey, attachments);
        result.status = 'Jira 코멘트';
        result.detail = `${jiraKey} 재실패 기록`;
      } else {
        log(`• ${ctx.tcId} (${ctx.label}) → 신규 Jira 이슈 생성`);
        if (CFG.dryRun) {
          log(
            `  [dry-run] POST /rest/api/3/issue (project=${CFG.jiraProjectKey}, type=${CFG.jiraIssueType}, labels=qa-auto,${ctx.label})`,
          );
          log(`  [dry-run] 요약: ${summary}`);
        } else {
          const created = await jiraFetch('/rest/api/3/issue', {
            method: 'POST',
            body: JSON.stringify(buildIssuePayload(ctx)),
          });
          jiraKey = created.key;
          log(`  ✓ 생성: ${jiraKey} (${CFG.jiraBaseUrl}/browse/${jiraKey})`);
        }
        await uploadJiraAttachments(jiraKey || 'DRY-RUN', attachments);
        result.status = 'Jira 신규';
        result.detail = jiraKey ? `${jiraKey} 생성` : 'dry-run';
      }
    } catch (err) {
      hadErrors = true;
      log(`  ! Jira 등록 실패(${ctx.tcId}): ${err.message}`);
      result.status = 'Jira 실패';
      result.detail = err.message.slice(0, 120);
    }
  }

  // --- 공개 GitHub Issues 미러링 ---
  if (githubReady) {
    try {
      const markdown = buildGithubMarkdown(ctx, jiraKey);
      let existingNumber = null;
      if (CFG.dryRun) {
        log(`  [dry-run] GitHub Issues 조회: labels=qa-auto,${ctx.label}, state=open`);
      } else {
        existingNumber = await findOpenGithubIssue(ctx.label);
      }

      if (existingNumber) {
        log(`  • GitHub Issues #${existingNumber} 에 재실패 코멘트 추가`);
        if (!CFG.dryRun) {
          await githubFetch(`/repos/${CFG.githubRepo}/issues/${existingNumber}/comments`, {
            method: 'POST',
            body: JSON.stringify({ body: markdown }),
          });
        }
        result.status = result.status === 'skip' ? 'GitHub 코멘트' : `${result.status} · GitHub 코멘트`;
      } else {
        log('  • GitHub Issues 신규 이슈 생성');
        if (!CFG.dryRun) {
          const created = await githubFetch(`/repos/${CFG.githubRepo}/issues`, {
            method: 'POST',
            body: JSON.stringify({ title: summary, body: markdown, labels: ['qa-auto', ctx.label] }),
          });
          const url = created.html_url || (created.number ? `#${created.number}` : '');
          log(`    ✓ 생성: ${url}`);
          result.detail = result.detail ? `${result.detail} · GH ${url}` : `GH ${url}`;
        }
        result.status = result.status === 'skip' ? 'GitHub 신규' : `${result.status} · GitHub 신규`;
      }
    } catch (err) {
      hadErrors = true;
      log(`  ! GitHub 미러링 실패(${ctx.tcId}): ${err.message}`);
    }
  }

  return result;
}

async function main() {
  log('=== Playwright 실패 리포트 → Jira Cloud / GitHub Issues ===');
  log(`리포트: ${CFG.reportFile}`);
  log(
    `설정: Jira ${CFG.jiraBaseUrl ? shortUrl(CFG.jiraBaseUrl) : '(미설정)'} / project=${CFG.jiraProjectKey || '(없음)'} / ` +
      `email=${CFG.jiraEmail ? maskEmail(CFG.jiraEmail) : '(없음)'} / token=${maskToken(CFG.jiraToken)} / ` +
      `GitHub ${CFG.githubRepo || '(없음)'} / token=${maskToken(CFG.githubToken)} / dryRun=${CFG.dryRun}`,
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

  const jiraReady =
    CFG.reportToJira && Boolean(CFG.jiraBaseUrl && CFG.jiraEmail && CFG.jiraToken && CFG.jiraProjectKey);
  const githubReady = CFG.mirrorToGithub && Boolean(CFG.githubToken && CFG.githubRepo);

  if (CFG.reportToJira && !jiraReady) {
    log('! Jira 설정(JIRA_BASE_URL/JIRA_EMAIL/JIRA_API_TOKEN/JIRA_PROJECT_KEY)이 일부 비어 있어 Jira 등록을 건너뜁니다.');
  }
  if (CFG.mirrorToGithub && !githubReady) {
    log('! GITHUB_TOKEN/GITHUB_REPOSITORY 가 없어 GitHub Issues 미러링을 건너뜁니다.');
  }
  if (!jiraReady && !githubReady) {
    log('등록할 대상이 없어 종료합니다.');
    return;
  }

  const groups = groupByLabel(failedTests);
  const rows = [];

  for (const ctx of groups.values()) {
    log('');
    log(`▶ ${ctx.tcId} (${ctx.label}) — 실패 ${ctx.failures.length}건`);
    const row = await processGroup(ctx, { jiraReady, githubReady });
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

function maskEmail(email) {
  const [local, domain] = String(email).split('@');
  if (!domain) return '***';
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}

// 테스트 하네스에서 함수만 불러 쓸 수 있도록 QA_REPORT_LIBRARY=1 이면 main 을 실행하지 않는다.
if (process.env.QA_REPORT_LIBRARY !== '1') {
  main().catch((err) => {
    console.error(`! 예기치 못한 오류: ${err?.stack || err}`);
    process.exitCode = 1;
  });
}

export {
  buildSummary,
  buildIssuePayload,
  buildCommentAdf,
  buildGithubMarkdown,
  collectFailedTests,
  extractIdentity,
};
