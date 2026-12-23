// Shared helpers for the browser journeys. The API address is the server on port 4000.
export const API = process.env.E2E_API_URL ?? 'http://localhost:4000';

// The staff account made by scripts/make-staff.js. Change these with the E2E_STAFF_* variables.
export const STAFF = {
  email: process.env.E2E_STAFF_EMAIL ?? 'staff@example.test',
  password: process.env.E2E_STAFF_PASSWORD ?? 'StaffPass123',
};

// A short id that is different for every test, so repeated runs never clash.
export function newRunId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(`${method} ${path} failed with ${res.status}: ${data?.error ?? 'no message'}`);
  }
  return data;
}

export async function staffToken() {
  const data = await api('POST', '/api/auth/login', { body: STAFF });
  return data.token;
}

// Makes a film and a screen with 3 rows of 4 seats (A1 to C4).
export async function makeFilmAndScreen(token, runId) {
  const film = await api('POST', '/api/films', {
    token,
    body: {
      title: `E2E Film ${runId}`,
      genre: 'Drama',
      durationMinutes: 100,
      description: 'Made by an end-to-end test',
    },
  });
  const screen = await api('POST', '/api/screens', {
    token,
    body: { name: `E2E Screen ${runId}`, rowCount: 3, seatsPerRow: 4 },
  });
  return { film, screen };
}
