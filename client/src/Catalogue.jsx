import { useEffect, useState } from 'react';
import SeatPicker from './SeatPicker.jsx';
import MyBookings from './MyBookings.jsx';

const API = import.meta.env.VITE_API_URL;

// A screening holds the film's id, or the film itself if the API populates it.
const filmIdOf = (s) => s.film?._id ?? s.film;

export default function Catalogue({ token }) {
  const [tab, setTab] = useState('films');
  const [films, setFilms] = useState([]);
  const [showtimes, setShowtimes] = useState([]);
  const [picker, setPicker] = useState(null); // the screening being booked
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      fetch(`${API}/api/films`).then((r) => r.json()),
      fetch(`${API}/api/screenings`).then((r) => r.json()),
    ])
      .then(([filmList, screeningList]) => {
        const now = new Date();
        setFilms(filmList);
        // Only showtimes that haven't started can be booked.
        setShowtimes(screeningList.filter((s) => new Date(s.startsAt) > now));
      })
      .catch(() => setError('Could not load films'));
  }, []);

  if (picker) {
    const title = films.find((f) => f._id === filmIdOf(picker))?.title ?? 'Choose seats';
    return (
      <SeatPicker
        token={token}
        screening={picker}
        title={title}
        onClose={() => setPicker(null)}
      />
    );
  }

  return (
    <section className="card wide">
      <div className="section-tabs">
        <button
          type="button"
          className={`tab ${tab === 'films' ? 'active' : ''}`}
          onClick={() => setTab('films')}
        >
          Now showing
        </button>
        <button
          type="button"
          className={`tab ${tab === 'bookings' ? 'active' : ''}`}
          onClick={() => setTab('bookings')}
        >
          My bookings
        </button>
      </div>

      {tab === 'bookings' ? (
        <MyBookings token={token} />
      ) : (
        <>
          <h2>Now showing</h2>
          {error && <div className="alert">{error}</div>}
          {films.length === 0 && !error && <p className="muted">No films yet.</p>}
          <div className="film-grid">
            {films.map((film) => {
              const times = showtimes.filter((s) => filmIdOf(s) === film._id);
              return (
                <article key={film._id} className="film">
                  <h3>{film.title}</h3>
                  <p className="muted">
                    {film.genre || 'Film'} · {film.durationMinutes} min
                  </p>
                  <p>{film.description}</p>
                  {times.length === 0 && <p className="muted">No upcoming showtimes.</p>}
                  <ul className="showtimes">
                    {times.map((s) => (
                      <li key={s._id}>
                        <span>{new Date(s.startsAt).toLocaleString()}</span>
                        <button type="button" className="btn btn-small" onClick={() => setPicker(s)}>
                          Choose seats
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
