import type { Bugs } from '../shared/bugs.ts';
import { ITEMS, MAX_PARTY, buildSlots } from '../shared/catalog.ts';
import { kstToday } from '../shared/date.ts';
import { quote, refundFor } from '../shared/pricing.ts';
import type { Booking, Item, ItemDetail, User } from '../shared/types.ts';

/** 저장소에 그대로 들어가는 데이터. 잔여 정원은 확정 예약에서 계산하므로 따로 저장하지 않는다. */
export interface Db {
  nextBookingId: number;
  sessions: Record<string, number>;
  bookings: (Booking & { userId: number })[];
}

export interface ApiRequest {
  method: string;
  /** /api 뒤의 경로. 예: /items/1 */
  path: string;
  query: URLSearchParams;
  token: string | null;
  body: unknown;
  bugs: Bugs;
}

export interface ApiResult {
  status: number;
  body: unknown;
  /** true면 바뀐 db를 저장해야 한다. */
  changed?: boolean;
}

interface Account extends User {
  password: string;
}

/** 가상 스토어의 목업 계정. 실제 계정 정보가 아니다. */
const ACCOUNTS: Account[] = [
  { id: 1, email: 'demo@example.com', password: 'demo1234', name: '김하루' },
  { id: 2, email: 'guest@example.com', password: 'guest1234', name: '이나들' },
];

export const emptyDb = (): Db => ({ nextBookingId: 1001, sessions: {}, bookings: [] });

const fail = (status: number, code: string, message: string): ApiResult => ({ status, body: { error: { code, message } } });

const field = (body: unknown, name: string): unknown =>
  body !== null && typeof body === 'object' ? (body as Record<string, unknown>)[name] : undefined;

function publicBooking({ userId: _userId, ...booking }: Db['bookings'][number]): Booking {
  return booking;
}

function detailOf(item: Item, db: Db, today: string): ItemDetail {
  const reservedOf = (slotId: string) =>
    db.bookings.filter((b) => b.slotId === slotId && b.status === 'confirmed').reduce((sum, b) => sum + b.party, 0);
  return { ...item, slots: buildSlots(item.id, today, reservedOf) };
}

export function handle(req: ApiRequest, db: Db, now: Date = new Date()): ApiResult {
  const today = kstToday(now);
  const route = `${req.method} ${req.path.replace(/\/+$/, '')}`;
  const userId = req.token ? db.sessions[req.token] : undefined;

  if (route === 'POST /auth/login') return login(req, db);
  if (route === 'POST /auth/logout') {
    if (req.token) delete db.sessions[req.token];
    return { status: 204, body: null, changed: true };
  }
  if (route === 'GET /items') return listItems(req);

  const itemMatch = route.match(/^GET \/items\/(\d+)$/);
  if (itemMatch) {
    const item = ITEMS.find((i) => i.id === Number(itemMatch[1]));
    if (!item) return fail(404, 'ITEM_NOT_FOUND', '상품을 찾을 수 없어요.');
    const detail = detailOf(item, db, today);
    const slots = detail.slots.map((slot) => ({ ...slot, remaining: Math.max(slot.remaining, 0) }));
    return { status: 200, body: { ...detail, slots } };
  }

  if (/^(GET|POST) \/bookings$/.test(route) || /^DELETE \/bookings\/\d+$/.test(route)) {
    if (userId === undefined) return fail(401, 'UNAUTHORIZED', '로그인이 필요해요.');
    if (req.method === 'POST') return createBooking(req, db, userId, now, today);
    const mine = db.bookings.filter((b) => b.userId === userId);
    if (req.method === 'GET') return { status: 200, body: { bookings: mine.map(publicBooking).reverse() } };

    const booking = mine.find((b) => b.id === Number(req.path.split('/')[2]));
    if (!booking) return fail(404, 'BOOKING_NOT_FOUND', '예약을 찾을 수 없어요.');
    if (booking.status === 'cancelled') return fail(409, 'ALREADY_CANCELLED', '이미 취소된 예약이에요.');
    booking.status = 'cancelled';
    booking.refundAmount = refundFor(booking.total, booking.date, today);
    return { status: 200, body: publicBooking(booking), changed: true };
  }

  return fail(404, 'NOT_FOUND', '없는 API 주소예요.');
}

function login(req: ApiRequest, db: Db): ApiResult {
  const email = field(req.body, 'email');
  const password = field(req.body, 'password');
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return fail(400, 'INVALID_INPUT', '이메일과 비밀번호를 모두 입력해 주세요.');
  }
  const account = ACCOUNTS.find((a) => a.email === email.trim().toLowerCase() && a.password === password);
  if (!account) return fail(401, 'INVALID_CREDENTIALS', '이메일 또는 비밀번호가 올바르지 않아요.');
  const token = crypto.randomUUID();
  db.sessions[token] = account.id;
  const user: User = { id: account.id, email: account.email, name: account.name };
  return { status: 200, body: { token, user }, changed: true };
}

function listItems({ query, bugs }: ApiRequest): ApiResult {
  const q = (query.get('q') ?? '').trim().toLowerCase();
  let category = query.get('category') ?? '';
  const region = query.get('region') ?? '';
  // BUG-03: 검색어가 들어오면 카테고리 조건을 잃어버린다.
  if (bugs.has(3) && q) category = '';

  const items = ITEMS.filter(
    (item) =>
      (!q || item.name.toLowerCase().includes(q)) &&
      (!category || item.category === category) &&
      (!region || item.region === region),
  );
  const sort = query.get('sort') ?? 'popular';
  if (sort === 'price-asc') items.sort((a, b) => a.price - b.price);
  else if (sort === 'price-desc') items.sort((a, b) => b.price - a.price);
  else items.sort((a, b) => b.popularity - a.popularity);
  return { status: 200, body: { items, total: items.length } };
}

function createBooking(req: ApiRequest, db: Db, userId: number, now: Date, today: string): ApiResult {
  const itemId = field(req.body, 'itemId');
  const slotId = field(req.body, 'slotId');
  const party = field(req.body, 'party');
  const couponCode = field(req.body, 'couponCode') ?? null;

  const item = ITEMS.find((i) => i.id === itemId);
  if (!item) return fail(404, 'ITEM_NOT_FOUND', '상품을 찾을 수 없어요.');
  if (typeof party !== 'number' || !Number.isInteger(party) || party < 1 || party > MAX_PARTY) {
    return fail(400, 'INVALID_PARTY', `인원은 1명부터 ${MAX_PARTY}명까지 선택할 수 있어요.`);
  }
  if (couponCode !== null && typeof couponCode !== 'string') return fail(400, 'INVALID_INPUT', '쿠폰 코드가 올바르지 않아요.');

  const date = typeof slotId === 'string' ? (slotId.split('_')[1] ?? '') : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today) {
    return fail(400, 'PAST_DATE', '지난 날짜와 당일은 예약할 수 없어요.');
  }
  const slot = detailOf(item, db, today).slots.find((s) => s.id === slotId);
  if (!slot) return fail(404, 'SLOT_NOT_FOUND', '예약할 수 없는 시간이에요.');
  if (db.bookings.some((b) => b.userId === userId && b.slotId === slot.id && b.status === 'confirmed')) {
    return fail(409, 'DUPLICATE_BOOKING', '같은 시간에 이미 예약이 있어요.');
  }
  // BUG-01: 잔여 정원 확인을 건너뛰어 마감 슬롯도, 정원을 넘는 인원도 확정된다.
  if (!req.bugs.has(1) && party > slot.remaining) {
    return fail(409, 'CAPACITY_EXCEEDED', slot.remaining > 0 ? `잔여 정원은 ${slot.remaining}명이에요.` : '마감된 시간이에요.');
  }

  const price = quote(item.price, party, couponCode, today, req.bugs);
  if (price.couponError) return fail(400, price.couponError.code, price.couponError.message);

  const booking: Db['bookings'][number] = {
    id: db.nextBookingId,
    userId,
    itemId: item.id,
    itemName: item.name,
    slotId: slot.id,
    date: slot.date,
    time: slot.time,
    party,
    unitPrice: item.price,
    subtotal: price.subtotal,
    couponCode: price.coupon?.code ?? null,
    discount: price.discount,
    total: price.total,
    status: 'confirmed',
    refundAmount: null,
    createdAt: now.toISOString(),
  };
  db.nextBookingId += 1;
  db.bookings.push(booking);
  return { status: 201, body: publicBooking(booking), changed: true };
}
