import { ITEMS } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test('[TC-04] 카테고리 필터 선택', expected('선택한 카테고리의 상품만 노출된다.'), async ({ search }) => {
  await search.open();
  await expect(search.cards, '고르기 전 상품 수').toHaveCount(ITEMS.length);

  await search.selectCategory('뷰티');

  const names = ITEMS.filter((item) => item.category === '뷰티').map((item) => item.name);
  await expect(search.cards, '고른 뒤 상품 수').toHaveCount(names.length);
  expect((await search.names.allTextContents()).sort(), '노출된 상품').toEqual(names.sort());
});

test('[TC-05] 키워드 검색 + 가격 낮은순 정렬', expected('검색어가 포함된 상품만 가격 오름차순으로 노출된다.'), async ({ search }) => {
  await search.open();
  await search.searchFor('서울');
  await search.sortBy('price-asc');

  const matched = ITEMS.filter((item) => item.name.includes('서울')).sort((a, b) => a.price - b.price);
  await expect(search.names, '노출된 상품과 순서').toHaveText(matched.map((item) => item.name));
  expect(await search.prices(), '가격 순서').toEqual(matched.map((item) => item.price));
});

test('[TC-06] 존재하지 않는 키워드 검색', expected('"검색 결과가 없습니다"가 노출되고 에러가 없다.'), async ({ page, search }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await search.open();
  await search.searchFor('우주여행');

  await expect(search.emptyMessage, '결과가 없다는 안내').toBeVisible();
  await expect(search.cards, '노출된 상품 수').toHaveCount(0);
  await expect(search.error, '오류 안내').toBeHidden();
  expect(pageErrors, '화면에서 난 오류').toEqual([]);
});

test('[TC-07] 카테고리와 검색을 따로, 함께 쓰기', expected('하나씩 쓰면 그 조건만, 함께 쓰면 두 조건을 모두 만족하는 상품만 나온다.'), async ({ search }) => {
  const inCategory = ITEMS.filter((item) => item.category === '클래스');
  const byKeyword = ITEMS.filter((item) => item.name.includes('제주'));
  const both = inCategory.filter((item) => byKeyword.includes(item));

  await search.open();
  await search.selectCategory('클래스');
  await expect.soft(search.cards, '카테고리만 골랐을 때 상품 수').toHaveCount(inCategory.length);

  await search.open();
  await search.searchFor('제주');
  await expect.soft(search.cards, '검색만 했을 때 상품 수').toHaveCount(byKeyword.length);

  await search.selectCategory('클래스');
  await expect.soft(search.categoryButton('클래스'), '카테고리 선택 유지').toHaveAttribute('aria-pressed', 'true');
  await expect.soft(search.cards, '함께 썼을 때 상품 수').toHaveCount(both.length);
  await expect.soft(search.names, '함께 썼을 때 노출된 상품').toHaveText(both.map((item) => item.name));
});
