import type { Category } from '../shared/types.ts';

/** 외부 이미지 없이 카테고리마다 그리는 간단한 그림 */
const SHAPES: Record<Category, React.ReactNode> = {
  식당: (
    <>
      <circle cx="80" cy="50" r="26" />
      <circle cx="80" cy="50" r="15" className="hole" />
      <path d="M38 26v16a6 6 0 0 0 12 0V26M44 48v28M116 26c-8 6-8 22 0 26v24" className="line" />
    </>
  ),
  뷰티: (
    <>
      <path d="M80 76c-26 0-36-18-36-30 14 0 24 6 28 14-2-16 2-30 8-38 6 8 10 22 8 38 4-8 14-14 28-14 0 12-10 30-36 30Z" />
      <circle cx="80" cy="62" r="6" className="hole" />
    </>
  ),
  클래스: (
    <>
      <path d="M58 34h44c0 10-6 12-6 20 0 10 8 12 8 22H56c0-10 8-12 8-22 0-8-6-10-6-20Z" />
      <path d="M54 34h52M62 56h36" className="line" />
    </>
  ),
  전시: (
    <>
      <rect x="44" y="22" width="72" height="54" rx="3" />
      <path d="m52 68 18-22 13 14 9-9 16 17Z" className="hole" />
      <circle cx="98" cy="36" r="5" className="hole" />
    </>
  ),
};

const CLASS: Record<Category, string> = { 식당: 'food', 뷰티: 'beauty', 클래스: 'craft', 전시: 'show' };

export function Art({ category }: { category: Category }) {
  return (
    <svg className={`art art-${CLASS[category]}`} viewBox="0 0 160 100" aria-hidden="true">
      {SHAPES[category]}
    </svg>
  );
}
