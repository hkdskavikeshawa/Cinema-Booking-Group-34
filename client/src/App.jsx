import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

const API = import.meta.env.VITE_API_URL;

export default function App() {
  const [health, setHealth] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    fetch(`${API}/api/health`)
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ error: true }));

    const socket = io(API);
    socket.on('hello', (d) => setMsg(d.message));
    return () => socket.disconnect();
  }, []);

  return (
    <main>
      <h1>Cinema Booking</h1>
      <p>API: {JSON.stringify(health)}</p>
      <p>Socket: {msg || 'waiting...'}</p>
    </main>
  );
}