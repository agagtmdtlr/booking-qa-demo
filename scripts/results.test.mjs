import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyMethods } from './results.mjs';

const method = { case: 'TC-09', tries: [{ name: '한도 위', layer: 'API', check: '상태 코드', expected: '409', format: 'status' }] };
const run = (ok, extra = {}) => ({
  tests: [{ layer: 'API', verdict: ok ? 'pass' : 'defect', steps: [{ kind: 'check', title: '상태 코드', ok }], mismatches: ok ? [] : [{ label: '상태 코드', expected: '409', actual: '201' }], ...extra }],
});

test('시도마다 두 버전의 실제 값을 붙인다', () => {
  const [{ tries }] = applyMethods([method], [{ id: 'TC-09', runs: { '1.0': run(false), '1.1': run(true) } }]);
  assert.deepEqual(tries, [{ name: '한도 위', layer: 'API', expected: '거절 (409)', actual: { '1.0': '예약됨 (201)', '1.1': '거절 (409)' } }]);
});

test('설명에 적은 확인이 테스트에 없으면 멈춘다', () => {
  assert.throws(() => applyMethods([method], [{ id: 'TC-09', runs: { '1.1': run(true, { steps: [] }) } }]), /없는 확인/);
});

test('적어 둔 기대값이 테스트와 다르면 멈춘다', () => {
  const wrong = { ...method, tries: [{ ...method.tries[0], expected: '400' }] };
  assert.throws(() => applyMethods([wrong], [{ id: 'TC-09', runs: { '1.0': run(false) } }]), /다릅니다/);
});
