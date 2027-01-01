#!/usr/bin/env node
// 테스트 기록(test-results/report.json)에서 TC의 결과만 뽑아 dist/results.json에 넣는다.
// 첫 화면이 이 파일을 읽어 결과와 날짜를 보여 준다. 아직 쓰지 않은 TC(test.fixme)는 넣지 않는다.
import { readFileSync, writeFileSync } from 'node:fs';

const report = JSON.parse(readFileSync('test-results/report.json', 'utf8'));
const tests = {};
const visit = (suite) => {
  for (const spec of suite.specs ?? []) {
    const tc = spec.title.match(/^\[(TC-\d+)\]/)?.[1];
    if (tc && spec.tests.some((t) => t.status !== 'skipped')) tests[tc] = spec.ok ? 'passed' : 'failed';
  }
  suite.suites?.forEach(visit);
};
report.suites.forEach(visit);

writeFileSync('dist/results.json', `${JSON.stringify({ ranAt: report.stats.startTime, runUrl: process.env.RUN_URL || null, tests }, null, 2)}\n`);
console.log(`결과를 넣은 TC: ${Object.keys(tests).join(', ') || '없음'}`);
