/** 제보 내용을 만드는 순수 함수들. 브라우저 기능을 쓰지 않는다. */

export interface QaEvent {
  at: string;
  kind: 'step' | 'api' | 'error';
  text: string;
  detail?: string;
}

export const SEVERITIES = ['Critical', 'Major', 'Minor'] as const;

export const PRIORITIES = {
  P0: '즉시 수정 필요',
  P1: '다음 배포 전 수정 필요',
  P2: '일정 여유 시 개선',
} as const;

/** GitHub 라벨 area:* 과 같은 이름을 쓴다. */
export const AREAS = {
  booking: '예약 생성·정원·취소',
  pricing: '쿠폰·할인·결제 금액',
  search: '검색·필터·정렬',
  stability: '콘솔 에러·404·반응형',
} as const;

export const FREQUENCIES = ['항상', '가끔', '한 번'] as const;

export interface Report {
  title: string;
  severity: (typeof SEVERITIES)[number];
  priority: keyof typeof PRIORITIES;
  area: keyof typeof AREAS;
  frequency: (typeof FREQUENCIES)[number];
  preconditions: string;
  steps: string;
  expected: string;
  actual: string;
}

export const REPORT_PREFIX = '[QA-MANUAL]';
const NEW_ISSUE = 'https://github.com/agagtmdtlr/booking-qa-demo/issues/new';
/** GitHub는 주소가 약 8KB를 넘으면 거절한다. 한글 한 글자는 주소에서 9바이트가 된다. */
export const MAX_URL_LENGTH = 7500;

const kstTime = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(11, 19);

/** 연달아 반복한 같은 동작은 한 줄로 묶는다. */
export function stepsFrom(events: readonly QaEvent[]): string {
  const steps: { text: string; count: number }[] = [];
  for (const { kind, text } of events) {
    if (kind !== 'step') continue;
    const last = steps.at(-1);
    if (last?.text === text) last.count += 1;
    else steps.push({ text, count: 1 });
  }
  return steps.map(({ text, count }, i) => `${i + 1}. ${text}${count > 1 ? ` (${count}번)` : ''}`).join('\n');
}

export function logLines(events: readonly QaEvent[], withDetail: boolean): string[] {
  return events
    .filter((event) => event.kind !== 'step')
    .map((event) => `${kstTime(event.at)} ${event.text}${withDetail && event.detail ? `\n         ${event.detail}` : ''}`);
}

const orDash = (text: string) => text.trim() || '-';

export function toMarkdown(report: Report, logs: string[], note = ''): string {
  return [
    `### 심각도\n${report.severity}`,
    `### 우선순위\n${report.priority} (${PRIORITIES[report.priority]})`,
    `### 영역\n${report.area} (${AREAS[report.area]})`,
    `### 재현 빈도\n${report.frequency}`,
    `### 사전조건\n${orDash(report.preconditions)}`,
    `### 재현 스텝\n${orDash(report.steps)}`,
    `### 기대 결과\n${orDash(report.expected)}`,
    `### 실제 결과\n${orDash(report.actual)}`,
    `### 로그\n\`\`\`text\n${orDash(logs.join('\n')).replaceAll('```', "'''")}\n\`\`\``,
    note,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function urlFor(title: string, body: string): string {
  return `${NEW_ISSUE}?title=${encodeURIComponent(`${REPORT_PREFIX} ${title.trim()}`)}&body=${encodeURIComponent(body)}`;
}

/** 주소 길이에 맞을 때까지 로그부터 줄이고, 그래도 길면 앞쪽 스텝을 줄인다. */
export function issueUrl(report: Report, events: readonly QaEvent[]): { url: string; trimmed: boolean } {
  const full = urlFor(report.title, toMarkdown(report, logLines(events, true)));
  if (full.length <= MAX_URL_LENGTH) return { url: full, trimmed: false };

  const note = '내용이 길어 일부를 줄였습니다. 전체 기록은 첨부한 로그 파일에 있습니다.';
  const lines = logLines(events, false);
  const steps = report.steps.split('\n');
  for (const [logCount, stepCount] of [[30, Infinity], [10, Infinity], [10, 20], [5, 10], [3, 5]] as const) {
    const kept = steps.length > stepCount ? [`(앞 스텝 ${steps.length - stepCount}개 생략)`, '', ...steps.slice(-stepCount)] : steps;
    const url = urlFor(report.title, toMarkdown({ ...report, steps: kept.join('\n') }, lines.slice(-logCount), note));
    if (url.length <= MAX_URL_LENGTH) return { url, trimmed: true };
  }
  return { url: urlFor(report.title.slice(0, 100), note), trimmed: true };
}
