import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BOOKING_WINDOW_DAYS, MAX_PARTY } from '../../shared/catalog.ts';
import { addDays, formatDate, kstToday } from '../../shared/date.ts';
import { COUPONS, quote, won } from '../../shared/pricing.ts';
import { PLANTED } from '../../shared/release.ts';
import type { Booking, ItemDetail, Slot } from '../../shared/types.ts';
import { ApiError, api } from '../api.ts';
import { Art } from '../Art.tsx';
import { getSession } from '../session.ts';

export function DetailPage() {
  const { id = '' } = useParams();
  const [item, setItem] = useState<ItemDetail | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => api.item(id).then(setItem, (err: Error) => setError(err.message)), [id]);
  useEffect(() => void load(), [load]);

  if (error) {
    return (
      <section className="notice">
        <h1>{error}</h1>
        <p><Link to="/">목록으로 돌아가기</Link></p>
      </section>
    );
  }
  if (!item) return null;

  return (
    <div className="detail">
      <article>
        <Art category={item.category} />
        <p className="meta">{item.category} · {item.region}</p>
        <h1>{item.name}</h1>
        <p>{item.summary}</p>
        <p className="price">{won(item.price)} <small>1인</small></p>
        {item.needsApproval && <p className="hint">신청하면 업체가 확인한 뒤에 확정되는 상품이에요.</p>}
        <p className="hint">이용 3일 전까지 취소하면 전액, 그 뒤에는 절반을 환불해 드려요.</p>
      </article>
      <BookingForm item={item} onBooked={load} />
    </div>
  );
}

function BookingForm({ item, onBooked }: { item: ItemDetail; onBooked: () => void }) {
  const navigate = useNavigate();
  const today = kstToday();
  const firstDate = addDays(today, 1);
  const [date, setDate] = useState(firstDate);
  const [slotId, setSlotId] = useState('');
  const [party, setParty] = useState(1);
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Booking | null>(null);

  const slots = item.slots.filter((slot) => slot.date === date);
  const slot = slots.find((s) => s.id === slotId);
  const price = quote(item.price, party, coupon, today);

  const dateError =
    date <= today
      ? '지난 날짜와 당일은 예약할 수 없어요.'
      : slots.length === 0
        ? `${BOOKING_WINDOW_DAYS}일 뒤까지만 예약할 수 있어요.`
        : '';
  const overCapacity = !PLANTED && slot !== undefined && party > slot.remaining;
  const partyError =
    party < 1 ? '인원은 1명 이상 선택해 주세요.' : overCapacity ? `잔여 정원은 ${slot.remaining}명이에요.` : '';
  const canBook = slot !== undefined && !dateError && !partyError && !price.couponError && !busy;

  const changeParty = (next: number) => {
    setParty(next);
    setCouponError('');
  };

  const applyCoupon = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('coupon') ?? '').trim();
    if (!code) {
      setCoupon(null);
      setCouponError('');
      return;
    }
    const result = quote(item.price, party, code, today);
    setCoupon(result.coupon?.code ?? null);
    setCouponError(result.couponError?.message ?? '');
  };

  const book = async () => {
    if (!slot) return;
    if (!getSession()) {
      navigate(`/login?next=${encodeURIComponent(`/items/${item.id}`)}`);
      return;
    }
    setBusy(true);
    setError('');
    setDone(null);
    try {
      setDone(await api.book({ itemId: item.id, slotId: slot.id, party, couponCode: coupon }));
      setSlotId('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate(`/login?next=${encodeURIComponent(`/items/${item.id}`)}`);
        return;
      }
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
    onBooked();
  };

  return (
    <section className="panel booking-form" aria-label="예약하기">
      <h2>예약하기</h2>

      <label>
        날짜
        <input
          type="date"
          value={date}
          min={firstDate}
          max={addDays(today, BOOKING_WINDOW_DAYS)}
          onChange={(event) => {
            setDate(event.target.value);
            setSlotId('');
          }}
        />
      </label>
      {dateError && <p className="message error" role="alert">{dateError}</p>}

      {!dateError && (
        <div className="slots" role="group" aria-label="시간">
          {slots.map((s) => (
            <SlotButton key={s.id} slot={s} selected={s.id === slotId} onSelect={() => setSlotId(s.id)} />
          ))}
        </div>
      )}

      <div className="stepper" role="group" aria-label="인원">
        <span>인원</span>
        <button type="button" aria-label="인원 줄이기" disabled={party <= 0} onClick={() => changeParty(party - 1)}>−</button>
        <output aria-label="선택한 인원">{party}명</output>
        <button type="button" aria-label="인원 늘리기" disabled={party >= MAX_PARTY} onClick={() => changeParty(party + 1)}>+</button>
      </div>
      {partyError && <p className="message error" role="alert">{partyError}</p>}

      <form className="coupon" onSubmit={applyCoupon}>
        <label>
          쿠폰 코드
          <input name="coupon" autoComplete="off" list="coupon-codes" placeholder="예: WELCOME5000" />
        </label>
        <datalist id="coupon-codes">
          {COUPONS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
        </datalist>
        <button type="submit">적용</button>
      </form>
      {(couponError || price.couponError) && (
        <p className="message error" role="alert">{couponError || price.couponError?.message}</p>
      )}
      {price.coupon && <p className="message ok">{price.coupon.code} 적용: {price.coupon.label}</p>}

      <dl className="summary">
        <div>
          <dt>{won(item.price)} × {party}명</dt>
          <dd data-testid="price-subtotal">{won(price.subtotal)}</dd>
        </div>
        <div>
          <dt>할인</dt>
          <dd data-testid="price-discount">{price.discount ? `-${won(price.discount)}` : won(0)}</dd>
        </div>
        <div className="total">
          <dt>총액</dt>
          <dd data-testid="price-total">{won(price.total)}</dd>
        </div>
      </dl>

      {error && <p className="message error" role="alert">{error}</p>}
      <button type="button" className="primary wide" disabled={!canBook} onClick={book}>예약하기</button>

      {done && (
        <div className="message ok" role="status">
          <strong>{done.status === 'pending' ? '예약 신청이 접수되었습니다' : '예약이 완료되었습니다'}</strong>
          {done.status === 'pending' && <p>아직 확정이 아니에요. 업체가 확인하면 확정돼요.</p>}
          <p>
            예약번호 {done.id} · {formatDate(done.date)} {done.time} · {done.party}명 · {won(done.total)}
          </p>
          <Link to="/bookings">내 예약에서 보기</Link>
        </div>
      )}
    </section>
  );
}

function SlotButton({ slot, selected, onSelect }: { slot: Slot; selected: boolean; onSelect: () => void }) {
  const soldOut = slot.remaining <= 0;
  return (
    <button type="button" aria-pressed={selected} disabled={soldOut && !PLANTED} onClick={onSelect}>
      <span>{slot.time}</span>
      <small>{soldOut ? '마감' : `잔여 ${slot.remaining}명`}</small>
    </button>
  );
}
