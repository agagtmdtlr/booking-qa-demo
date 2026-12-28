#!/usr/bin/env node
// 취소 규칙 테스트가 정말 결함을 잡는지 확인한다.
// 임시 폴더에 만든 사본의 조건을 일부러 바꾸고(qa/cancel-rule.json의 change) 같은 테스트를 돌려,
// 나온 금액이 화면에 적은 기록과 같은지 비교한다. 이 저장소의 코드는 바꾸지 않는다.
//   npm run check:cancel-rule
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { judge } from './verdict.mjs';

const root = path.resolve(import.meta.dirname, '..');
const { change, cases } = JSON.parse(readFileSync(path.join(root, 'qa/cancel-rule.json'), 'utf8'));
const copy = mkdtempSync(path.join(tmpdir(), 'cancel-rule-'));
const SKIP = new Set(['node_modules', 'dist', '.git', 'test-results', 'playwright-report']);
let different = false;

try {
  cpSync(root, copy, { recursive: true, filter: (from) => !SKIP.has(path.relative(root, from)) });
  symlinkSync(path.join(root, 'node_modules'), path.join(copy, 'node_modules'));
  const file = path.join(copy, change.file);
  const before = readFileSync(file, 'utf8');
  if (before.split(change.from).length !== 2) throw new Error(`${change.file}에서 "${change.from}"을 한 곳만 찾아야 합니다.`);
  writeFileSync(file, before.replace(change.from, change.to));
  console.log(`사본의 ${change.file}: "${change.from}" → "${change.to}"`);

  for (const release of ['1.0', '1.1']) {
    console.log(`\n=== 바꾼 사본 v${release} ===`);
    const { BASE_URL, ...env } = process.env;
    spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--project=e2e', '-g', cases.map((c) => c.id).join('|')], {
      cwd: copy,
      stdio: 'inherit',
      env: { ...env, RELEASE: release, QA_RUN: 'altered' },
    });
    const { tests } = JSON.parse(readFileSync(path.join(copy, 'test-results/altered/evidence.json'), 'utf8'));
    for (const c of cases) {
      const test = tests.find((t) => t.title.includes(`[${c.id}]`));
      if (!test) throw new Error(`${c.id} 테스트가 없습니다.`);
      const { verdict, reason, mismatches } = judge(test.attempts);
      const actual = verdict === 'pass' ? c.expected : verdict === 'defect' ? mismatches[0].actual.replace('환불 금액 ', '') : null;
      const same = actual === c.altered;
      different ||= !same;
      console.log(`${c.id} ${c.days}일 전: 기대 ${c.expected}, 실제 ${actual ?? reason}${same ? '' : ` (기록은 ${c.altered ?? '없음'})`}`);
    }
  }
} finally {
  rmSync(copy, { recursive: true, force: true });
}

if (different) {
  console.error('\nqa/cancel-rule.json의 기록과 다릅니다.');
  process.exitCode = 1;
}
