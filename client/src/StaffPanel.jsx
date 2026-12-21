import { useEffect, useState } from 'react';
import StaffBookings from './StaffBookings.jsx';

const API = import.meta.env.VITE_API_URL;

// Each section describes one collection. The panel below draws every section from this list.
const SECTIONS = {
  films: {
    label: 'Films',
    endpoint: '/api/films',
    fields: [
      { name: 'title', label: 'Title' },
      { name: 'genre', label: 'Genre' },
      { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number' },
      { name: 'description', label: 'Description' },
    ],
    columns: [
      { label: 'Title', get: (i) => i.title },
      { label: 'Genre', get: (i) => i.genre },
      { label: 'Minutes', get: (i) => i.durationMinutes },
    ],
  },
  screens: {
    label: 'Screens',
    endpoint: '/api/screens',
    fields: [
      { name: 'name', label: 'Screen name' },
      { name: 'rowCount', label: 'Rows (1 to 26)', type: 'number', createOnly: true },
      { name: 'seatsPerRow', label: 'Seats per row (1 to 50)', type: 'number', createOnly: true },
    ],
    columns: [
      { label: 'Name', get: (i) => i.name },
      { label: 'Rows', get: (i) => i.layout?.length },
      { label: 'Seats', get: (i) => i.layout?.reduce((sum, row) => sum + row.seats, 0) },
    ],
  },
  screenings: {
    label: 'Screenings',
    endpoint: '/api/screenings',
    fields: [
      { name: 'film', label: 'Film', type: 'select', optionsFrom: '/api/films', optionLabel: 'title' },
      { name: 'screen', label: 'Screen', type: 'select', optionsFrom: '/api/screens', optionLabel: 'name' },
      { name: 'startsAt', label: 'Starts at', type: 'datetime-local' },
      { name: 'price', label: 'Price', type: 'number' },
    ],
    columns: [
      { label: 'Film', get: (i) => i.film?.title },
      { label: 'Screen', get: (i) => i.screen?.name },
      { label: 'Starts', get: (i) => new Date(i.startsAt).toLocaleString() },
      { label: 'Price', get: (i) => i.price },
    ],
  },
  snacks: {
    label: 'Snacks and stock',
    endpoint: '/api/snacks',
    fields: [
      { name: 'name', label: 'Name' },
      { name: 'price', label: 'Price', type: 'number' },
      { name: 'stock', label: 'Stock', type: 'number' },
    ],
    columns: [
      { label: 'Name', get: (i) => i.name },
      { label: 'Price', get: (i) => i.price },
      { label: 'Stock', get: (i) => i.stock },
    ],
  },
  promotions: {
    label: 'Promotions',
    endpoint: '/api/promotions',
    fields: [
      { name: 'code', label: 'Code' },
      { name: 'percentOff', label: 'Percent off', type: 'number' },
      { name: 'maxUses', label: 'Maximum uses', type: 'number' },
      { name: 'expiresAt', label: 'Expires on', type: 'date' },
    ],
    columns: [
      { label: 'Code', get: (i) => i.code },
      { label: 'Off', get: (i) => `${i.percentOff}%` },
      { label: 'Used', get: (i) => `${i.uses} of ${i.maxUses}` },
    ],
  },
};

// Turns a saved value into the text a form input expects.
function toInputValue(type, raw) {
  if (raw === undefined || raw === null || raw === '') return '';
  if (type === 'datetime-local') {
    const d = new Date(raw);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  if (type === 'date') return String(raw).slice(0, 10);
  return raw;
}

// Sends a request with the login token. Throws with the server's message if it fails.
async function callApi(token, path, requestOptions = {}) {
  const res = await fetch(`${API}${path}`, {
    ...requestOptions,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// Draws one section: its list, and a form to add or edit an item.
// The panel remounts this component when the section changes, so each section starts fresh.
function SectionPanel({ token, sectionKey }) {
  const section = SECTIONS[sectionKey];
  const [items, setItems] = useState([]);
  const [choices, setChoices] = useState({}); // dropdown choices, keyed by the endpoint they come from
  const [editing, setEditing] = useState(null); // null, 'new', or the item being edited
  const [form, setForm] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Loads the list and any dropdown choices this section needs.
  useEffect(() => {
    callApi(token, section.endpoint).then(setItems).catch((e) => setError(e.message));
    section.fields
      .filter((f) => f.optionsFrom)
      .forEach((f) => {
        callApi(token, f.optionsFrom)
          .then((list) => setChoices((c) => ({ ...c, [f.optionsFrom]: list })))
          .catch(() => {});
      });
  }, [section, token]);

  // A new screen needs the row count and seats, but an edit does not show them.
  const shownFields = editing === 'new' ? section.fields : section.fields.filter((f) => !f.createOnly);

  function startNew() {
    setForm({});
    setEditing('new');
    setMessage('');
    setError('');
  }

  function startEdit(item) {
    const values = {};
    for (const f of section.fields) {
      const raw = item[f.name];
      if (f.type === 'select') values[f.name] = raw?._id ?? raw ?? '';
      else values[f.name] = toInputValue(f.type, raw);
    }
    setForm(values);
    setEditing(item);
    setMessage('');
    setError('');
  }

  async function save(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    const body = {};
    for (const f of shownFields) {
      const value = form[f.name];
      if (value === undefined || value === '') continue;
      // The browser's date-time is local. Send it as UTC so the server reads the right time.
      body[f.name] = f.type === 'datetime-local' ? new Date(value).toISOString() : value;
    }
    try {
      if (editing === 'new') {
        await callApi(token, section.endpoint, { method: 'POST', body: JSON.stringify(body) });
        setMessage('Saved.');
      } else {
        await callApi(token, `${section.endpoint}/${editing._id}`, { method: 'PUT', body: JSON.stringify(body) });
        setMessage('Updated.');
      }
      setEditing(null);
      setItems(await callApi(token, section.endpoint));
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove(item) {
    if (!window.confirm('Delete this item? This cannot be undone.')) return;
    setMessage('');
    setError('');
    try {
      await callApi(token, `${section.endpoint}/${item._id}`, { method: 'DELETE' });
      setMessage('Deleted.');
      setItems(await callApi(token, section.endpoint));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="panel-head">
        <h2>{section.label}</h2>
        <button type="button" className="btn btn-primary btn-small" onClick={startNew}>
          + Add new
        </button>
      </div>

      {message && <div className="notice">{message}</div>}
      {error && <div className="alert" role="alert">{error}</div>}

      {editing && (
        <form className="editor" onSubmit={save}>
          <h3>
            {editing === 'new' ? 'New' : 'Edit'} {section.label.toLowerCase()}
          </h3>
          <div className="form-grid">
            {shownFields.map((f) => (
              <div className="field" key={f.name}>
                <label htmlFor={`f-${f.name}`}>{f.label}</label>
                <div className="input-wrap">
                  {f.type === 'select' ? (
                    <select
                      id={`f-${f.name}`}
                      value={form[f.name] ?? ''}
                      onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                    >
                      <option value="">Choose…</option>
                      {(choices[f.optionsFrom] || []).map((o) => (
                        <option key={o._id} value={o._id}>
                          {o[f.optionLabel]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`f-${f.name}`}
                      type={f.type || 'text'}
                      value={form[f.name] ?? ''}
                      onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary btn-small">
              Save
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <table className="table">
        <thead>
          <tr>
            {section.columns.map((c) => (
              <th key={c.label}>{c.label}</th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item._id}>
              {section.columns.map((c) => (
                <td key={c.label}>{c.get(item)}</td>
              ))}
              <td className="row-actions">
                <button type="button" className="btn btn-ghost btn-small" onClick={() => startEdit(item)}>
                  Edit
                </button>
                <button type="button" className="btn btn-ghost btn-small" onClick={() => remove(item)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {items.length === 0 && <p className="muted">Nothing here yet.</p>}
    </div>
  );
}

export default function StaffPanel({ token }) {
  const [key, setKey] = useState('films');

  return (
    <section className="card wide">
      <div className="section-tabs">
        {Object.entries(SECTIONS).map(([k, s]) => (
          <button
            key={k}
            type="button"
            className={`tab ${k === key ? 'active' : ''}`}
            onClick={() => setKey(k)}
          >
            {s.label}
          </button>
        ))}
        <button
          type="button"
          className={`tab ${key === 'bookings' ? 'active' : ''}`}
          onClick={() => setKey('bookings')}
        >
          Bookings
        </button>
      </div>

      {key === 'bookings' ? (
        <StaffBookings token={token} />
      ) : (
        <SectionPanel key={key} token={token} sectionKey={key} />
      )}
    </section>
  );
}
