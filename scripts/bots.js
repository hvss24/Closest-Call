// Fake players for testing: npm run bots -- <ROOMCODE> [count] [serverUrl]
import { io } from 'socket.io-client';

const [code, count = '10', url = 'http://localhost:3000'] = process.argv.slice(2);
if (!code) {
  console.log('Usage: npm run bots -- <ROOMCODE> [count]');
  process.exit(1);
}

for (let i = 1; i <= Number(count); i++) {
  const socket = io(url, { transports: ['websocket'], forceNew: true });
  const name = `Bot ${i}`;
  let me;
  const later = (fn) => setTimeout(fn, 1000 + Math.random() * 4000);
  const acted = new Set(); // one action per question per phase

  socket.on('connect', () =>
    socket.emit('join', { code, name }, (res) => {
      if (res.ok) me = res.playerId;
      else console.log(`${name}: ${res.error}`);
    }),
  );

  socket.on('room', ({ game, match }) => {
    if (!me || !game || !['guess', 'bet'].includes(game.phase)) return;
    const key = `${match.stage}-${game.round}-${game.phase}-${game.question}`;
    if (acted.has(key) || game.submitted.includes(me)) return;
    acted.add(key);
    if (game.phase === 'guess') {
      later(() => socket.emit('guess', { value: Math.round(Math.random() * 1000) }, () => {}));
    } else {
      const others = Object.keys(game.guesses).filter((id) => id !== me);
      const targetId = others[Math.floor(Math.random() * others.length)];
      later(() => socket.emit('bet', { targetId }, () => {}));
    }
  });
}
console.log(`${count} bots joining ${code}. Press Ctrl+C to stop.`);
