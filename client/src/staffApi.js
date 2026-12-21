const API = import.meta.env.VITE_API_URL;

// Calls the API with a token. Throws the server's error message when a request fails.
export async function api(path, { method = 'GET', body } = {}, token) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
