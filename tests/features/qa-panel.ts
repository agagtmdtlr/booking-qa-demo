import { test, type Locator, type Page } from '@playwright/test';
import { openApp } from '../helpers/app.ts';

/** 수동 검증용 이슈 제보 패널 (?qa=1) */
export class QaPanel {
  readonly openButton: Locator;
  readonly dialog: Locator;
  readonly steps: Locator;
  readonly preconditions: Locator;
  readonly severity: Locator;
  readonly priority: Locator;
  readonly area: Locator;
  readonly log: Locator;
  readonly submit: Locator;
  readonly message: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.openButton = page.getByRole('button', { name: '이슈 제보' });
    this.dialog = page.getByRole('dialog', { name: '이슈 제보' });
    this.steps = this.dialog.getByLabel('재현 스텝');
    this.preconditions = this.dialog.getByLabel('사전조건');
    this.severity = this.dialog.getByLabel('심각도');
    this.priority = this.dialog.getByLabel('우선순위');
    this.area = this.dialog.getByLabel('영역');
    this.log = this.dialog.getByTestId('qa-log');
    this.submit = this.dialog.getByRole('link', { name: 'GitHub 이슈로 열기' });
    this.message = this.dialog.getByRole('status');
  }

  /** 이 탭에서 패널을 켠다. 이후 다른 화면으로 옮겨도 유지된다. */
  async enable(): Promise<void> {
    await test.step('?qa=1로 이슈 제보 패널을 켠다', async () => {
      await openApp(this.page, '?qa=1');
      await this.openButton.waitFor();
    });
  }

  async open(): Promise<void> {
    await test.step('이슈 제보를 연다', async () => {
      await this.openButton.click();
      await this.dialog.getByText('로그 미리 보기').click();
    });
  }

  async fill({ title, expected, actual }: { title: string; expected: string; actual: string }): Promise<void> {
    await test.step('제목, 기대 결과, 실제 결과를 적는다', async () => {
      await this.dialog.getByLabel('제목').fill(title);
      await this.dialog.getByLabel('기대 결과').fill(expected);
      await this.dialog.getByLabel('실제 결과').fill(actual);
    });
  }

  async issue(): Promise<{ url: string; title: string; body: string }> {
    const url = (await this.submit.getAttribute('href')) ?? '';
    const { searchParams } = new URL(url);
    return { url, title: searchParams.get('title') ?? '', body: searchParams.get('body') ?? '' };
  }

  async downloadLog(): Promise<string> {
    const download = this.page.waitForEvent('download');
    await this.dialog.getByRole('button', { name: '로그 파일 받기' }).click();
    const chunks: Buffer[] = [];
    for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks).toString('utf8');
  }
}
