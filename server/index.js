import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createRoomStore } from './rooms.js';

const app = express();
const http = createServer(app);
const io = new Server(http);
const store = createRoomStore();
const expiry = new Map(); // room code -> timer for deleting empty rooms
const EMPTY_ROOM_MS = 10 * 60 * 1000;

app.use(express.static(fileURLToPath(new URL('../client/dist', import.meta.url))));

const broadcast = (room) => io.to(room.code).emit('room', store.publicState(room));

io.on('connection', (socket) => {
  // Each event replies through an "ack" callback: { ok, ... } or { ok: false, error }
  function enter(event, action) {
    socket.on(event, (data, ack) => {
      if (typeof ack !== 'function') return;
      try {
        if (socket.data.code) throw new Error('Already in a room');
        const { room, player } = action(data ?? {});
        socket.data = { code: room.code, playerId: player.id };
        socket.join(room.code);
        clearTimeout(expiry.get(room.code));
        ack({ ok: true, code: room.code, playerId: player.id, token: player.token });
        broadcast(room);
      } catch (err) {
        ack({ ok: false, error: err.message });
      }
    });
  }

  enter('create', ({ name }) => store.create(name));
  enter('join', ({ code, name }) => store.join(code, name));
  enter('rejoin', ({ code, token }) => store.rejoin(code, token));

  socket.on('disconnect', async () => {
    const { code, playerId } = socket.data;
    if (!code) return;
    const room = store.get(code);
    const sockets = await io.in(code).fetchSockets();
    // The same player may already be back on a newer socket
    if (!sockets.some((s) => s.data.playerId === playerId)) {
      room.players.find((p) => p.id === playerId).connected = false;
      broadcast(room);
    }
    if (sockets.length === 0) {
      clearTimeout(expiry.get(code));
      expiry.set(code, setTimeout(() => store.remove(code), EMPTY_ROOM_MS));
    }
  });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
