/** 의도적 결함 스위치. 1=재고 경계값, 2=쿠폰 할인 계산, 3=카테고리+검색 조건 */
export type BugId = 1 | 2 | 3;
export type Bugs = ReadonlySet<BugId>;

export const BUG_HEADER = 'X-Bug-Mode';

export const BUG_INFO: Record<BugId, { code: string; title: string; tc: string }> = {
  1: { code: 'BUG-01', title: '정원을 넘겨도 예약이 확정됨', tc: 'TC-09' },
  2: { code: 'BUG-02', title: '2명 이상이면 쿠폰 할인이 중복 계산됨', tc: 'TC-11' },
  3: { code: 'BUG-03', title: '검색하면 카테고리 필터가 풀림', tc: 'TC-07' },
};

export function parseBugs(value: string | null | undefined): Set<BugId> {
  const ids = (value ?? '').split(',').map((part) => Number(part.trim()));
  return new Set(([1, 2, 3] as const).filter((id) => ids.includes(id)));
}

export function formatBugs(bugs: Bugs): string {
  return [...bugs].sort().join(',');
}
