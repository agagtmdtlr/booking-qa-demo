import { ITEMS } from '../helpers/data.ts';
import { expect, expected, test } from '../helpers/fixtures.ts';

test('[TC-04] 카테고리 필터 선택', expected('선택한 카테고리의 상품만 노출된다.'), async ({ search }) => {
  await search.open();
  await expect(search.cards).toHaveCount(ITEMS.length);

  await search.selectCategory('뷰티');

  const names = ITEMS.filter((item) => item.category === '뷰티').map((item) => item.name);
  await expect(search.cards).toHaveCount(names.length);
  expect((await search.names.allTextContents()).sort()).toEqual(names.sort());
});

test('[TC-05] 키워드 검색 + 가격 낮은순 정렬', expected('검색어가 포함된 상품만 가격 오름차순으로 노출된다.'), async ({ search }) => {
  await search.open();
  await search.searchFor('서울');
  await search.sortBy('price-asc');

  const matched = ITEMS.filter((item) => item.name.includes('서울')).sort((a, b) => a.price - b.price);
  await expect(search.names).toHaveText(matched.map((item) => item.name));
  expect(await search.prices()).toEqual(matched.map((item) => item.price));
});

test('[TC-06] 존재하지 않는 키워드 검색', expected('"검색 결과가 없습니다"가 노출되고 에러가 없다.'), async ({ page, search }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await search.open();
  await search.searchFor('우주여행');

  await expect(search.emptyMessage).toBeVisible();
  await expect(search.cards).toHaveCount(0);
  await expect(search.error).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test('[TC-07] 카테고리 필터 유지 상태에서 키워드 검색', expected('카테고리와 검색어가 동시에(AND) 적용된 결과만 노출된다. (BUG-03 검증)'), async ({ search }) => {
  await search.open();
  await search.selectCategory('클래스');
  await search.searchFor('제주');

  await expect(search.categoryButton('클래스')).toHaveAttribute('aria-pressed', 'true');
  await expect(search.names).toHaveText(['제주 돌담 도자기 클래스']);
  await expect(search.categories).toHaveText(['클래스']);
});
