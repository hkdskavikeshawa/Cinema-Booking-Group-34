import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import Terms from './Terms.jsx';

const API = import.meta.env.VITE_API_URL;
// Holds that expire without an event are caught by this refresh.
const REFRESH_MS = 30_000;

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

// Picks seats and confirms a new booking. Customers cannot change or cancel it afterwards.
export default function SeatPicker({ token, screening, title, onClose }) {
  const [seatMap, setSeatMap] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const screeningId = screening._id;
  const expiresAt = seatMap?.myExpiresAt ?? null;

  // The server decides every seat state. The client only draws what it is told.
  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/holds/${screeningId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSeatMap(data);
    } catch (err) {
      setMessage(err.message || 'Could not load seats');
    }
  }, [screeningId, token]);

  // First load, then a refresh every 30 seconds.
  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  // Live updates. Each event means "something changed", so we reload the map.
  useEffect(() => {
    const socket = io(API);
    // After a reconnect the server has forgotten the room, so join on every connect.
    socket.on('connect', () => socket.emit('join-screening', { screeningId }));
    socket.on('seat-held', load);
    socket.on('seat-released', load);
    socket.on('seat-booked', load);
    return () => socket.disconnect();
  }, [screeningId, load]);

  // Ticks every second for the countdown.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  // Reloads when my holds run out.
  useEffect(() => {
    if (!expiresAt) return undefined;
    const wait = new Date(expiresAt).getTime() - Date.now();
    const timer = setTimeout(load, Math.max(wait, 0) + 500);
    return () => clearTimeout(timer);
  }, [expiresAt, load]);

  // Sends one request, then reloads the map whatever the result.
  async function send(path, body, method = 'POST') {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(`${API}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ screeningId, ...body }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      return data;
    } catch (err) {
      setMessage(err.message || 'Could not reach the server');
      return null;
    } finally {
      setBusy(false);
      load();
    }
  }

  function toggle(seat) {
    if (seat.state === 'free') send('/api/holds', { seats: [seat.seat] });
    else if (seat.state === 'mine') send('/api/holds/release', { seats: [seat.seat] });
  }

  async function confirm() {
    const mine = seatMap.seats.filter((s) => s.state === 'mine').map((s) => s.seat);
    if (mine.length === 0 || !accepted) return;
    const data = await send('/api/bookings', { seats: mine, termsAccepted: accepted });
    if (data) setResult(data);
  }

  if (result) {
    return (
      <section className="card">
        <h2>Booking confirmed</h2>
        <p>
          Reference <strong>{result.reference}</strong>
        </p>
        <p>
          {title}: seats {result.seats.join(', ')}
        </p>
        <p>Total: {result.total}</p>
        <p className="muted">This booking cannot be changed, cancelled or refunded.</p>
        <button type="button" className="btn" onClick={onClose}>
          Back to films
        </button>
      </section>
    );
  }

  const mine = seatMap ? seatMap.seats.filter((s) => s.state === 'mine') : [];
  const secondsLeft = expiresAt
    ? Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000))
    : null;
  const rows = seatMap ? groupByRow(seatMap.seats) : [];

  return (
    <section className="card wide">
      <div className="panel-head">
        <h2>{title}</h2>
        <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
          Back
        </button>
      </div>
      <p className="muted">
        {new Date(screening.startsAt).toLocaleString()} · {screening.price} per seat
      </p>

      {message && <div className="alert">{message}</div>}
      {!seatMap && !message && <p className="muted">Loading seats…</p>}

      {seatMap && (
        <>
          <div className="seat-legend">
            <span>
              <i className="swatch free" /> Free
            </span>
            <span>
              <i className="swatch mine" /> Yours to hold
            </span>
            <span>
              <i className="swatch yours" /> Your booking
            </span>
            <span>
              <i className="swatch held" /> Held by someone else
            </span>
            <span>
              <i className="swatch booked" /> Booked
            </span>
          </div>

          <div className="seat-map">
            {rows.map(([row, seats]) => (
              <div className="seat-row" key={row}>
                <span className="row-label">{row}</span>
                {seats.map((s) => (
                  <button
                    key={s.seat}
                    type="button"
                    className={`seat ${s.state}`}
                    title={s.seat}
                    disabled={busy || s.state === 'held' || s.state === 'booked' || s.state === 'yours'}
                    onClick={() => toggle(s)}
                  >
                    {s.seat.slice(row.length)}
                  </button>
                ))}
              </div>
            ))}
          </div>

          <Terms />
          <label className="terms-accept">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
            />{' '}
            I have read and accept these terms
          </label>

          <div className="seat-actions">
            {secondsLeft !== null && (
              <span className="muted-inline">
                Held for {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
              </span>
            )}
            <button
              type="button"
              className="btn"
              disabled={busy || mine.length === 0 || !accepted}
              onClick={confirm}
            >
              Confirm {mine.length} seat{mine.length === 1 ? '' : 's'} ·{' '}
              {(mine.length * screening.price).toFixed(2)}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
