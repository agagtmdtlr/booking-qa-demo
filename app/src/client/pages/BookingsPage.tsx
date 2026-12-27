import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDate, kstToday } from '../../shared/date.ts';
import { refundFor, won } from '../../shared/pricing.ts';
import type { Booking } from '../../shared/types.ts';
import { api } from '../api.ts';

export function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.bookings().then((res) => setBookings(res.bookings), (err: Error) => setError(err.message));
  }, []);

  const replace = (updated: Booking) =>
    setBookings((list) => list?.map((b) => (b.id === updated.id ? updated : b)) ?? null);

  return (
    <>
      <h1>내 예약</h1>
      {error && <p className="message error" role="alert">{error}</p>}
      {bookings?.length === 0 && (
        <div className="notice">
          <p><strong>아직 예약이 없어요</strong></p>
          <p><Link to="/">예약할 곳 둘러보기</Link></p>
        </div>
      )}
      <ul className="bookings">
        {bookings?.map((booking) => <BookingRow key={booking.id} booking={booking} onChange={replace} />)}
      </ul>
    </>
  );
}

const STATUS = { pending: '확인중', confirmed: '확정', cancelled: '취소' };

function BookingRow({ booking, onChange }: { booking: Booking; onChange: (booking: Booking) => void }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const active = booking.status !== 'cancelled';
  const refund = refundFor(booking.total, booking.date, kstToday());

  const cancel = async () => {
    try {
      onChange(await api.cancel(booking.id));
      setAsking(false);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <li className="panel" data-testid="booking" data-booking-id={booking.id}>
      <div className="booking-head">
        <h2>{booking.itemName}</h2>
        <span className={`badge ${booking.status}`} data-testid="booking-status">{STATUS[booking.status]}</span>
      </div>
      <p>{formatDate(booking.date)} {booking.time} · {booking.party}명 · <strong>{won(booking.total)}</strong></p>
      {booking.status === 'pending' && <p className="hint">아직 확정이 아니에요. 업체가 확인하면 확정돼요.</p>}
      {!active && <p data-testid="booking-refund">환불 금액 {won(booking.refundAmount ?? 0)}</p>}

      <details>
        <summary>상세 보기</summary>
        <dl className="summary">
          <div><dt>예약번호</dt><dd>{booking.id}</dd></div>
          <div><dt>상품 금액</dt><dd>{won(booking.unitPrice)} × {booking.party}명 = {won(booking.subtotal)}</dd></div>
          <div><dt>쿠폰</dt><dd>{booking.couponCode ? `${booking.couponCode} (-${won(booking.discount)})` : '없음'}</dd></div>
        </dl>
      </details>

      {active && !asking && <button type="button" onClick={() => setAsking(true)}>예약 취소</button>}
      {asking && (
        <div className="confirm" role="group" aria-label="예약 취소 확인">
          <p data-testid="cancel-notice">취소 수수료 {won(booking.total - refund)}, 환불 예정 금액 {won(refund)}이에요.</p>
          <button type="button" className="danger" onClick={cancel}>취소하기</button>
          <button type="button" onClick={() => setAsking(false)}>유지하기</button>
        </div>
      )}
      {error && <p className="message error" role="alert">{error}</p>}
    </li>
  );
}
