import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { FullConfig, Reporter, TestCase, TestResult, TestStep } from '@playwright/test/reporter';

/** 실행 순서대로 남긴 동작(step)과 확인(check). 검증 결과 화면의 "수행한 동작"이 된다. */
export interface EvidenceStep {
  kind: 'step' | 'check';
  title: string;
  ok: boolean;
}

/**
 * 판정과 결과 화면에 필요한 것만 evidence.json으로 남긴다.
 * 여기서는 결함인지 판단하지 않는다. 판정은 scripts/verdict.mjs가 한다.
 */
export default class EvidenceReporter implements Reporter {
  private readonly tests: TestCase[] = [];
  private outputDir = 'test-results';
  private startedAt = new Date();

  onBegin(config: FullConfig): void {
    this.outputDir = config.projects[0]?.outputDir ?? this.outputDir;
    this.startedAt = new Date();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    if (result.retry === 0) this.tests.push(test);
  }

  onEnd(): void {
    const evidence = {
      startedAt: this.startedAt.toISOString(),
      durationMs: Date.now() - this.startedAt.getTime(),
      tests: this.tests.map((test) => ({
        title: test.title,
        layer: test.parent.project()?.name ?? '',
        file: path.relative(process.cwd(), test.location.file).split(path.sep).join('/'),
        line: test.location.line,
        expected: test.annotations.find((a) => a.type === 'expected')?.description ?? '',
        attempts: test.results.map((result) => ({
          status: result.status,
          errors: result.errors.map((error) => error.message ?? error.value ?? ''),
          steps: flatten(result.steps),
          screenshot: relative(this.outputDir, result.attachments.find((a) => a.name === 'screenshot')?.path),
        })),
      })),
    };
    mkdirSync(this.outputDir, { recursive: true });
    writeFileSync(path.join(this.outputDir, 'evidence.json'), JSON.stringify(evidence, null, 2));
  }

  printsToStdio(): boolean {
    return false;
  }
}

const relative = (dir: string, file?: string) => (file ? path.relative(dir, file).split(path.sep).join('/') : null);

function flatten(steps: TestStep[]): EvidenceStep[] {
  return steps.flatMap((step) => {
    const ok = step.error === undefined;
    // 이름을 붙인 확인만 남긴다. 이름이 없으면 Playwright가 'Expect "..."'로 적는다.
    if (step.category === 'expect') return step.title.startsWith('Expect "') ? [] : [{ kind: 'check' as const, title: step.title, ok }];
    if (step.category !== 'test.step') return flatten(step.steps);
    const own: EvidenceStep = { kind: 'step', title: step.title, ok };
    // 기능 모듈의 동작은 한 줄이면 충분하다. 안쪽의 클릭과 입력까지 펼치지 않는다.
    const inModule = /[\\/](features|helpers)[\\/]/.test(step.location?.file ?? '');
    return inModule ? [own] : [own, ...flatten(step.steps)];
  });
}
