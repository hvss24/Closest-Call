import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createRoomStore } from './rooms.js';
import { submitGuess, submitBet, advance, everyoneIn } from './game.js';
import { startMatch, nextStage, stageDone, tableOf } from './match.js';
import { connectDb, getQuestions, saveResult } from './db.js';

try {
  process.loadEnvFile(); // reads .env on your laptop; Render sets variables itself
} catch {}

const app = express();
const http = createServer(app);
const io = new Server(http);
const store = createRoomStore();
const expiry = new Map(); // room code -> timer for deleting empty rooms
const EMPTY_ROOM_MS = 10 * 60 * 1000;
const DURATION = { guess: 30_000, bet: 20_000, reveal: 8_000 };
const BREAK_MS = 10_000;
const TIME_SCALE = Number(process.env.TIME_SCALE) || 1; // below 1 speeds up testing

app.use(express.static(fileURLToPath(new URL('../client/dist', import.meta.url))));

// Each player gets their own view, sent to a private channel named after their id
function broadcast(room, players = room.players) {
  for (const { id } of players) io.to(id).emit('room', store.publicState(room, id));
}

// Start the clock for a table's current phase
function runPhase(room, table) {
  clearTimeout(table.timer);
  if (table.phase !== 'playing') return;
  const ms = DURATION[table.game.phase] * TIME_SCALE;
  table.game.deadline = Date.now() + ms;
  table.timer = setTimeout(() => nextPhase(room, table), ms);
}

function nextPhase(room, table) {
  advance(table);
  runPhase(room, table);
  if (table.phase !== 'done') return broadcast(room, table.players);
  if (stageDone(room)) endStage(room);
  broadcast(room); // standings changed for everyone
}

// The final ends the match at once; otherwise pause so people can see who is through
function endStage(room) {
  if (room.match.tables.length === 1) {
    nextStage(room, getQuestions());
    return saveResult(room);
  }
  room.breakTimer = setTimeout(() => {
    nextStage(room, getQuestions());
    startClocks(room);
  }, BREAK_MS * TIME_SCALE);
}

function startClocks(room) {
  room.match.tables.forEach((table) => runPhase(room, table));
  broadcast(room);
}

// Move on early once every connected player at the table has answered
function progress(room, table) {
  if (table && everyoneIn(table)) nextPhase(room, table);
  else broadcast(room, table?.players);
}

function stopClocks(room) {
  clearTimeout(room.breakTimer);
  room.match?.tables.forEach((table) => clearTimeout(table.timer));
}

io.on('connection', (socket) => {
  // Each event replies through an "ack" callback: { ok, ... } or { ok: false, error }
  function enter(event, action) {
    socket.on(event, (data, ack) => {
      if (typeof ack !== 'function') return;
      try {
        if (socket.data.code) throw new Error('Already in a room');
        const { room, player } = action(data ?? {});
        socket.data = { code: room.code, playerId: player.id };
        socket.join([room.code, player.id]);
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

  // Actions by a player who is already in a room
  function act(event, action) {
    socket.on(event, (data, ack) => {
      if (typeof ack !== 'function') return;
      try {
        if (!socket.data.code) throw new Error('Join a room first');
        const room = store.get(socket.data.code);
        action(room, socket.data.playerId, data ?? {});
        ack({ ok: true });
      } catch (err) {
        ack({ ok: false, error: err.message });
      }
    });
  }

  act('start', (room, playerId, { tournament }) => {
    startMatch(room, playerId, getQuestions(), tournament === true);
    startClocks(room);
  });

  // A guess or bet goes to the player's own table
  function play(event, submit) {
    act(event, (room, playerId, data) => {
      const table = tableOf(room, playerId);
      if (!table) throw new Error('You are not playing this round');
      submit(table, playerId, data);
      progress(room, table);
    });
  }
  play('guess', (table, id, { value }) => submitGuess(table, id, value));
  play('bet', (table, id, { targetId }) => submitBet(table, id, targetId));

  socket.on('disconnect', async () => {
    const { code, playerId } = socket.data;
    if (!code) return;
    const room = store.get(code);
    const sockets = await io.in(code).fetchSockets();
    // The same player may already be back on a newer socket
    if (!sockets.some((s) => s.data.playerId === playerId)) {
      room.players.find((p) => p.id === playerId).connected = false;
      const table = tableOf(room, playerId);
      if (room.phase === 'playing' && table && everyoneIn(table)) nextPhase(room, table);
      broadcast(room);
    }
    if (sockets.length === 0) {
      clearTimeout(expiry.get(code));
      expiry.set(code, setTimeout(() => {
        stopClocks(room);
        store.remove(code);
      }, EMPTY_ROOM_MS));
    }
  });
});

const PORT = process.env.PORT || 3000;
connectDb(process.env.MONGODB_URI);
http.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
