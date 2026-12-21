import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api } from './staffApi.js';

const API = import.meta.env.VITE_API_URL;

// Groups the flat seat list into rows: A, B, C and so on.
function groupByRow(seats) {
  const rows = new Map();
  for (const s of seats) {
    const row = s.seat.replace(/\d+$/, '');
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(s);
  }
  return [...rows];
}

// Who a booking belongs to, for the edit heading: an account, or a walk-in guest.
function ownerText(booking) {
  if (booking.customer) return `${booking.customer.name} (${booking.customer.email})`;
  const g = booking.guest ?? {};
  return `${g.name ?? 'Walk-in'} (walk-in${g.email ? `, ${g.email}` : ''}${g.phone ? `, ${g.phone}` : ''})`;
}

// Staff form to add a booking or to edit the seats of one booking.
// Adding: if the email belongs to an account, the booking goes on that account. If not, staff
// type the customer's name (and a phone number if they like) and it is saved as a walk-in.
// Staff see the same live seat map as customers. Clicking a free seat holds it, just like a
// customer's click, so customers see it as held straight away. Seats held or booked by others
// cannot be chosen. Holds that are not booked are given back when the form closes.
export default function BookingForm({ token, booking, options, onSaved, onCancel }) {
  const isEdit = booking !== null;
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [screeningId, setScreeningId] = useState(
    isEdit ? String(booking.screening?._id ?? booking.screening) : ''
  );
  const [chosen, setChosen] = useState(isEdit ? [...booking.seats] : []);
  const [seatMap, setSeatMap] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const price = isEdit
    ? booking.screening?.price ?? 0
    : options.find((o) => o.id === screeningId)?.price ?? 0;
  const ownSeats = isEdit ? booking.seats : [];

  // Loads the seat map for the chosen showtime.
  // A chosen seat that someone else has just held or booked is dropped from the selection.
  const loadMap = useCallback(() => {
    if (!screeningId) return;
    const keep = booking ? booking.seats : [];
    api(`/api/holds/${screeningId}`, {}, token)
      .then((data) => {
        setSeatMap(data);
        const ok = new Set(
          data.seats.filter((s) => s.state === 'free' || s.state === 'mine').map((s) => s.seat)
        );
        setChosen((c) => c.filter((seat) => ok.has(seat) || keep.includes(seat)));
      })
      .catch((err) => setError(err.message));
  }, [screeningId, token, booking]);

  // Gives back the staff member's holds that were not booked. The booking's own seats are
  // never held, so they are skipped.
  const releaseHolds = useCallback(
    (id, seats) => {
      const keep = booking ? booking.seats : [];
      const mine = seats.filter((seat) => !keep.includes(seat));
      if (!id || mine.length === 0) return Promise.resolve();
      return api('/api/holds/release', { method: 'POST', body: { screeningId: id, seats: mine } }, token).catch(
        () => {}
      );
    },
    [token, booking]
  );

  // Remembers the latest selection, so the holds can be given back when the form closes.
  const latest = useRef({ screeningId, chosen });
  useEffect(() => {
    latest.current = { screeningId, chosen };
  }, [screeningId, chosen]);
  useEffect(
    () => () => {
      releaseHolds(latest.current.screeningId, latest.current.chosen);
    },
    [releaseHolds]
  );

  useEffect(() => {
    loadMap();
  }, [loadMap]);

  // Live updates, the same as the customer seat map: any hold, booking or release reloads the map.
  useEffect(() => {
    if (!screeningId) return undefined;
    const socket = io(API);
    // After a reconnect the server has forgotten the room, so join on every connect.
    socket.on('connect', () => socket.emit('join-screening', { screeningId }));
    socket.on('seat-held', loadMap);
    socket.on('seat-released', loadMap);
    socket.on('seat-booked', loadMap);
    return () => socket.disconnect();
  }, [screeningId, loadMap]);

  // A map is used only when it belongs to the showtime now chosen.
  const map = seatMap && seatMap.screeningId === screeningId ? seatMap : null;

  // Free seats, seats this staff member holds, and (in edit mode) the booking's own seats.
  function selectable(s) {
    return s.state === 'free' || s.state === 'mine' || ownSeats.includes(s.seat);
  }

  function classFor(s) {
    if (chosen.includes(s.seat)) return 'mine';
    if (ownSeats.includes(s.seat)) return 'free';
    return s.state;
  }

  function changeScreening(value) {
    releaseHolds(screeningId, chosen);
    setScreeningId(value);
    setChosen([]);
  }

  // Clicking a seat holds it on the server, so everyone watching sees it as held.
  // Clicking it again gives it back. The booking's own seats (edit mode) are only ticked.
  async function toggle(seat) {
    const own = ownSeats.includes(seat);
    const picked = chosen.includes(seat);
    if (own) {
      setChosen((c) => (picked ? c.filter((x) => x !== seat) : [...c, seat]));
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (picked) {
        await api('/api/holds/release', { method: 'POST', body: { screeningId, seats: [seat] } }, token);
        setChosen((c) => c.filter((x) => x !== seat));
      } else {
        await api('/api/holds', { method: 'POST', body: { screeningId, seats: [seat] } }, token);
        setChosen((c) => [...c, seat]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      loadMap();
    }
  }

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (isEdit) {
        const saved = await api(
          `/api/bookings/${booking._id}`,
          { method: 'PUT', body: { seats: chosen } },
          token
        );
        latest.current = { screeningId, chosen: [] }; // booked, so nothing to give back
        onSaved(`Booking ${saved.reference} updated.`);
      } else {
        const customerEmail = email.trim();
        const saved = await api(
          '/api/bookings/staff',
          {
            method: 'POST',
            body: {
              customerEmail,
              customerName: name.trim(),
              phone: phone.trim(),
              screeningId,
              seats: chosen,
            },
          },
          token
        );
        latest.current = { screeningId, chosen: [] }; // booked, so nothing to give back
        onSaved(
          saved.customer
            ? `Booking ${saved.reference} added to the account ${customerEmail}.`
            : `Walk-in booking ${saved.reference} added for ${saved.guest?.name} (${customerEmail}).`
        );
      }
    } catch (err) {
      setError(err.message);
      loadMap(); // the seats may have changed, so reload the map
    } finally {
      setBusy(false);
    }
  }

  const rows = map ? groupByRow(map.seats) : [];

  return (
    <form className="card wide booking-form" onSubmit={save}>
      <h3>{isEdit ? `Edit booking ${booking.reference}` : 'Add a booking'}</h3>

      {isEdit ? (
        <p className="muted">
          {ownerText(booking)} · {booking.screening?.film?.title} ·{' '}
          {new Date(booking.screening?.startsAt).toLocaleString()}
        </p>
      ) : (
        <>
          <label>
            Customer email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Customer name (only needed if they have no account)
            <input type="text" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Phone (optional, for walk-ins)
            <input type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <p className="bk-hint">
            If the email belongs to an account, the booking is added to that account. If not, it is
            saved as a walk-in with this name and email.
          </p>
          <label>
            Showtime
            <select required value={screeningId} onChange={(e) => changeScreening(e.target.value)}>
              <option value="">Choose a showtime</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {!isEdit && !screeningId && <p className="muted">Choose a showtime to see its seats.</p>}
      {screeningId && !map && !error && <p className="muted">Loading seats…</p>}

      {map && (
        <>
          <div className="seat-map">
            {rows.map(([row, seats]) => (
              <div className="seat-row" key={row}>
                <span className="row-label">{row}</span>
                {seats.map((s) => (
                  <button
                    key={s.seat}
                    type="button"
                    className={`seat ${classFor(s)}`}
                    title={s.seat}
                    disabled={busy || !selectable(s)}
                    onClick={() => toggle(s.seat)}
                  >
                    {s.seat.slice(row.length)}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <p className="muted">
            Selected: {chosen.length ? [...chosen].sort().join(', ') : 'none'} · Total{' '}
            {(chosen.length * price).toFixed(2)}
          </p>
        </>
      )}

      {error && <div className="alert" role="alert">{error}</div>}

      <div className="seat-actions">
        <button type="button" className="btn btn-ghost btn-small" onClick={loadMap}>
          Refresh seats
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={onCancel}>
          Close
        </button>
        <button type="submit" className="btn" disabled={busy || chosen.length === 0 || !map}>
          {isEdit ? 'Save seats' : 'Add booking'}
        </button>
      </div>
    </form>
  );
}