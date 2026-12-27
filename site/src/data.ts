/** scripts/results.mjs가 만드는 결과 파일. 화면의 숫자와 판정은 모두 여기서 나온다. */
export type Verdict = 'pass' | 'defect' | 'environment' | 'unsure';
export type Version = '1.0' | '1.1';

export interface TestRecord {
  title: string;
  layer: string;
  expected: string;
  verdict: Verdict;
  reason: string;
  /** 돌린 순서대로 통과했는지 */
  attempts: boolean[];
  steps: { kind: 'step' | 'check'; title: string; ok: boolean }[];
  mismatches: { label: string; expected: string; actual: string }[];
  capture: string | null;
}

export interface CaseRecord {
  id: string;
  title: string;
  expected: string;
  feature: string;
  requirement: string;
  severity: 'critical' | 'major' | 'minor';
  priority: 'P0' | 'P1' | 'P2';
  risk: string;
  runs: Record<Version, { verdict: Verdict; tests: TestRecord[] }>;
}

export interface Frame {
  image: string;
  caption: string;
  tap: { x: number; y: number } | null;
}

export interface Results {
  ranAt: string;
  commit: string | null;
  runUrl: string | null;
  environment: { runner: string; browser: string };
  requirements: Record<string, { text: string; basis: 'reference' | 'own' }>;
  features: Record<string, string>;
  releases: Record<Version, { tests: number; durationMs: number }>;
  cases: CaseRecord[];
  detection: { planted: number; found: number; missed: string[]; extra: string[] };
  replays: Record<Version, Record<string, Frame[]>>;
}

export const BASE = import.meta.env.BASE_URL;
export const REPO = 'https://github.com/agagtmdtlr/booking-qa-demo';
export const asset = (file: string) => `${BASE}qa-results/${file}`;

export async function loadResults(): Promise<Results> {
  const res = await fetch(asset('results.json'), { cache: 'no-cache' });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as Results;
}

export const VERDICT_NAMES: Record<Verdict, string> = { pass: '통과', defect: '결함', environment: '환경 문제', unsure: '확인 필요' };

export const countOf = (results: Results, version: Version, verdict: Verdict) =>
  results.cases.filter((c) => c.runs[version].verdict === verdict).length;

export const defectsOf = (results: Results) => {
  // 이 데모가 집중하는 예약과 금액부터 보여 준다.
  const order = Object.keys(results.features);
  return results.cases
    .filter((c) => c.runs['1.0'].verdict === 'defect')
    .sort((a, b) => order.indexOf(a.feature) - order.indexOf(b.feature));
};

/** 결함을 가장 잘 보여 주는 확인 하나. 금액이나 상태 코드처럼 값이 있는 것을 고른다. */
export const keyMismatch = (c: CaseRecord) => {
  const all = c.runs['1.0'].tests.flatMap((t) => t.mismatches);
  return all.find((m) => /총액|상태 코드|노출된 상품/.test(m.label)) ?? all[0];
};

const time = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Seoul', hourCycle: 'h23' });
export const formatTime = (iso: string) => time.format(new Date(iso));

export const formatDuration = (ms: number) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}초` : `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
};
