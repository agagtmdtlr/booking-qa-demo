export type Category = '식당' | '뷰티' | '클래스' | '전시';
export type Region = '서울' | '부산' | '제주' | '강릉';
export type SortKey = 'popular' | 'price-asc' | 'price-desc';

export interface Item {
  id: number;
  name: string;
  category: Category;
  region: Region;
  price: number;
  /** 누적 예약 수. 인기순 정렬 기준 */
  popularity: number;
  summary: string;
  /** true면 바로 확정되지 않고, 업체가 확인할 때까지 '확인중'으로 둔다. */
  needsApproval?: boolean;
}

export interface Slot {
  id: string;
  date: string;
  time: string;
  capacity: number;
  remaining: number;
}

export interface ItemDetail extends Item {
  slots: Slot[];
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled';

export interface Booking {
  id: number;
  itemId: number;
  itemName: string;
  slotId: string;
  date: string;
  time: string;
  party: number;
  unitPrice: number;
  subtotal: number;
  couponCode: string | null;
  discount: number;
  total: number;
  status: BookingStatus;
  refundAmount: number | null;
  createdAt: string;
}

export interface User {
  id: number;
  email: string;
  name: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}
