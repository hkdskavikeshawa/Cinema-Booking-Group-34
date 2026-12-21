
import { useEffect, useState } from 'react';
import Terms from './Terms.jsx';

const API = import.meta.env.VITE_API_URL;

// Display the customer's own booking history.
export default function MyBookings({ token }) {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Load the customer's bookings from the backend.
  useEffect(() => {
    setLoading(true);
    setError('');

    fetch(`${API}/api/bookings/mine`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then(async (res) => {
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error);
        }

        setBookings(data);
      })
      .catch((err) => {
        setError(
          err.message || 'Could not load bookings'
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, [token]);

  return (
    <div>
      <h2>My bookings</h2>

      <p className="muted">
        Bookings cannot be changed, cancelled or
        refunded once made.
      </p>

      {/* Display errors */}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {/* Loading message */}
      {loading && (
        <p className="muted">
          Loading your bookings...
        </p>
      )}

      {/* Empty booking history */}
      {!loading &&
        bookings.length === 0 &&
        !error && (
          <p className="muted">
            You have no bookings yet.
          </p>
        )}

      {/* Booking history table */}
      {bookings.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Film</th>
              <th>Starts</th>
              <th>Seats</th>
              <th>Snacks</th>
              <th>Total</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            {bookings.map((b) => (
              <tr key={b._id}>

                {/* Booking reference */}
                <td>{b.reference}</td>

                {/* Film title */}
                <td>
                  {b.screening?.film?.title || '—'}
                </td>

                {/* Screening date and time */}
                <td>
                  {b.screening?.startsAt
                    ? new Date(
                        b.screening.startsAt
                      ).toLocaleString()
                    : '—'}
                </td>

                {/* Selected seats */}
                <td>
                  {b.seats?.join(', ') || '—'}
                </td>

                {/* STAGE 6: Purchased snacks */}
                <td>
                  {b.snacks?.length
                    ? b.snacks
                        .map(
                          (s) =>
                            `${s.quantity} × ${s.name}`
                        )
                        .join(', ')
                    : '—'}
                </td>

                {/* STAGE 6: Total and promotion */}
                <td>
                  {Number(b.total ?? 0).toFixed(2)}

                  {b.promoCode && (
                    <div className="muted-inline">
                      Promo {b.promoCode}: −
                      {Number(
                        b.discount ?? 0
                      ).toFixed(2)}
                    </div>
                  )}
                </td>

                {/* Booking status */}
                <td>{b.status}</td>

              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Booking terms and conditions */}
      <Terms />
    </div>
  );
}
