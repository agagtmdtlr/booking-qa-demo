import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CATEGORIES, REGIONS } from '../../shared/catalog.ts';
import { won } from '../../shared/pricing.ts';
import type { Item } from '../../shared/types.ts';
import { api } from '../api.ts';
import { Art } from '../Art.tsx';

const FILTERS = ['q', 'category', 'region', 'sort'] as const;

export function ListPage() {
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');

  const filters = Object.fromEntries(FILTERS.map((key) => [key, params.get(key) ?? '']));
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();

  useEffect(() => {
    let stale = false;
    setError('');
    api.items(new URLSearchParams(query)).then(
      (res) => !stale && setItems(res.items),
      (err: Error) => !stale && setError(err.message),
    );
    return () => {
      stale = true;
    };
  }, [query]);

  const update = (key: (typeof FILTERS)[number], value: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });

  return (
    <>
      <section className="intro">
        <h1>오늘은 무엇을 예약할까요?</h1>
        <form
          key={filters.q}
          className="search"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            update('q', String(new FormData(event.currentTarget).get('q') ?? '').trim());
          }}
        >
          <input name="q" type="search" aria-label="검색어" placeholder="상품 이름으로 검색" defaultValue={filters.q} />
          <button type="submit" className="primary">검색</button>
        </form>
      </section>

      <section className="filters" aria-label="필터와 정렬">
        <div className="chips" role="group" aria-label="카테고리">
          {['', ...CATEGORIES].map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={filters.category === category}
              onClick={() => update('category', category)}
            >
              {category || '전체'}
            </button>
          ))}
        </div>
        <div className="selects">
          <select aria-label="지역" value={filters.region} onChange={(e) => update('region', e.target.value)}>
            <option value="">모든 지역</option>
            {REGIONS.map((region) => <option key={region}>{region}</option>)}
          </select>
          <select aria-label="정렬" value={filters.sort || 'popular'} onChange={(e) => update('sort', e.target.value)}>
            <option value="popular">인기순</option>
            <option value="price-asc">가격 낮은순</option>
            <option value="price-desc">가격 높은순</option>
          </select>
        </div>
      </section>

      {error && <p className="message error" role="alert">{error}</p>}
      {items && !error && (
        <section aria-label="검색 결과">
          <p className="count" role="status">{items.length}개 상품</p>
          {items.length === 0 ? (
            <div className="notice">
              <p><strong>검색 결과가 없습니다</strong></p>
              <p>검색어나 필터를 바꿔 보세요.</p>
            </div>
          ) : (
            <ul className="cards">
              {items.map((item) => (
                <li key={item.id} data-testid="item-card">
                  <Link to={`/items/${item.id}`}>
                    <Art category={item.category} />
                    <div className="card-body">
                      <p className="meta">
                        <span data-testid="item-category">{item.category}</span> · {item.region}
                      </p>
                      <h2>{item.name}</h2>
                      <p className="price" data-testid="item-price">{won(item.price)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
