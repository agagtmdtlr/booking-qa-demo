import source from '../../tests/scenarios/cancel.spec.ts?raw';

export interface Script {
  /** 아직 쓰지 않은 스크립트는 test.fixme로 두고, 화면에는 "직접 작성 예정"으로 보인다. */
  written: boolean;
  lines: { text: string; step: number | null }[];
}

/** 테스트 파일에서 TC의 코드를 그대로 꺼낸다. `// 3. 취소 안내` 같은 주석이 다음 주석까지를 3단계로 묶는다. */
export function scriptOf(tc: string): Script {
  const code = source.replace(/\r\n/g, '\n').match(new RegExp(`^test(?:\\.fixme)?\\('\\[${tc}\\][\\s\\S]*?^\\}\\);`, 'm'))?.[0];
  if (!code) throw new Error(`tests/scenarios/cancel.spec.ts에 ${tc}가 없습니다.`);
  let step: number | null = null;
  const lines = code.split('\n').map((text) => {
    const comment = text.match(/^\s*\/\/ (\d+)\. /);
    if (comment) step = Number(comment[1]);
    if (text === '});') step = null;
    return { text, step };
  });
  return { written: !code.startsWith('test.fixme'), lines };
}

/** 누가 썼는지. 여기에 없으면 직접 쓴 것이다. */
const AUTHORS: Record<string, string> = {
  'TC-21': '직접 쓰고 AI 에이전트와 고침',
  'TC-22': '직접 고른 케이스, 코드는 AI 에이전트',
  'TC-23': '직접 고른 케이스, 코드는 AI 에이전트',
};
export const authorOf = (tc: string): string => AUTHORS[tc] ?? '직접 작성';

export interface Results {
  ranAt: string | null;
  runUrl: string | null;
  tests: Record<string, 'passed' | 'failed'>;
}

/** 배포 전에 돌린 결과. 기록이 없거나 읽지 못하면 결과 없이 보여 준다. */
export async function loadResults(): Promise<Results> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}results.json`);
    if (response.ok) return (await response.json()) as Results;
  } catch {
    // 아래의 빈 기록을 쓴다.
  }
  return { ranAt: null, runUrl: null, tests: {} };
}
