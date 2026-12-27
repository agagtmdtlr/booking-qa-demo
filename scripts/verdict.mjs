// 실패를 무엇으로 볼지 정하는 규칙. 어떤 TC가 틀려야 하는지는 모르고, 실행 기록만 본다.
//
//   통과       첫 실행에서 모든 확인이 사양과 같았다
//   결함       다시 돌려도 매번 같은 값으로 사양과 달랐다
//   환경 문제  사양과 비교하기 전에 접속이 끊겼다
//   확인 필요  실행할 때마다 결과가 다르거나, 비교하기 전에 멈췄다 → 사람이 본다

export const VERDICTS = ['pass', 'defect', 'environment', 'unsure'];

/** 접속 자체가 안 된 흔적. tests/helpers/app.ts의 openApp도 "접속 실패"로 알린다. */
const CONNECTION = /접속 실패|net::ERR_|ECONNREFUSED|ECONNRESET|ENOTFOUND|Failed to fetch|browser has been closed|Target crashed/;

const stripAnsi = (text) => String(text ?? '').replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '');

const WORDS = { disabled: '누를 수 없음', enabled: '누를 수 있음', hidden: '보이지 않음', visible: '보임' };
const readable = (value) => {
  const text = value.trim().replace(/^"(.*)"$/s, '$1');
  return WORDS[text] ?? text;
};

/** 배열 비교는 바뀐 줄만 +/-로 나온다. 양쪽 값을 다시 모은다. */
function fromDiff(text) {
  const start = text.search(/^- Expected/m);
  if (start < 0) return null;
  const lines = text.slice(start).split('\n').slice(2);
  const end = lines.findIndex((line) => /^(Call log|Locator|Timeout)/.test(line));
  const body = (end < 0 ? lines : lines.slice(0, end)).filter((line) => line.trim() && !/[[\]{}]\s*,?\s*$/.test(line));
  const side = (marks) =>
    body
      .filter((line) => marks.includes(line[0]))
      .map((line) => line.slice(1).trim().replace(/,$/, '').replace(/^"(.*)"$/, '$1'))
      .join(', ') || '없음';
  return { expected: side(['-', ' ']), actual: side(['+', ' ']) };
}

/** 확인 실패 메시지에서 이름, 기대값, 실제값을 꺼낸다. 값 비교가 아니면 null */
export function parseMismatch(message) {
  const text = stripAnsi(message).replace(/^Error:\s*/, '');
  if (!/\bexpect(\.soft)?\(/.test(text)) return null;
  const first = text.split('\n')[0].trim();
  const label = /^expect\b/.test(first) ? '확인' : first;
  const diff = fromDiff(text);
  if (diff) return { label, ...diff };
  const pick = (name) => text.match(new RegExp(`^${name}(?: \\w+)?:[ \\t]*(.+)$`, 'm'))?.[1];
  const expected = pick('Expected');
  if (expected === undefined) return null;
  const received = pick('Received');
  const actual = received === undefined || /element\(s\) not found/.test(received) ? '화면에 없음' : readable(received);
  return { label, expected: readable(expected), actual };
}

function readAttempt({ status, errors }) {
  if (status === 'passed') return { kind: 'pass' };
  const texts = errors.map(stripAnsi);
  const connection = texts.find((text) => CONNECTION.test(text));
  if (connection) return { kind: 'environment', cause: connection.replace(/^Error:\s*/, '').split('\n')[0] };
  const mismatches = texts.map(parseMismatch).filter(Boolean);
  if (mismatches.length) return { kind: 'mismatch', mismatches };
  return { kind: 'stopped', cause: (texts[0] ?? status).split('\n')[0] };
}

/** @param {{status: string, errors: string[]}[]} attempts 한 테스트를 돌린 순서대로 */
export function judge(attempts) {
  const read = attempts.map(readAttempt);
  const total = read.length;
  const failed = read.filter((a) => a.kind !== 'pass');
  const mismatches = read.find((a) => a.mismatches)?.mismatches ?? [];
  const result = (verdict, reason) => ({ verdict, reason, mismatches });

  if (total > 0 && failed.length === 0) return result('pass', '모든 확인이 사양과 같았어요.');
  if (failed.length < total) return result('unsure', `${total}번 가운데 ${failed.length}번만 실패했어요. 결함으로 단정하지 않고 사람이 확인해요.`);
  if (read.every((a) => a.kind === 'environment')) return result('environment', `사양과 비교하기 전에 접속이 끊겼어요. (${read[0].cause})`);
  if (total > 1 && read.every((a) => a.kind === 'mismatch')) {
    const same = new Set(read.map((a) => JSON.stringify(a.mismatches))).size === 1;
    return same
      ? result('defect', `${total}번 돌려 ${total}번 모두 같은 값으로 사양과 달랐어요.`)
      : result('unsure', '사양과 달랐지만 돌릴 때마다 값이 바뀌었어요.');
  }
  return result('unsure', `결함인지 환경 문제인지 가르지 못했어요. (${read.find((a) => a.cause)?.cause ?? '한 번만 실행됨'})`);
}

/** 한 TC에 테스트가 여러 개면 가장 급한 판정을 따른다. */
export const worst = (verdicts) => ['defect', 'unsure', 'environment', 'pass'].find((v) => verdicts.includes(v)) ?? 'unsure';
