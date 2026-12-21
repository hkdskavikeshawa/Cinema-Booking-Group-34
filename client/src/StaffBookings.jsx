import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import BookingForm from './BookingForm.jsx';
import { api } from './staffApi.js';

const API = import.meta.env.VITE_API_URL;

// Who a booking belongs to: a customer account, or a walk-in guest with no account.
function ownerOf(b) {
  if (b.customer) {
    return {
      key: `user:${b.customer._id ?? b.customer}`,
      name: b.customer.name,
      email: b.customer.email,
      walkIn: false,
    };
  }
  const name = b.guest?.name ?? 'Walk-in';
  const email = b.guest?.email ?? '';
  return { key: `guest:${email || name}`, name, email, phone: b.guest?.phone ?? '', walkIn: true };
}

// Groups bookings by person and showtime, keeping the newest group first.
function groupBookings(bookings) {
  const groups = new Map();
  for (const b of bookings) {
    const owner = ownerOf(b);
    const key = `${owner.key}|${b.screening?._id ?? b.screening}`;
    if (!groups.has(key)) groups.set(key, { key, owner, screening: b.screening, items: [] });
    groups.get(key).items.push(b);
  }
  return [...groups.values()];
}

// Two letters from a name, such as LS for Laki Sam.
function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

const money = (n) => Number(n ?? 0).toLocaleString('en-US');

function dateParts(value) {
  if (!value) return ['', ''];
  const d = new Date(value);
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return [day, `${weekday} · ${time}`];
}

// Small inline icons, so no icon library is needed.
const PlusIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);
const CheckIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const PencilIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
    <path d="M4 20h4L19 9l-4-4L4 16v4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);
const TrashIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

// Staff view of every booking, with add, edit and delete.
export default function StaffBookings({ token }) {
  const [bookings, setBookings] = useState([]);
  const [options, setOptions] = useState([]); // upcoming showtimes for the add form
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const formRef = useRef(null);

  const load = useCallback(() => {
    Promise.all([
      api('/api/bookings', {}, token),
      api('/api/films', {}, token),
      api('/api/screenings', {}, token),
    ])
      .then(([bookingList, filmList, screeningList]) => {
        const now = new Date();
        setBookings(bookingList);
        setOptions(
          screeningList
            .filter((s) => new Date(s.startsAt) > now)
            .map((s) => {
              const filmId = s.film?._id ?? s.film;
              const title = filmList.find((f) => f._id === filmId)?.title ?? 'Film';
              return {
                id: s._id,
                price: s.price,
                label: `${title} · ${new Date(s.startsAt).toLocaleString()}`,
              };
            })
        );
      })
      .catch((err) => setError(err.message));
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  // Live updates: the list reloads when a booking is made, changed or deleted for any upcoming
  // showtime. The page joins the room of every upcoming showtime, as the customer seat map does.
  const roomKey = options.map((o) => o.id).join(',');
  useEffect(() => {
    if (!roomKey) return undefined;
    const socket = io(API);
    socket.on('connect', () => {
      for (const screeningId of roomKey.split(',')) socket.emit('join-screening', { screeningId });
    });
    socket.on('seat-booked', load);
    socket.on('seat-released', load);
    return () => socket.disconnect();
  }, [roomKey, load]);

  // When the add or edit form opens, scroll it into view, because it sits above the table.
  useEffect(() => {
    if (adding || editing) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [adding, editing]);

  function startAdd() {
    setEditing(null);
    setAdding(true);
    setMessage('');
    setError('');
  }

  function startEdit(booking) {
    setAdding(false);
    setEditing(booking);
    setMessage('');
    setError('');
  }

  function saved(text) {
    setMessage(text);
    setAdding(false);
    setEditing(null);
    load();
  }

  function close() {
    setAdding(false);
    setEditing(null);
  }

  async function remove(booking) {
    if (!window.confirm(`Delete booking ${booking.reference}? Its seats will be freed and the record removed.`)) {
      return;
    }
    setMessage('');
    setError('');
    try {
      await api(`/api/bookings/${booking._id}`, { method: 'DELETE' }, token);
      setMessage(`Booking ${booking.reference} deleted.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const formOpen = adding || editing !== null;

  const groups = groupBookings(bookings);
  const seatCount = bookings.reduce((n, b) => n + b.seats.length, 0);
  const grandTotal = bookings.reduce((n, b) => n + (b.total ?? 0), 0);
  const customerCount = new Set(bookings.map((b) => ownerOf(b).key)).size;

  return (
    <div className="bk">
      <div className="bk-head">
        <div>
          <h2>Bookings</h2>
          <p className="bk-sub">
            Grouped by customer and showtime · {customerCount} customer{customerCount === 1 ? '' : 's'} ·{' '}
            {seatCount} seat{seatCount === 1 ? '' : 's'}
          </p>
        </div>
        <button type="button" className="bk-add" onClick={startAdd}>
          <PlusIcon /> Add booking
        </button>
      </div>

      {message && <div className="notice">{message}</div>}
      {error && <div className="alert" role="alert">{error}</div>}

      {formOpen && (
        <div ref={formRef} className="bk-form-wrap">
          <BookingForm
            key={editing ? editing._id : 'new'}
            token={token}
            booking={editing}
            options={options}
            onSaved={saved}
            onCancel={close}
          />
        </div>
      )}

      {bookings.length === 0 && !error && <p className="muted">No bookings yet.</p>}

      {bookings.length > 0 && (
        <div className="bk-scroll">
          <table className="bk-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Film</th>
                <th>Screen</th>
                <th>Starts</th>
                <th>Status</th>
                <th className="bk-num">Total</th>
                <th>Reference</th>
                <th>Seat</th>
                <th className="bk-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const seats = g.items.reduce((n, b) => n + b.seats.length, 0);
                const total = g.items.reduce((n, b) => n + (b.total ?? 0), 0);
                const price = g.screening?.price;
                const allConfirmed = g.items.every((b) => b.status === 'confirmed');
                const [day, when] = dateParts(g.screening?.startsAt);
                const span = g.items.length;
                return g.items.map((b, i) => (
                  <tr
                    key={b._id}
                    className={`${i === span - 1 ? 'bk-last' : ''} ${editing?._id === b._id ? 'bk-editing' : ''}`}
                  >
                    {i === 0 && (
                      <>
                        <td rowSpan={span}>
                          <div className="bk-person">
                            <span className={`bk-avatar ${g.owner.walkIn ? 'bk-avatar-guest' : ''}`}>
                              {initials(g.owner.name)}
                            </span>
                            <div>
                              <div className="bk-name">
                                {g.owner.name}
                                {g.owner.walkIn && <span className="bk-tag">Walk-in</span>}
                              </div>
                              <div className="bk-email">{g.owner.email}</div>
                              {g.owner.phone && <div className="bk-email">{g.owner.phone}</div>}
                            </div>
                          </div>
                        </td>
                        <td rowSpan={span} className="bk-strong">{g.screening?.film?.title}</td>
                        <td rowSpan={span}>{g.screening?.screen?.name}</td>
                        <td rowSpan={span}>
                          <div className="bk-strong">{day}</div>
                          <div className="bk-dim">{when}</div>
                        </td>
                        <td rowSpan={span}>
                          <span className={`bk-badge ${allConfirmed ? '' : 'bk-badge-warn'}`}>
                            {allConfirmed && <CheckIcon />}
                            {allConfirmed ? 'Confirmed' : 'Mixed'}
                          </span>
                          <div className="bk-dim">
                            {allConfirmed ? `All ${seats} seat${seats === 1 ? '' : 's'}` : `${seats} seats`}
                          </div>
                        </td>
                        <td rowSpan={span} className="bk-num">
                          <div className="bk-total">{money(total)}</div>
                          {price != null && seats * price === total && (
                            <div className="bk-dim">
                              {seats} × {money(price)}
                            </div>
                          )}
                        </td>
                      </>
                    )}
                    <td className="bk-ref">{b.reference}</td>
                    <td>
                      <div className="bk-pills">
                        {b.seats.map((seat) => (
                          <span key={seat} className="bk-pill">{seat}</span>
                        ))}
                      </div>
                    </td>
                    <td className="bk-right">
                      <div className="bk-actions">
                        <button type="button" className="bk-btn" onClick={() => startEdit(b)}>
                          <PencilIcon /> {editing?._id === b._id ? 'Editing' : 'Edit'}
                        </button>
                        <button type="button" className="bk-btn bk-btn-danger" onClick={() => remove(b)}>
                          <TrashIcon /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ));
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5} className="bk-foot-label">All bookings</td>
                <td className="bk-num bk-total">{money(grandTotal)}</td>
                <td className="bk-dim">
                  {bookings.length} reference{bookings.length === 1 ? '' : 's'}
                </td>
                <td className="bk-dim">
                  {seatCount} seat{seatCount === 1 ? '' : 's'}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}