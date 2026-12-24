#!/usr/bin/env node
// 이슈 제보 패널(?qa=1)로 올린 이슈의 본문에서 심각도·우선순위·영역을 읽어 라벨을 붙인다.
//   실행: .github/workflows/manual-issue.yml
//   환경변수: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_EVENT_PATH (Actions가 제공)
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// 본문은 누구나 쓸 수 있으므로, 아래에 있는 값만 라벨로 바꾼다.
const FIELDS = [
  ['심각도', { critical: 'severity:critical', major: 'severity:major', minor: 'severity:minor' }],
  ['우선순위', { p0: 'priority:P0', p1: 'priority:P1', p2: 'priority:P2' }],
  ['영역', { booking: 'area:booking', pricing: 'area:pricing', search: 'area:search', stability: 'area:stability' }],
];

/** @param {string} body @returns {string[]} */
export function labelsFrom(body) {
  const labels = ['bug', 'qa-manual'];
  for (const [heading, values] of FIELDS) {
    const value = body.match(new RegExp(`^### ${heading}\\s+(\\w+)`, 'm'))?.[1]?.toLowerCase();
    if (value && Object.hasOwn(values, value)) labels.push(values[value]);
  }
  return labels;
}

async function main() {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_EVENT_PATH, GITHUB_API_URL = 'https://api.github.com' } = process.env;
  const { issue } = JSON.parse(await readFile(GITHUB_EVENT_PATH, 'utf8'));
  const labels = labelsFrom(issue.body ?? '');
  const res = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/issues/${issue.number}/labels`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' },
    body: JSON.stringify({ labels }),
  });
  if (!res.ok) throw new Error(`라벨을 붙이지 못했습니다: ${res.status} ${(await res.text()).slice(0, 300)}`);
  console.log(`#${issue.number} 라벨: ${labels.join(', ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
