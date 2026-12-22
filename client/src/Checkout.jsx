import { useCallback, useEffect, useState } from 'react';
import Terms from './Terms.jsx';

const API = import.meta.env.VITE_API_URL;

// Maximum quantity of each snack per booking.
const MAX_QUANTITY = 10;

export default function Checkout({
  token,
  screening,
  title,
  seats,
  expiresAt,
  onBack,
  onDone,
}) {
  const [snacks, setSnacks] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [promoInput, setPromoInput] = useState('');
  const [quote, setQuote] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Sandbox card details. They are sent to the server to pay, and the server does not store them.
  const [card, setCard] = useState({
    number: '',
    expiry: '',
    cvc: '',
  });

  const screeningId = screening._id;

  // Calculate the remaining seat hold time.
  const secondsLeft = expiresAt
    ? Math.max(
        0,
        Math.round(
          (new Date(expiresAt).getTime() - now) / 1000
        )
      )
    : null;

  const expired = secondsLeft === 0 || !expiresAt;

  // Convert selected snack quantities into order lines.
  function linesFrom(qty) {
    return Object.entries(qty)
      .filter(([, quantity]) => quantity > 0)
      .map(([snackId, quantity]) => ({
        snackId,
        quantity,
      }));
  }

  // Request the actual price from the backend.
  // This does not create a booking or change stock.
  const askForQuote = useCallback(
    async (lines, code) => {
      setBusy(true);
      setMessage('');

      try {
        const res = await fetch(
          `${API}/api/checkout/quote`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              screeningId,
              seats,
              snacks: lines,
              promoCode: code,
            }),
          }
        );

        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error);
        }

        setQuote(data);

        return true;
      } catch (err) {
        setMessage(
          err.message || 'Could not work out the price'
        );

        return false;
      } finally {
        setBusy(false);
      }
    },
    [screeningId, seats, token]
  );

  // Load available snacks and the initial ticket price.
  useEffect(() => {
    fetch(`${API}/api/snacks`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then(async (res) => {
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error);
        }

        setSnacks(data);
      })
      .catch((err) => {
        setMessage(
          err.message || 'Could not load the snacks'
        );
      })
      .finally(() => {
        // Ask for the starting price once the snacks request has finished.
        askForQuote([], '');
      });
  }, [token, askForQuote]);

  // Update the countdown every second.
  useEffect(() => {
    const tick = setInterval(
      () => setNow(Date.now()),
      1000
    );

    return () => clearInterval(tick);
  }, []);

  // Update snack quantity only if the server accepts it.
  async function changeQuantity(snackId, quantity) {
    const next = {
      ...quantities,
      [snackId]: quantity,
    };

    const ok = await askForQuote(
      linesFrom(next),
      quote?.promoCode ?? ''
    );

    if (ok) {
      setQuantities(next);
    }
  }

  // Apply or remove a promotion code.
  async function applyPromo(code) {
    const ok = await askForQuote(
      linesFrom(quantities),
      code
    );

    if (ok) {
      setPromoInput(code);
    }
  }

  // All three card fields must be filled in before paying.
  const cardReady =
    card.number.trim() !== '' &&
    card.expiry.trim() !== '' &&
    card.cvc.trim() !== '';

  // Pay for the booking. The server takes the sandbox payment, then books the seats.
  async function confirm() {
    if (busy || expired || !accepted || !quote || !cardReady) {
      return;
    }

    setBusy(true);
    setMessage('');

    try {
      const res = await fetch(
        `${API}/api/bookings`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            screeningId,
            seats,
            snacks: linesFrom(quantities),
            promoCode: quote?.promoCode ?? '',
            termsAccepted: accepted,
            card: {
              number: card.number,
              expiry: card.expiry,
              cvc: card.cvc,
            },
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error);
      }

      onDone(data);
    } catch (err) {
      setMessage(
        err.message || 'Could not confirm the booking'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card wide checkout">

      {/* Checkout heading */}
      <div className="panel-head">
        <h2>Checkout: {title}</h2>

        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={onBack}
          disabled={busy}
        >
          Back to seats
        </button>
      </div>

      {/* Screening and selected seats */}
      <p className="muted">
        {new Date(
          screening.startsAt
        ).toLocaleString()}
        {' · Seats '}
        {seats.join(', ')}
      </p>

      {/* Seat hold countdown */}
      {expiresAt ? (
        <p
          className={
            expired ? 'alert' : 'muted-inline'
          }
        >
          {expired
            ? 'Your seat hold has run out. Go back and choose your seats again.'
            : `Seats held for ${Math.floor(
                secondsLeft / 60
              )}:${String(
                secondsLeft % 60
              ).padStart(2, '0')}`}
        </p>
      ) : (
        <p className="alert">
          No active seat hold. Go back and choose your seats again.
        </p>
      )}

      {/* Error messages */}
      {message && (
        <div className="alert" role="alert">
          {message}
        </div>
      )}

      {/* Snack selection */}
      <h3>Snacks</h3>

      {snacks.length === 0 ? (
        <p className="muted">
          No snacks are on sale.
        </p>
      ) : (
        <table className="table snack-table">
          <thead>
            <tr>
              <th>Snack</th>
              <th>Price</th>
              <th>Stock</th>
              <th>How many</th>
            </tr>
          </thead>

          <tbody>
            {snacks.map((s) => {
              const max = Math.min(
                MAX_QUANTITY,
                s.stock
              );

              return (
                <tr key={s._id}>
                  <td>{s.name}</td>

                  <td>
                    {Number(s.price).toFixed(2)}
                  </td>

                  <td>
                    {s.stock === 0
                      ? 'Sold out'
                      : s.stock}
                  </td>

                  <td>
                    <select
                      aria-label={`Quantity of ${s.name}`}
                      value={quantities[s._id] ?? 0}
                      disabled={
                        busy ||
                        max === 0 ||
                        expired
                      }
                      onChange={(e) =>
                        changeQuantity(
                          s._id,
                          Number(e.target.value)
                        )
                      }
                    >
                      {Array.from(
                        { length: max + 1 },
                        (_, n) => (
                          <option
                            key={n}
                            value={n}
                          >
                            {n}
                          </option>
                        )
                      )}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Promotion code */}
      <h3>Promo code</h3>

      <div className="promo-row">
        <input
          aria-label="Promotion code"
          value={promoInput}
          onChange={(e) =>
            setPromoInput(e.target.value)
          }
          placeholder="Enter a code"
          disabled={busy || expired}
        />

        <button
          type="button"
          className="btn btn-small"
          disabled={
            busy ||
            expired ||
            promoInput.trim() === ''
          }
          onClick={() =>
            applyPromo(promoInput.trim())
          }
        >
          Apply
        </button>

        {quote?.promoCode && (
          <button
            type="button"
            className="btn btn-ghost btn-small"
            disabled={busy || expired}
            onClick={() => applyPromo('')}
          >
            Remove {quote.promoCode}
          </button>
        )}
      </div>

      {/* Checkout price summary */}
      <div className="checkout-summary">

        <div className="summary-line">
          <span>Seats ({seats.length})</span>

          <span>
            {quote
              ? quote.seatsTotal.toFixed(2)
              : '…'}
          </span>
        </div>

        <div className="summary-line">
          <span>Snacks</span>

          <span>
            {quote
              ? quote.snacksTotal.toFixed(2)
              : '…'}
          </span>
        </div>

        {quote?.discount > 0 && (
          <div className="summary-line">
            <span>
              Promo {quote.promoCode}
              {' '}
              ({quote.percentOff}% off)
            </span>

            <span>
              −{quote.discount.toFixed(2)}
            </span>
          </div>
        )}

        <div className="summary-line summary-total">
          <span>Total</span>

          <span>
            {quote
              ? quote.total.toFixed(2)
              : '…'}
          </span>
        </div>

      </div>

      {/* Terms and conditions */}
      <Terms />

      <label className="terms-accept">
        <input
          type="checkbox"
          checked={accepted}
          disabled={expired || busy}
          onChange={(e) =>
            setAccepted(e.target.checked)
          }
        />

        {' '}
        I have read and accept these terms
      </label>

      {/* Sandbox payment: test cards only. No real money is taken. */}
      <h3>Payment (sandbox)</h3>

      <p className="muted">
        This is a test payment and no real card is charged. Use 4242 4242 4242 4242 with any future
        expiry date and any 3-digit code. The card 4000 0000 0000 0002 is declined.
      </p>

      <div className="card-fields">
        <input
          aria-label="Card number"
          className="card-number"
          inputMode="numeric"
          autoComplete="cc-number"
          placeholder="Card number"
          value={card.number}
          onChange={(e) =>
            setCard({ ...card, number: e.target.value })
          }
          disabled={busy || expired}
        />

        <input
          aria-label="Expiry date"
          autoComplete="cc-exp"
          placeholder="MM/YY"
          value={card.expiry}
          onChange={(e) =>
            setCard({ ...card, expiry: e.target.value })
          }
          disabled={busy || expired}
        />

        <input
          aria-label="Security code"
          inputMode="numeric"
          autoComplete="cc-csc"
          placeholder="CVC"
          value={card.cvc}
          onChange={(e) =>
            setCard({ ...card, cvc: e.target.value })
          }
          disabled={busy || expired}
        />
      </div>

      {/* Checkout actions */}
      <div className="seat-actions">

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onBack}
          disabled={busy}
        >
          Back
        </button>

        <button
          type="button"
          className="btn"
          disabled={
            busy ||
            expired ||
            !accepted ||
            !quote ||
            !cardReady
          }
          onClick={confirm}
        >
          {busy
            ? 'Processing...'
            : `Pay and confirm${
                quote
                  ? ` · ${quote.total.toFixed(2)}`
                  : ''
              }`}
        </button>

      </div>
    </section>
  );
}