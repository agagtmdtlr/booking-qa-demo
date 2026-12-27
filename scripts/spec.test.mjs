import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(import.meta.dirname, '..');
const spec = JSON.parse(readFileSync(path.join(root, 'qa/spec.json'), 'utf8'));

test('사양 문서와 qa/spec.json의 문장이 같다', () => {
  const doc = readFileSync(path.join(root, 'docs/SPEC_AND_TC.md'), 'utf8');
  for (const [id, { text }] of Object.entries(spec.requirements)) assert.ok(doc.includes(`| ${id} | ${text} |`), id);
});

test('테스트에 있는 TC와 qa/spec.json의 TC가 같고, 모두 사양에 연결된다', () => {
  const files = ['e2e', 'api'].flatMap((dir) => readdirSync(path.join(root, 'tests', dir)).map((f) => path.join(root, 'tests', dir, f)));
  const inTests = new Set(files.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/\[(TC-\d+)\]/g)].map((m) => m[1])));
  assert.deepEqual([...inTests].sort(), Object.keys(spec.cases).sort());
  for (const [id, c] of Object.entries(spec.cases)) assert.ok(spec.requirements[c.requirement], id);
});

test('테스트에는 심은 결함의 정답을 적지 않는다', () => {
  for (const dir of ['e2e', 'api', 'features']) {
    for (const file of readdirSync(path.join(root, 'tests', dir))) {
      assert.doesNotMatch(readFileSync(path.join(root, 'tests', dir, file), 'utf8'), /BUG-0|planted/i, file);
    }
  }
});
