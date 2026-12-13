import { useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_URL;

// One labelled input. An optional button can be placed inside it (used for Show/Hide).
function Field({ id, label, children, ...inputProps }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input id={id} className={children ? 'with-toggle' : undefined} {...inputProps} />
        {children}
      </div>
    </div>
  );
}

export default function App() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // If a token is saved in the browser, ask the server who it belongs to.
  useEffect(() => {
    if (!token || user) return;
    fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => {
        if (!r.ok) throw new Error('expired');
        return r.json();
      })
      .then((data) => setUser(data.user))
      .catch(() => logout());
  }, [token, user]);

  function logout() {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
  }

  function setField(name) {
    return (e) => setForm({ ...form, [name]: e.target.value });
  }

  function switchTo(next) {
    setMode(next);
    setError('');
  }

  // Checks the form in the browser first, so people get a clear message.
  function validate() {
    if (mode === 'register' && form.name.trim() === '') return 'Please enter your name.';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return 'Please enter a valid email address.';
    if (!form.password) return 'Please enter your password.';
    if (mode === 'register' && form.password.length < 8) return 'Password must be at least 8 characters.';
    return '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setBusy(true);
    const path = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
    try {
      const res = await fetch(`${API}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error);
        return;
      }
      localStorage.setItem('token', data.token);
      setToken(data.token);
      setUser(data.user);
    } catch {
      setError('Could not reach the server. Is docker compose running?');
    } finally {
      setBusy(false);
    }
  }

  // Logged-in view
  if (user) {
    const initials = user.name
      .split(' ')
      .filter(Boolean)
      .map((word) => word[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

    return (
      <div className="page">
        <div className="card welcome">
          <div className="avatar">{initials}</div>
          <h1>Welcome, {user.name}</h1>
          <p className="muted">{user.email}</p>
          <div className="badge">{user.role}</div>
          <div>
            <button className="btn btn-ghost" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Login and register view
  const isLogin = mode === 'login';

  return (
    <div className="page">
      <div className="brand">🎬 Cinema Booking</div>

      <div className="card">
        <div className="tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={isLogin}
            className={`tab ${isLogin ? 'active' : ''}`}
            onClick={() => switchTo('login')}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isLogin}
            className={`tab ${!isLogin ? 'active' : ''}`}
            onClick={() => switchTo('register')}
          >
            Register
          </button>
        </div>

        <h1>{isLogin ? 'Welcome back' : 'Create your account'}</h1>
        <p className="muted">
          {isLogin ? 'Log in to book your seats.' : 'Join to book seats and snacks.'}
        </p>

        <form onSubmit={handleSubmit} noValidate>
          {!isLogin && (
            <Field
              id="name"
              label="Full name"
              placeholder="Jane Perera"
              autoComplete="name"
              value={form.name}
              onChange={setField('name')}
            />
          )}

          <Field
            id="email"
            label="Email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            value={form.email}
            onChange={setField('email')}
          />

          <Field
            id="password"
            label="Password"
            type={showPassword ? 'text' : 'password'}
            placeholder={isLogin ? 'Your password' : 'At least 8 characters'}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            value={form.password}
            onChange={setField('password')}
          >
            <button
              type="button"
              className="toggle"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </Field>

          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy && <span className="spinner" />}
            {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
          </button>
        </form>

        <p className="switch">
          {isLogin ? "Don't have an account? " : 'Already registered? '}
          <button
            type="button"
            className="link"
            onClick={() => switchTo(isLogin ? 'register' : 'login')}
          >
            {isLogin ? 'Register' : 'Log in'}
          </button>
        </p>
      </div>
    </div>
  );
}