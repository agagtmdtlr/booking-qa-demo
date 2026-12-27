import { test, type Locator, type Page } from '@playwright/test';

/**
 * 금액 기능: 예약 폼 안의 쿠폰과 금액 요약.
 * 이 스토어에는 결제 단계가 없어, 결제할 금액이 정해지는 곳까지를 다룬다.
 */
export class PricingModule {
  readonly couponError: Locator;
  readonly subtotal: Locator;
  readonly discount: Locator;
  readonly total: Locator;
  private readonly form: Locator;

  constructor(page: Page) {
    this.form = page.getByRole('region', { name: '예약하기' });
    this.couponError = this.form.getByRole('alert');
    this.subtotal = page.getByTestId('price-subtotal');
    this.discount = page.getByTestId('price-discount');
    this.total = page.getByTestId('price-total');
  }

  async applyCoupon(code: string): Promise<void> {
    await test.step(`쿠폰 ${code}을(를) 적용한다`, async () => {
      await this.form.getByLabel('쿠폰 코드').fill(code);
      await this.form.getByRole('button', { name: '적용' }).click();
    });
  }
}
