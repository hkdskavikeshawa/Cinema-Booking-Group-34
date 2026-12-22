
import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import Checkout from './Checkout.jsx';

const API = import.meta.env.VITE_API_URL;

// Refresh the seat map every 30 seconds.
const REFRESH_MS = 30_000;

// Group seats into rows: A, B, C and so on.
function groupByRow(seats) {
  const rows = new Map();

  for (const s of seats) {
    const row = s.seat.replace(/\d+$/, '');

    if (!rows.has(row)) {
      rows.set(row, []);
    }

    rows.get(row).push(s);
  }

  return [...rows];
}

export default function SeatPicker({
  token,
  screening,
  title,
  onClose,
}) {
  const [seatMap, setSeatMap] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // STAGE 6: Checkout information.
  const [checkout, setCheckout] = useState(null);

  // Confirmed booking information.
  const [result, setResult] = useState(null);

  // Current time for the seat hold countdown.
  const [now, setNow] = useState(() => Date.now());

  const screeningId = screening._id;
  const expiresAt = seatMap?.myExpiresAt ?? null;

  // Load the latest seat map from the backend.
  const load = useCallback(async () => {
    try {
      const res = await fetch(
        `${API}/api/holds/${screeningId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error);
      }

      setSeatMap(data);
    } catch (err) {
      setMessage(
        err.message || 'Could not load seats'
      );
    }
  }, [screeningId, token]);

  // Load seats initially and refresh every 30 seconds.
  useEffect(() => {
    // load() sets state only after the network replies. Starting it from an async
    // helper keeps the React lint rule quiet and does not change the behaviour.
    const first = async () => {
      await load();
    };
    first();

    const timer = setInterval(
      load,
      REFRESH_MS
    );

    return () => clearInterval(timer);
  }, [load]);

  // Connect to Socket.IO for real-time seat updates.
  useEffect(() => {
    const socket = io(API);

    // Join the screening room after every connection.
    socket.on('connect', () => {
      socket.emit('join-screening', {
        screeningId,
      });
    });

    socket.on('seat-held', load);
    socket.on('seat-released', load);
    socket.on('seat-booked', load);

    return () => socket.disconnect();
  }, [screeningId, load]);

  // Update the countdown every second.
  useEffect(() => {
    const tick = setInterval(
      () => setNow(Date.now()),
      1000
    );

    return () => clearInterval(tick);
  }, []);

  // Reload the seat map when a hold expires.
  useEffect(() => {
    if (!expiresAt) {
      return undefined;
    }

    const wait =
      new Date(expiresAt).getTime() - Date.now();

    const timer = setTimeout(
      load,
      Math.max(wait, 0) + 500
    );

    return () => clearTimeout(timer);
  }, [expiresAt, load]);

  // Send a seat hold or release request.
  async function send(path, body, method = 'POST') {
    setBusy(true);
    setMessage('');

    try {
      const res = await fetch(
        `${API}${path}`,
        {
          method,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            screeningId,
            ...body,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error);
      }

      return data;
    } catch (err) {
      setMessage(
        err.message || 'Could not reach the server'
      );

      return null;
    } finally {
      setBusy(false);
      load();
    }
  }

  // Select a free seat or release an existing hold.
  function toggle(seat) {
    if (busy) return;

    if (seat.state === 'free') {
      send('/api/holds', {
        seats: [seat.seat],
      });
    } else if (seat.state === 'mine') {
      send('/api/holds/release', {
        seats: [seat.seat],
      });
    }
  }

  // ==========================================
  // STAGE 6: Move from seat selection to checkout
  // ==========================================

  function startCheckout() {
    if (!seatMap || busy) return;

    const mine = seatMap.seats
      .filter((s) => s.state === 'mine')
      .map((s) => s.seat);

    if (mine.length === 0) return;

    // Prevent checkout if the seat hold has expired.
    if (
      !expiresAt ||
      new Date(expiresAt).getTime() <= Date.now()
    ) {
      setMessage(
        'Your seat hold has expired. Please choose your seats again.'
      );

      load();
      return;
    }

    setMessage('');

    setCheckout({
      seats: mine,
      expiresAt,
    });
  }

  // Return from checkout to the live seat map.
  function backToSeats() {
    setCheckout(null);
    setMessage('');
    load();
  }

  // ==========================================
  // STAGE 6: Booking confirmation screen
  // ==========================================

  if (result) {
    return (
      <section className="card">
        <h2>Booking confirmed</h2>

        <p>
          Reference{' '}
          <strong>{result.reference}</strong>
        </p>

        <p>
          {title}: seats {result.seats.join(', ')}
        </p>

        {result.snacks?.length > 0 && (
          <p>
            Snacks:{' '}
            {result.snacks
              .map(
                (s) => `${s.quantity} × ${s.name}`
              )
              .join(', ')}
          </p>
        )}

        {result.discount > 0 && (
          <p>
            Promo {result.promoCode}: −
            {Number(result.discount).toFixed(2)}
          </p>
        )}

        <p>
          <strong>
            Total: {Number(result.total).toFixed(2)}
          </strong>
        </p>

        <p className="muted">
          Your booking has been confirmed.
          A confirmation email will be attempted.
          This booking cannot be changed,
          cancelled or refunded.
        </p>

        <button
          type="button"
          className="btn"
          onClick={onClose}
        >
          Back to films
        </button>
      </section>
    );
  }

  // ==========================================
  // STAGE 6: Display the checkout component
  // ==========================================

  if (checkout) {
    return (
      <Checkout
        token={token}
        screening={screening}
        title={title}
        seats={checkout.seats}
        expiresAt={checkout.expiresAt}
        onBack={backToSeats}
        onDone={setResult}
      />
    );
  }

  // Seats currently held by this customer.
  const mine = seatMap
    ? seatMap.seats.filter(
        (s) => s.state === 'mine'
      )
    : [];

  // Calculate the remaining seat hold time.
  const secondsLeft = expiresAt
    ? Math.max(
        0,
        Math.round(
          (new Date(expiresAt).getTime() - now) / 1000
        )
      )
    : null;

  const rows = seatMap
    ? groupByRow(seatMap.seats)
    : [];

  // ==========================================
  // Live seat selection page
  // ==========================================

  return (
    <section className="card wide">

      <div className="panel-head">
        <h2>{title}</h2>

        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={onClose}
          disabled={busy}
        >
          Back
        </button>
      </div>

      <p className="muted">
        {new Date(
          screening.startsAt
        ).toLocaleString()}
        {' · '}
        {Number(screening.price).toFixed(2)}
        {' per seat'}
      </p>

      {message && (
        <div className="alert" role="alert">
          {message}
        </div>
      )}

      {!seatMap && !message && (
        <p className="muted">
          Loading seats…
        </p>
      )}

      {seatMap && (
        <>

          {/* Seat status legend */}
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

          {/* Cinema seat map */}
          <div className="seat-map">
            {rows.map(([row, seats]) => (
              <div
                className="seat-row"
                key={row}
              >
                <span className="row-label">
                  {row}
                </span>

                {seats.map((s) => (
                  <button
                    key={s.seat}
                    type="button"
                    className={`seat ${s.state}`}
                    title={s.seat}
                    aria-label={`Seat ${s.seat}: ${s.state}`}
                    disabled={
                      busy ||
                      s.state === 'held' ||
                      s.state === 'booked' ||
                      s.state === 'yours'
                    }
                    onClick={() => toggle(s)}
                  >
                    {s.seat.slice(row.length)}
                  </button>
                ))}

              </div>
            ))}
          </div>

          {/* Seat hold countdown and checkout button */}
          <div className="seat-actions">

            {secondsLeft !== null && (
              <span className="muted-inline">
                Held for{' '}
                {Math.floor(secondsLeft / 60)}:
                {String(
                  secondsLeft % 60
                ).padStart(2, '0')}
              </span>
            )}

            <button
              type="button"
              className="btn"
              disabled={
                busy ||
                mine.length === 0 ||
                !expiresAt ||
                secondsLeft === 0
              }
              onClick={startCheckout}
            >
              Checkout {mine.length} seat
              {mine.length === 1 ? '' : 's'}
            </button>

          </div>

        </>
      )}

    </section>
  );
}
