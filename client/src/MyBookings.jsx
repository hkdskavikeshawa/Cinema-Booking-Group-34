import { useEffect, useState } from 'react';
import Terms from './Terms.jsx';

const API = import.meta.env.VITE_API_URL;

// The customer's own bookings. View only, because the terms do not allow changes or cancellations.
export default function MyBookings({ token }) {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${API}/api/bookings/mine`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        setBookings(data);
      })
      .catch((err) => setError(err.message || 'Could not load bookings'));
  }, [token]);

  return (
    <div>
      <h2>My bookings</h2>
      <p className="muted">Bookings cannot be changed, cancelled or refunded once made.</p>
      {error && <div className="alert" role="alert">{error}</div>}
      {bookings.length === 0 && !error && <p className="muted">You have no bookings yet.</p>}

      {bookings.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Film</th>
              <th>Starts</th>
              <th>Seats</th>
              <th>Total</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b._id}>
                <td>{b.reference}</td>
                <td>{b.screening?.film?.title}</td>
                <td>{new Date(b.screening?.startsAt).toLocaleString()}</td>
                <td>{b.seats.join(', ')}</td>
                <td>{b.total}</td>
                <td>{b.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Terms />
    </div>
  );
}
