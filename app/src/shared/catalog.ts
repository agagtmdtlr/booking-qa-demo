import { addDays } from './date.ts';
import type { Category, Item, Region, Slot } from './types.ts';

export const CATEGORIES: Category[] = ['식당', '뷰티', '클래스', '전시'];
export const REGIONS: Region[] = ['서울', '부산', '제주', '강릉'];

export const ITEMS: Item[] = [
  { id: 1, name: '제주 돌담 도자기 클래스', category: '클래스', region: '제주', price: 45000, popularity: 982, summary: '물레를 돌려 나만의 그릇을 빚는 90분 수업이에요. 완성품은 구워서 보내 드려요.' },
  { id: 2, name: '서울 한옥 다도 클래스', category: '클래스', region: '서울', price: 38000, popularity: 764, summary: '조용한 한옥에서 계절 차 세 가지를 우려 보는 시간이에요.', needsApproval: true },
  { id: 3, name: '강릉 바다 서핑 클래스', category: '클래스', region: '강릉', price: 69000, popularity: 655, summary: '처음 타는 분을 위한 기초 수업이에요. 보드와 슈트를 모두 빌려 드려요.' },
  { id: 4, name: '제주 바당 해산물 식당', category: '식당', region: '제주', price: 52000, popularity: 1204, summary: '그날 잡은 해산물로 차리는 저녁 코스예요.' },
  { id: 5, name: '서울 골목 파스타 식당', category: '식당', region: '서울', price: 27000, popularity: 1120, summary: '생면을 직접 뽑는 여덟 자리 작은 식당이에요.' },
  { id: 6, name: '부산 달맞이 브런치', category: '식당', region: '부산', price: 22000, popularity: 843, summary: '바다가 보이는 창가에서 즐기는 느긋한 브런치예요.' },
  { id: 7, name: '서울 숲길 헤드 스파', category: '뷰티', region: '서울', price: 58000, popularity: 597, summary: '두피 진단부터 마사지까지 이어지는 60분 관리예요.' },
  { id: 8, name: '부산 바다향 네일 살롱', category: '뷰티', region: '부산', price: 41000, popularity: 512, summary: '손 관리와 젤 네일을 한 번에 받는 코스예요.' },
  { id: 9, name: '제주 동백 피부 관리', category: '뷰티', region: '제주', price: 76000, popularity: 468, summary: '동백 오일을 쓰는 보습 중심 피부 관리예요.' },
  { id: 10, name: '강릉 빛과 파도 전시', category: '전시', region: '강릉', price: 18000, popularity: 905, summary: '파도 소리와 빛으로 채운 다섯 개의 방을 걸어요.' },
  { id: 11, name: '서울 종이 건축 전시', category: '전시', region: '서울', price: 15000, popularity: 688, summary: '종이로 지은 도시 모형을 가까이에서 볼 수 있어요.' },
  { id: 12, name: '부산 항구 사진 전시', category: '전시', region: '부산', price: 12000, popularity: 431, summary: '항구의 새벽을 담은 사진 80점을 소개해요.' },
];

export const SLOT_TIMES = ['11:00', '14:00', '18:00'];
export const SLOT_CAPACITY = 8;
/** 내일부터 14일 뒤까지 예약할 수 있다. */
export const BOOKING_WINDOW_DAYS = 14;
export const MAX_PARTY = 6;

/**
 * 다른 손님이 이미 예약한 인원(시드 데이터).
 * 경계값을 언제든 재현할 수 있도록 모든 상품의 "내일" 슬롯은 고정한다.
 *   내일 11:00 → 잔여 1명 / 내일 14:00 → 잔여 0명(마감)
 */
function seededReserved(itemId: number, dayIndex: number, date: string, timeIndex: number): number {
  if (dayIndex === 1 && timeIndex === 0) return SLOT_CAPACITY - 1;
  if (dayIndex === 1 && timeIndex === 1) return SLOT_CAPACITY;
  return (itemId * 5 + Number(date.slice(8)) * 3 + timeIndex * 2) % 3;
}

/** reservedOf: 이 데모에서 들어온 예약(확인중 포함) 인원 합계. 정원 확인이 빠진 버전에서는 결과가 음수일 수 있다. */
export function buildSlots(itemId: number, today: string, reservedOf: (slotId: string) => number): Slot[] {
  const slots: Slot[] = [];
  for (let day = 1; day <= BOOKING_WINDOW_DAYS; day += 1) {
    const date = addDays(today, day);
    SLOT_TIMES.forEach((time, timeIndex) => {
      const id = `${itemId}_${date}_${time.replace(':', '')}`;
      const reserved = seededReserved(itemId, day, date, timeIndex) + reservedOf(id);
      slots.push({ id, date, time, capacity: SLOT_CAPACITY, remaining: SLOT_CAPACITY - reserved });
    });
  }
  return slots;
}
