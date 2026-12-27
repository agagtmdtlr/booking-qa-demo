import type { Locator, Page } from '@playwright/test';
import { openApp } from '../helpers/app.ts';
import { USER } from '../helpers/data.ts';

/** 로그인 기능: 로그인 화면과 상단의 사용자명 */
export class AuthModule {
  readonly error: Locator;
  readonly userName: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.error = page.getByRole('alert');
    this.userName = page.getByTestId('user-name');
  }

  open(): Promise<void> {
    return openApp(this.page, 'login');
  }

  async submit(email: string, password: string): Promise<void> {
    await this.page.getByLabel('이메일').fill(email);
    await this.page.getByLabel('비밀번호').fill(password);
    await this.page.getByRole('main').getByRole('button', { name: '로그인' }).click();
  }

  /** 준비 단계용: 로그인을 끝내고 사용자명이 보일 때까지 기다린다. */
  async loginAs(account: { email: string; password: string } = USER): Promise<void> {
    await this.open();
    await this.submit(account.email, account.password);
    await this.userName.waitFor();
  }
}
