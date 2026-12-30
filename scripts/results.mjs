// 두 버전의 실행 기록(evidence.json)에 판정과 사양을 붙여 결과 파일 하나로 만든다.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { judge, worst } from './verdict.mjs';

const RELEASES = ['1.0', '1.1'];
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const LAYERS = { e2e: '화면', api: 'API' };

const SHOW = {
  status: (value) => ({ 201: '예약됨 (201)', 409: '거절 (409)' })[value] ?? value,
  won: (value) => (/^\d+$/.test(value) ? `${Number(value).toLocaleString('ko-KR')}원` : value),
  count: (value) => `${value}개`,
};

/**
 * 방법마다 적어 둔 시도(qa/spec.json의 tries)에 실제 실행 결과를 붙인다.
 * 설명과 테스트가 어긋나면 화면에 틀린 말이 나가므로 여기서 멈춘다.
 */
export function applyMethods(methods, cases) {
  return methods.map(({ tries, ...method }) => {
    const { runs } = cases.find((c) => c.id === method.case);
    return {
      ...method,
      tries: tries.map(({ name, layer, check, expected, format }) => {
        const actual = Object.fromEntries(
          Object.entries(runs).map(([version, { tests }]) => {
            const test = tests.find((t) => t.layer === layer);
            const step = test?.steps.find((s) => s.kind === 'check' && s.title === check);
            if (!step) {
              if (test?.verdict === 'pass') throw new Error(`${method.case} ${layer} 테스트에 없는 확인입니다: ${check}`);
              return [version, null];
            }
            if (step.ok) return [version, SHOW[format](expected)];
            const mismatch = test.mismatches.find((m) => m.label === check);
            if (mismatch && mismatch.expected !== expected) throw new Error(`${check}: 적어 둔 기대값(${expected})이 테스트(${mismatch.expected})와 다릅니다.`);
            return [version, mismatch ? SHOW[format](mismatch.actual) : null];
          }),
        );
        return { name, layer, expected: SHOW[format](expected), actual };
      }),
    };
  });
}

/** 테스트 파일의 해당 줄에서 시작하는 test(...) 하나를 그대로 꺼낸다. 끝은 같은 깊이의 "});"이다. */
export function blockAt(source, line) {
  const lines = source.split('\n').slice(line - 1);
  const indent = lines[0].match(/^\s*/)[0];
  const end = lines.indexOf(`${indent}});`);
  if (end < 0) throw new Error(`${line}번째 줄에서 시작하는 테스트의 끝을 찾지 못했습니다.`);
  return lines.slice(0, end + 1).map((text) => text.slice(indent.length)).join('\n');
}

/** 테스트 파일에서 TC 하나의 코드를 그대로 꺼낸다. */
export function sourceOf(id, source) {
  const start = source.indexOf(`test('[${id}]`);
  return start < 0 ? null : blockAt(source, source.slice(0, start).split('\n').length);
}

/** 테스트가 받아 쓰는 이름(fixture)과 그 코드가 있는 파일. tests/helpers/fixtures.ts와 같다. */
const FIXTURES = {
  page: null,
  auth: 'tests/features/auth.ts',
  search: 'tests/features/search.ts',
  booking: 'tests/features/booking.ts',
  pricing: 'tests/features/pricing.ts',
  qaPanel: 'tests/features/qa-panel.ts',
  api: 'tests/helpers/api.ts',
  memberApi: 'tests/helpers/api.ts',
  otherGuest: 'tests/helpers/api.ts',
};

/** 실제로 돌아간 테스트의 코드와, 그 테스트가 불러 쓰는 파일을 모은다. 테스트 코드 화면이 읽는다. */
export function collectCode(tests, readSource) {
  const files = {};
  const load = (file) => (files[file] ??= readSource(file));
  const seen = new Set();
  const list = [];
  for (const { title, layer, file, line } of tests) {
    // 화면 크기만 바꿔 여러 번 도는 테스트는 코드가 하나다.
    if (seen.has(`${file}:${line}`)) continue;
    seen.add(`${file}:${line}`);
    const source = readSource(file);
    const code = blockAt(source, line);
    const uses = new Set();
    for (const part of code.match(/async \(\{([^}]*)\}/)?.[1].split(',') ?? []) {
      const name = part.split(':')[0].trim();
      if (!(name in FIXTURES)) throw new Error(`${file}: ${name}이 어느 파일의 코드인지 적혀 있지 않습니다.`);
      if (FIXTURES[name]) uses.add(FIXTURES[name]);
    }
    const values = source.match(/import \{([^}]*)\} from '\.\.\/helpers\/data\.ts'/)?.[1].split(',').map((name) => name.trim()) ?? [];
    if (values.some((name) => new RegExp(`\\b${name}\\b`).test(code))) uses.add('tests/helpers/data.ts');
    uses.add('tests/helpers/fixtures.ts');
    uses.forEach(load);
    list.push({ case: caseId(title), title: plainTitle(title).split(' - ')[0], layer: LAYERS[layer] ?? layer, file, line, code, uses: [...uses] });
  }
  return { tests: list, files };
}

/**
 * 취소 규칙 테스트가 정말 결함을 잡는지 확인한 기록(qa/cancel-rule.json)에 이번 실행 결과와 코드를 붙인다.
 * 조건을 바꾼 사본의 값은 따로 돌린 기록이고, scripts/check-cancel-rule.mjs가 PR마다 다시 돌려 비교한다.
 */
export function applyProof(proof, cases, source) {
  return {
    ...proof,
    cases: proof.cases.map((entry) => {
      const record = cases.find((c) => c.id === entry.id);
      const code = sourceOf(entry.id, source);
      if (!record || !code) throw new Error(`${entry.id}: 테스트가 없습니다.`);
      if (!code.includes(`dayAfter(${entry.days})`)) throw new Error(`${entry.id}: 적어 둔 날짜(${entry.days}일 전)가 테스트와 다릅니다.`);
      const { verdict, tests } = record.runs['1.1'];
      const normal = verdict === 'pass' ? entry.expected : (tests[0]?.mismatches[0]?.actual.replace('환불 금액 ', '') ?? null);
      return { ...entry, author: record.author, normal, code };
    }),
  };
}

const caseId = (title) => title.match(/\[(TC-\d+)\]/)?.[1];
/** "[TC-09] API: 정원을 넘는 예약 요청" → "정원을 넘는 예약 요청" */
const plainTitle = (title) => title.replace(/^\[TC-\d+\]\s*(API:\s*)?/, '');

function commit(root) {
  try {
    return execSync('git rev-parse --short=7 HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return null;
  }
}

export function buildResults({ root, out, runUrl }) {
  const spec = read(path.join(root, 'qa/spec.json'));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  const runs = Object.fromEntries(RELEASES.map((v) => [v, read(path.join(root, `test-results/v${v}/evidence.json`))]));

  const cases = Object.entries(spec.cases).map(([id, { feature, requirement, severity, priority, reason, author = null }]) => {
    const perRelease = Object.fromEntries(
      RELEASES.map((version) => {
        const tests = runs[version].tests
          .filter((test) => caseId(test.title) === id)
          .sort((a, b) => b.layer.localeCompare(a.layer))
          .map((test, index) => {
            const { verdict, reason: why, mismatches } = judge(test.attempts);
            const first = test.attempts[0];
            let capture = null;
            if (verdict !== 'pass' && first.screenshot) {
              capture = `v${version}-${id}-${index + 1}.png`;
              copyFileSync(path.join(root, `test-results/v${version}`, first.screenshot), path.join(out, capture));
            }
            return {
              title: plainTitle(test.title),
              layer: LAYERS[test.layer] ?? test.layer,
              expected: test.expected,
              verdict,
              reason: why,
              attempts: test.attempts.map((a) => a.status === 'passed'),
              steps: first.steps,
              mismatches,
              capture,
            };
          });
        return [version, { verdict: worst(tests.map((t) => t.verdict)), tests }];
      }),
    );
    const [lead] = perRelease['1.0'].tests;
    return { id, title: (lead?.title ?? id).split(' - ')[0], expected: lead?.expected ?? '', feature, requirement, severity, priority, risk: reason, author, runs: perRelease };
  });

  // 심은 결함과의 비교는 판정이 모두 끝난 뒤에만 한다.
  const planted = read(path.join(root, 'qa/planted-defects.json'))['1.0'];
  const detected = cases.filter((c) => c.runs['1.0'].verdict === 'defect').map((c) => c.id);

  const { browser, replays } = collectReplays(root, out);
  const results = {
    ranAt: runs['1.0'].startedAt,
    commit: commit(root),
    runUrl,
    environment: { runner: runUrl ? 'GitHub Actions' : '내 컴퓨터', browser },
    requirements: spec.requirements,
    features: spec.features,
    methods: applyMethods(spec.methods, cases),
    proof: applyProof(read(path.join(root, 'qa/cancel-rule.json')), cases, readFileSync(path.join(root, 'tests/e2e/booking.spec.ts'), 'utf8')),
    releases: Object.fromEntries(RELEASES.map((v) => [v, { tests: runs[v].tests.length, durationMs: runs[v].durationMs }])),
    cases,
    detection: {
      planted: planted.length,
      found: planted.filter((id) => detected.includes(id)).length,
      missed: planted.filter((id) => !detected.includes(id)),
      extra: detected.filter((id) => !planted.includes(id)),
    },
    replays,
  };
  writeFileSync(path.join(out, 'results.json'), JSON.stringify(results));
  const code = collectCode(runs['1.1'].tests, (file) => readFileSync(path.join(root, file), 'utf8'));
  writeFileSync(path.join(out, 'code.json'), JSON.stringify(code));
  return results;
}

function collectReplays(root, out) {
  let browser = 'Chromium';
  const replays = {};
  for (const version of RELEASES) {
    const dir = path.join(root, `test-results/v${version}-replay/replay`);
    replays[version] = {};
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
      const recording = read(path.join(dir, file));
      browser = recording.browser;
      replays[version][path.basename(file, '.json')] = recording.frames.map((frame) => {
        const image = `v${version}-${frame.image}`;
        copyFileSync(path.join(dir, frame.image), path.join(out, image));
        return { ...frame, image };
      });
    }
  }
  return { browser, replays };
}
