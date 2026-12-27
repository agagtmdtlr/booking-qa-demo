// 두 버전의 실행 기록(evidence.json)에 판정과 사양을 붙여 결과 파일 하나로 만든다.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { judge, worst } from './verdict.mjs';

const RELEASES = ['1.0', '1.1'];
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const LAYERS = { e2e: '화면', api: 'API' };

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

  const cases = Object.entries(spec.cases).map(([id, { feature, requirement, severity, priority, reason }]) => {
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
    return { id, title: (lead?.title ?? id).split(' - ')[0], expected: lead?.expected ?? '', feature, requirement, severity, priority, risk: reason, runs: perRelease };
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
