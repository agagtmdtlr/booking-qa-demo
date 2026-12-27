import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judge, parseMismatch, worst } from './verdict.mjs';

const passed = { status: 'passed', errors: [] };
const failed = (...errors) => ({ status: 'failed', errors });
const mismatch = (received) => `Error: 총액\n\nexpect(received).toBe(expected) // Object.is equality\n\nExpected: 409\nReceived: ${received}`;

test('첫 실행에서 모두 맞으면 통과', () => assert.equal(judge([passed]).verdict, 'pass'));

test('세 번 모두 같은 값으로 다르면 결함', () => {
  const { verdict, mismatches } = judge([1, 2, 3].map(() => failed(mismatch(201))));
  assert.equal(verdict, 'defect');
  assert.deepEqual(mismatches, [{ label: '총액', expected: '409', actual: '201' }]);
});

test('다를 때마다 값이 바뀌면 확인 필요', () => {
  assert.equal(judge([201, 500, 201].map((v) => failed(mismatch(v)))).verdict, 'unsure');
});

test('다시 돌려 통과하면 통과가 아니라 확인 필요', () => {
  assert.equal(judge([failed(mismatch(201)), passed]).verdict, 'unsure');
});

test('접속이 안 되면 결함이 아니라 환경 문제', () => {
  const down = failed('Error: 접속 실패: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost');
  assert.equal(judge([down, down, down]).verdict, 'environment');
});

test('접속 실패와 값 차이가 섞이면 확인 필요', () => {
  assert.equal(judge([failed('Error: page.goto: net::ERR_FAILED'), failed(mismatch(201)), failed(mismatch(201))]).verdict, 'unsure');
});

test('비교하기 전에 멈추면 확인 필요', () => {
  const stuck = { status: 'timedOut', errors: ['Test timeout of 60000ms exceeded.', 'Error: locator.click: Test timeout of 60000ms exceeded.'] };
  assert.equal(judge([stuck, stuck, stuck]).verdict, 'unsure');
});

test('화면 확인 메시지 읽기', () => {
  assert.deepEqual(
    parseMismatch(`Error: 정원 초과 안내\n\nexpect(locator).toHaveText(expected) failed\n\nLocator: getByRole('alert')\nExpected: "잔여 정원은 1명이에요."\nTimeout: 5000ms\nError: element(s) not found`),
    { label: '정원 초과 안내', expected: '잔여 정원은 1명이에요.', actual: '화면에 없음' },
  );
  assert.deepEqual(
    parseMismatch(`Error: 버튼\n\nexpect(locator).toBeDisabled() failed\n\nLocator:  x\nExpected: disabled\nReceived: enabled\nTimeout:  5000ms`),
    { label: '버튼', expected: '누를 수 없음', actual: '누를 수 있음' },
  );
  assert.deepEqual(
    parseMismatch(`Error: 금액\n\nexpect(locator).toContainText(expected) failed\n\nLocator: x\nExpected substring: "81,000원"\nReceived string:    "72,000원"\nTimeout: 5000ms`),
    { label: '금액', expected: '81,000원', actual: '72,000원' },
  );
});

test('목록 비교는 양쪽 값을 모두 모은다', () => {
  const message = `Error: 노출된 상품\n\nexpect(locator).toHaveText(expected) failed\n\nLocator: x\nTimeout: 5000ms\n- Expected  - 0\n+ Received  + 2\n\n  Array [\n+   "제주 바당 해산물 식당",\n    "제주 돌담 도자기 클래스",\n+   "제주 동백 피부 관리",\n  ]\n\nCall log:\n  - waiting`;
  assert.deepEqual(parseMismatch(message), {
    label: '노출된 상품',
    expected: '제주 돌담 도자기 클래스',
    actual: '제주 바당 해산물 식당, 제주 돌담 도자기 클래스, 제주 동백 피부 관리',
  });
});

test('한 TC에서는 결함이 가장 앞선다', () => assert.equal(worst(['pass', 'environment', 'defect']), 'defect'));
