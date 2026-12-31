import { test as base, expect, type Locator, type Page } from '@playwright/test';

/**
 * 작은 화면을 움직이는 조작 모음. 무엇이 맞는지(expect)는 테스트에만 둔다.
 * 화면 순서: 예약 내역 → 예약 상세 → 취소 안내 → 취소 사유 → 최종 확인 → 취소 내역 → 취소한 예약 상세
 */
export class BookingScreens {
  /** 지금 화면의 제목. 예: '취소 안내' */
  readonly title: Locator;
  /** 예약 상세의 내용 (이름, 상태, 예약금, 취소한 뒤에는 사유와 환불 금액) */
  readonly detail: Locator;
  /** 취소 안내의 수수료 */
  readonly fee: Locator;
  /** 취소 안내와 최종 확인에 나오는 환불 예정 금액 */
  readonly expectedRefund: Locator;
  /** 사유를 고르지 않았을 때의 안내 */
  readonly reasonError: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.title = page.getByRole('heading', { level: 1 });
    this.detail = page.getByTestId('detail');
    this.fee = page.getByTestId('fee');
    this.expectedRefund = page.getByTestId('expected-refund');
    this.reasonError = page.getByRole('alert');
  }

  /** 1. 예약 내역을 연다. 새 테스트는 늘 2일, 3일, 4일 뒤 예약이 확정인 상태에서 시작한다. */
  async openHistory(): Promise<void> {
    await base.step('예약 내역을 연다', () => this.page.goto('app/'));
  }

  /** 취소 내역을 연다. 취소한 예약은 예약 내역에서 빠지고 여기에 모인다. */
  async openCancelled(): Promise<void> {
    await base.step('취소 내역을 연다', () => this.page.goto('app/#/cancelled'));
  }

  /** 지금 열린 내역에서 이용 날짜로 예약 한 건을 찾는다. 예: booking.row(dayAfter(3)) */
  row(useDate: string): Locator {
    return this.page.locator(`[data-testid="booking"][data-use-date="${useDate}"]`);
  }

  /** 예약의 상태. 내역의 한 건이나 detail을 넘긴다. */
  status(where: Locator): Locator {
    return where.getByTestId('status');
  }

  /** 취소한 예약의 상세에 나오는 사유 */
  reason(where: Locator): Locator {
    return where.getByTestId('reason');
  }

  /** 취소한 예약의 상세에 나오는 환불 금액. booking.detail을 넘긴다. */
  refund(where: Locator): Locator {
    return where.getByTestId('refund');
  }

  /** 취소 내역에 남는 취소한 날짜 */
  cancelledOn(where: Locator): Locator {
    return where.getByTestId('cancelled-on');
  }

  /** 2, 7. 예약을 눌러 상세를 연다. */
  async openDetail(row: Locator): Promise<void> {
    await base.step('예약을 누른다', () => row.getByRole('link').click());
  }

  /** 3. 예약 취소를 눌러 취소 안내를 연다. */
  async askCancel(): Promise<void> {
    await base.step('예약 취소를 누른다', () => this.page.getByRole('link', { name: '예약 취소' }).click());
  }

  /** 취소 안내에서 사유로, 사유에서 최종 확인으로 넘어간다. */
  async next(): Promise<void> {
    await base.step('계속하기를 누른다', () => this.page.locator('.btn', { hasText: '계속하기' }).click());
  }

  /** 4. 취소 사유를 고른다. */
  async chooseReason(reason: string): Promise<void> {
    await base.step(`사유를 고른다: ${reason}`, () => this.page.getByLabel(reason).check());
  }

  /** 5. 최종 확인에서 취소하기를 누른다. 6. 취소 내역으로 옮겨 간다. */
  async confirmCancel(): Promise<void> {
    await base.step('취소하기를 누른다', () => this.page.getByRole('button', { name: '취소하기' }).click());
  }
}

export const test = base.extend<{ booking: BookingScreens }>({
  booking: async ({ page }, use) => use(new BookingScreens(page)),
});
export { expect };
