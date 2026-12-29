import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import QRCode from 'qrcode';
import Game from './Game.jsx';
import Standings from './Standings.jsx';

const socket = io();
const KEY = 'closest-call-session';
// sessionStorage survives a refresh and is separate per tab (handy for testing)
const load = () => JSON.parse(sessionStorage.getItem(KEY) || 'null');

function JoinQR({ link }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(link, { width: 220, margin: 2 }).then(setSrc);
  }, [link]);
  return src && <img className="qr" src={src} alt="QR code to join this room" />;
}

function CopyButton({ link }) {
  const [label, setLabel] = useState('Copy invite link');
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setLabel('✓ Link copied');
    } catch {
      setLabel('Could not copy. Share the code or QR');
    }
    setTimeout(() => setLabel('Copy invite link'), 2000);
  }
  return <button onClick={copy}>{label}</button>;
}

function Rules() {
  return (
    <section className="rules">
      <h3>How to play</h3>
      <p>Guess the number, then bet on whose guess is closest.</p>
      <ul>
        <li><span>Your guess is closest</span><b>+3</b></li>
        <li><span>Your guess is exact</span><b>+5</b></li>
        <li><span>You bet on the closest</span><b>+2</b></li>
      </ul>
      <p className="label">30s to guess, 20s to bet. Ties all score. You can't bet on yourself.</p>
      <p className="label">Tournament: the top 2 of each table go through.</p>
    </section>
  );
}

export default function App() {
  const [room, setRoom] = useState(null);
  const [me, setMe] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState(new URLSearchParams(location.search).get('room') || '');
  const [error, setError] = useState('');
  const [online, setOnline] = useState(socket.connected);
  const [busy, setBusy] = useState(false);

  function send(event, data) {
    setError('');
    setBusy(true);
    socket.emit(event, data, (res) => {
      setBusy(false);
      if (!res.ok) {
        if (event === 'rejoin') {
          sessionStorage.removeItem(KEY);
          setRoom(null);
        }
        return setError(res.error);
      }
      if (!res.token) return; // game actions only need "ok"
      sessionStorage.setItem(KEY, JSON.stringify({ code: res.code, token: res.token }));
      setMe(res.playerId);
    });
  }

  useEffect(() => {
    // Runs on first load and after every dropped connection
    const onConnect = () => {
      setOnline(true);
      const session = load();
      if (session) send('rejoin', session);
    };
    const onDisconnect = () => {
      setOnline(false);
      setBusy(false);
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room', setRoom);
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room', setRoom);
    };
  }, []);

  if (room?.match) {
    const playing = room.phase === 'playing' && room.game && room.game.phase !== 'done';
    return (
      <main>
        {!online && <p className="error">Reconnecting…</p>}
        {playing ? (
          <Game room={room} me={me} send={send} busy={busy || !online} />
        ) : (
          <Standings room={room} me={me} send={send} busy={busy || !online} />
        )}
        {error && <p className="error">{error}</p>}
      </main>
    );
  }

  if (room) {
    return (
      <main>
        {!online && <p className="error">Reconnecting…</p>}
        <p className="label">Room code</p>
        <h1 className="code">{room.code}</h1>
        <JoinQR link={`${location.origin}?room=${room.code}`} />
        <CopyButton link={`${location.origin}?room=${room.code}`} />
        <Rules />
        <h2>Players ({room.players.length})</h2>
        <ul>
          {room.players.map((p) => (
            <li key={p.id} className={p.connected ? '' : 'away'}>
              {p.name}
              {p.id === me && ' (you)'}
              {p.id === room.hostId && ' 👑'}
              {!p.connected && ' · away'}
            </li>
          ))}
        </ul>
        {me === room.hostId ? (
          <>
            <button disabled={busy || !online || room.players.length < 3} onClick={() => send('start')}>
              {room.players.length < 3 ? 'Need at least 3 players' : 'Start single game'}
            </button>
            <button className="secondary" disabled={busy || !online || room.players.length < 7} onClick={() => send('start', { tournament: true })}>
              {room.players.length < 7 ? 'Tournament needs 7 players' : 'Start tournament'}
            </button>
          </>
        ) : (
          <p className="label">Waiting for the host to start…</p>
        )}
        {error && <p className="error">{error}</p>}
      </main>
    );
  }

  return (
    <main>
      <h1>Closest Call</h1>
      <input placeholder="Your name" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
      <input
        placeholder="Room code (to join)"
        maxLength={4}
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
      />
      <button disabled={busy || !online || !code} onClick={() => send('join', { code, name })}>
        Join room
      </button>
      <button disabled={busy || !online} className="secondary" onClick={() => send('create', { name })}>
        Create a new room
      </button>
      {error && <p className="error">{error}</p>}
    </main>
  );
}
