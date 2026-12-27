#!/usr/bin/env node
// 같은 테스트를 v1.0과 v1.1에 차례로 돌리고, 판정까지 마친 결과를 안내 화면이 읽을 파일로 만든다.
//   npm run build && npm run serve   (다른 창에서)
//   npm run qa
//
// 환경변수
//   BASE_URL   검증할 사이트. 기본 http://localhost:5173/booking-qa-demo/
//   OUT_DIR    결과를 둘 곳. 기본 dist/qa-results (안내 화면이 바로 읽는다)
//   QA_GATE    true면 v1.1이 전부 통과하지 않거나 심은 결함을 놓쳤을 때 실패로 끝낸다.
//   RUN_URL    실행 기록 주소 (GitHub Actions가 넘긴다)
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { buildResults } from './results.mjs';

const root = path.resolve(import.meta.dirname, '..');
const site = process.env.BASE_URL || 'http://localhost:5173/booking-qa-demo/';
const out = path.resolve(root, process.env.OUT_DIR || 'dist/qa-results');

function playwright(release, run, projects) {
  const cli = path.join(root, 'node_modules/@playwright/test/cli.js');
  const { status } = spawnSync(process.execPath, [cli, 'test', ...projects.map((p) => `--project=${p}`)], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, BASE_URL: site, RELEASE: release, QA_RUN: run },
  });
  return status;
}

for (const release of ['1.0', '1.1']) {
  console.log(`\n=== v${release} ===`);
  const dir = path.join(root, `test-results/v${release}`);
  rmSync(dir, { recursive: true, force: true });
  // 실패는 여기서 판단하지 않는다. 기록이 남았는지만 본다.
  playwright(release, `v${release}`, ['e2e', 'api']);
  if (!existsSync(path.join(dir, 'evidence.json'))) throw new Error(`v${release} 실행 기록이 없습니다.`);
  if (playwright(release, `v${release}-replay`, ['replay']) !== 0) console.log('! 재생할 장면 일부를 찍지 못했습니다. 안내는 글로 보여 줍니다.');
}

const results = buildResults({ root, out, runUrl: process.env.RUN_URL || null });
const NAMES = { pass: '통과', defect: '결함', environment: '환경 문제', unsure: '확인 필요' };
const lines = ['### 검증 결과', '', '| TC | 시나리오 | v1.0 | v1.1 |', '| --- | --- | --- | --- |'];
for (const c of results.cases) lines.push(`| ${c.id} | ${c.title} | ${NAMES[c.runs['1.0'].verdict]} | ${NAMES[c.runs['1.1'].verdict]} |`);
const { planted, found, missed, extra } = results.detection;
lines.push('', `심은 결함 ${planted}건 중 ${found}건 검출${missed.length ? `, 놓침 ${missed.join(', ')}` : ''}${extra.length ? `, 정답표에 없는 결함 ${extra.join(', ')}` : ''}`);
console.log(`\n${lines.join('\n')}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);

const fixedClean = results.cases.every((c) => c.runs['1.1'].verdict === 'pass');
if (process.env.QA_GATE === 'true' && !(fixedClean && missed.length === 0 && extra.length === 0)) {
  console.error(fixedClean ? '심은 결함과 찾은 결함이 다릅니다.' : 'v1.1에서 통과하지 못한 TC가 있습니다.');
  process.exitCode = 1;
}
