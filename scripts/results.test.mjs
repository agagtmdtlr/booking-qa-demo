import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyMethods, applyProof, collectCode } from './results.mjs';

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

const source = "test('[TC-21] 3일 전', async () => {\n  고른다(dayAfter(3));\n});\n\ntest('[TC-22] 2일 전', async () => {\n  고른다(dayAfter(2));\n});\n";
const passed = (id, author) => ({ id, author, runs: { '1.1': { verdict: 'pass', tests: [{ mismatches: [] }] } } });
const entry = (id, days, altered) => ({ id, days, expected: '45,000원', altered });

test('취소 규칙 기록에 이번 실행 결과와 쓴 그대로의 코드를 붙인다', () => {
  const { cases } = applyProof({ cases: [entry('TC-21', 3, '22,500원')] }, [passed('TC-21', '직접 작성')], source);
  assert.deepEqual(cases, [
    { ...entry('TC-21', 3, '22,500원'), author: '직접 작성', normal: '45,000원', code: "test('[TC-21] 3일 전', async () => {\n  고른다(dayAfter(3));\n});" },
  ]);
});

test('테스트가 없거나 날짜가 다른 기록은 받지 않는다', () => {
  assert.throws(() => applyProof({ cases: [entry('TC-23', 4, '45,000원')] }, [], source), /테스트가 없습니다/);
  assert.throws(() => applyProof({ cases: [entry('TC-22', 4, '45,000원')] }, [passed('TC-22')], source), /테스트와 다릅니다/);
});

test('돌아간 테스트의 코드와 불러 쓰는 파일을 모으고, 같은 코드는 한 번만 담는다', () => {
  const spec = "import { ITEM } from '../helpers/data.ts';\n\nfor (const size of SIZES) {\n  test(`[TC-15] 순회 - ${size}`, async ({ page, booking, memberApi: api }) => {\n    고른다(ITEM.id);\n  });\n}\n";
  const ran = ['모바일', '데스크톱'].map((size) => ({ title: `[TC-15] 순회 - ${size}`, layer: 'e2e', file: 'a.spec.ts', line: 4 }));
  const { tests, files } = collectCode(ran, (file) => (file === 'a.spec.ts' ? spec : file));
  assert.equal(tests.length, 1);
  assert.deepEqual({ ...tests[0], code: tests[0].code.split('\n') }, {
    case: 'TC-15', title: '순회', layer: '화면', file: 'a.spec.ts', line: 4,
    code: ['test(`[TC-15] 순회 - ${size}`, async ({ page, booking, memberApi: api }) => {', '  고른다(ITEM.id);', '});'],
    uses: ['tests/features/booking.ts', 'tests/helpers/api.ts', 'tests/helpers/data.ts', 'tests/helpers/fixtures.ts'],
  });
  assert.deepEqual(Object.keys(files), tests[0].uses);
  assert.throws(() => collectCode([{ ...ran[0], line: 1 }], () => 'test(async ({ 모름 }) => {\n});'), /적혀 있지 않습니다/);
});
