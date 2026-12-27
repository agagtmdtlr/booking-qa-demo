import type { Locator, Page } from '@playwright/test';
import { openApp } from '../helpers/app.ts';

/** 탐색 기능: 상품 목록의 카테고리 필터, 검색, 정렬 */
export class SearchModule {
  readonly cards: Locator;
  readonly names: Locator;
  readonly categories: Locator;
  readonly emptyMessage: Locator;
  readonly error: Locator;
  private readonly page: Page;

  constructor(page: Page) {
    this.page = page;
    this.cards = page.getByTestId('item-card');
    this.names = this.cards.getByRole('heading');
    this.categories = page.getByTestId('item-category');
    this.emptyMessage = page.getByText('검색 결과가 없습니다');
    this.error = page.getByRole('alert');
  }

  async open(): Promise<void> {
    await openApp(this.page);
    await this.cards.first().waitFor();
  }

  /** 조건을 바꾸고, 그 조건으로 보낸 목록 요청의 응답이 올 때까지 기다린다. */
  private async refresh(param: string, value: string, action: () => Promise<unknown>): Promise<void> {
    const response = this.page.waitForResponse((res) => {
      const url = new URL(res.url());
      return url.pathname.endsWith('/api/items') && (url.searchParams.get(param) ?? '') === value;
    });
    await action();
    await response;
  }

  searchFor(keyword: string): Promise<void> {
    return this.refresh('q', keyword, async () => {
      await this.page.getByRole('searchbox', { name: '검색어' }).fill(keyword);
      await this.page.getByRole('button', { name: '검색', exact: true }).click();
    });
  }

  selectCategory(category: string): Promise<void> {
    return this.refresh('category', category, () => this.categoryButton(category).click());
  }

  sortBy(value: 'popular' | 'price-asc' | 'price-desc'): Promise<void> {
    return this.refresh('sort', value, () => this.page.getByLabel('정렬', { exact: true }).selectOption(value));
  }

  categoryButton(category: string): Locator {
    return this.page.getByRole('group', { name: '카테고리' }).getByRole('button', { name: category });
  }

  async prices(): Promise<number[]> {
    const texts = await this.page.getByTestId('item-price').allTextContents();
    return texts.map((text) => Number(text.replace(/\D/g, '')));
  }
}
