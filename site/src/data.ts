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
  /** 직접 쓴 TC에만 있다. 없으면 AI 에이전트가 작성했다. */
  author: string | null;
  runs: Record<Version, { verdict: Verdict; tests: TestRecord[] }>;
}

export interface Frame {
  image: string;
  caption: string;
  tap: { x: number; y: number } | null;
  /** 이 장면까지 결과가 나온 시도의 수 */
  tried: number;
}

/** 이슈를 찾는 구조 하나와 그것을 적용한 사례 */
export interface Method {
  id: string;
  name: string;
  case: string;
  answer: string;
  issue: string;
  /** 결함이 드러난 시도를 한 줄로 적은 말 */
  example: string;
  missed: string;
  structure: string;
  how: string;
  tries: { name: string; layer: string; expected: string; actual: Record<Version, string | null> }[];
}

/** 직접 고른 테스트가 정말 결함을 잡는지, 조건을 일부러 바꾼 사본과 비교한 기록 */
export interface Proof {
  requirement: string;
  rule: string;
  why: string;
  change: { file: string; from: string; to: string };
  altered: { ranAt: string; runUrl: string };
  cases: {
    id: string;
    days: number;
    expected: string;
    author: string;
    normal: string | null;
    altered: string;
    code: string;
  }[];
}

export interface Results {
  ranAt: string;
  commit: string | null;
  runUrl: string | null;
  environment: { runner: string; browser: string };
  requirements: Record<string, { text: string; basis: 'reference' | 'own' }>;
  features: Record<string, string>;
  methods: Method[];
  proof: Proof;
  releases: Record<Version, { tests: number; durationMs: number }>;
  cases: CaseRecord[];
  detection: { planted: number; found: number; missed: string[]; extra: string[] };
  replays: Record<Version, Record<string, Frame[]>>;
}

export const BASE = import.meta.env.BASE_URL;
export const REPO = 'https://github.com/agagtmdtlr/booking-qa-demo';
export const asset = (file: string) => `${BASE}qa-results/${file}`;

/** 실제로 돌아간 테스트의 코드. files는 테스트가 불러 쓰는 파일의 전체 내용이다. */
export interface TestCode {
  tests: { case: string; title: string; layer: string; file: string; line: number; code: string; uses: string[] }[];
  files: Record<string, string>;
}

async function load<T>(file: string): Promise<T> {
  const res = await fetch(asset(file), { cache: 'no-cache' });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}
export const loadResults = () => load<Results>('results.json');
export const loadCode = () => load<TestCode>('code.json');
/** 돌린 커밋의 파일. 줄 번호가 화면과 같다. */
export const sourceUrl = (commit: string | null, file: string) => `${REPO}/blob/${commit ?? 'main'}/${file}`;
export const codePage = (id = '') => `${BASE}code.html${id && `#${id}`}`;

export const VERDICT_NAMES: Record<Verdict, string> = { pass: '통과', defect: '결함', environment: '환경 문제', unsure: '확인 필요' };

export const countOf = (results: Results, version: Version, verdict: Verdict) =>
  results.cases.filter((c) => c.runs[version].verdict === verdict).length;

export const defectsOf = (results: Results) => results.cases.filter((c) => c.runs['1.0'].verdict === 'defect');

const time = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Seoul', hourCycle: 'h23' });
export const formatTime = (iso: string) => time.format(new Date(iso));

export const formatDuration = (ms: number) => {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}초` : `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
};

/** 표에는 말만 적는다. 상태 코드는 TC의 근거에 그대로 나온다. */
export const plain = (value: string) => value.replace(/ \(\d{3}\)$/, '');

/** 기대와 다르게 나온 첫 시도 */
export const hitOf = (method: Method, version: Version = '1.0') => method.tries.find((t) => t.actual[version] !== t.expected);

/** 심은 결함을 얼마나 찾았는지 한 문장으로 */
export function headline({ detection: { planted, found, extra }, methods }: Results): string {
  const all = found === planted && extra.length === 0;
  return `가상 예약 서비스에 결함 ${planted}건을 숨기고, 구조 ${methods.length}가지로 ${all ? '모두' : `${found}건을`} 찾았어요.`;
}
