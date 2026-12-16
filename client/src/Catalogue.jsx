// client/src/Catalogue.jsx
import { useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_URL;

const label = {
  marginTop: 14,
  fontSize: 13,
  fontWeight: 600,
  color: 'var(--muted)',
};

const showtime = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 8,
  marginTop: 6,
  padding: '8px 10px',
  borderRadius: 10,
  background: 'rgba(255, 255, 255, 0.05)',
  fontSize: 14,
};

// Shows a start time in the viewer's own time zone, for example "Sun, 20 Dec, 11:30 PM".
function formatStart(value) {
  return new Date(value).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function Catalogue({ token }) {
  const [films, setFilms] = useState([]);
  const [screenings, setScreenings] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    // Calls the API and returns the list, or throws the server's message.
    async function load(path) {
      const res = await fetch(`${API}${path}`, { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      return data;
    }

    load('/api/films')
      .then(setFilms)
      .catch((e) => setError(e.message));

    // If the screenings can't be loaded, the films still show, just without times.
    load('/api/screenings')
      .then(setScreenings)
      .catch(() => setScreenings([]));
  }, [token]);

  // Group the screenings by film, earliest first.
  const timesByFilm = {};
  for (const s of screenings) {
    const filmId = s.film?._id;
    if (!filmId) continue;
    if (!timesByFilm[filmId]) timesByFilm[filmId] = [];
    timesByFilm[filmId].push(s);
  }
  for (const list of Object.values(timesByFilm)) {
    list.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
  }

  return (
    <section className="card wide">
      <div className="panel-head">
        <h2>Now showing</h2>
      </div>

      {error && <div className="alert" role="alert">{error}</div>}

      <div className="film-grid">
        {films.map((film) => {
          const times = timesByFilm[film._id] || [];
          return (
            <article className="film" key={film._id}>
              <h3>{film.title}</h3>
              <p className="muted">
                {film.genre} · {film.durationMinutes} min
              </p>
              {film.description && <p>{film.description}</p>}

              <div style={label}>Showtimes</div>
              {times.length === 0 && <p className="muted">No showtimes yet.</p>}
              {times.map((s) => (
                <div key={s._id} style={showtime}>
                  <span>{formatStart(s.startsAt)}</span>
                  <span className="muted">{s.screen?.name}</span>
                </div>
              ))}
            </article>
          );
        })}
      </div>

      {!error && films.length === 0 && <p className="muted">No films yet.</p>}
    </section>
  );
}