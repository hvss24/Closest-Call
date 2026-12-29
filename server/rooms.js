// Pure room logic: no sockets here, so it is easy to test and explain.
import { randomUUID, randomInt } from 'node:crypto';
import { matchView } from './match.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: easy to misread
export const MAX_PLAYERS = 100;

export function createRoomStore() {
  const rooms = new Map(); // code -> room

  function newCode() {
    let code;
    do {
      code = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    } while (rooms.has(code));
    return code;
  }

  function cleanName(name) {
    const clean = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!clean) throw new Error('Enter your name');
    return clean;
  }

  // token is private (used to rejoin); id is public (shown to others)
  const newPlayer = (name) => ({ id: randomUUID(), token: randomUUID(), name, connected: true });

  function create(hostName) {
    const host = newPlayer(cleanName(hostName));
    const room = { code: newCode(), hostId: host.id, players: [host], phase: 'lobby' };
    rooms.set(room.code, room);
    return { room, player: host };
  }

  function get(code) {
    const room = rooms.get(String(code ?? '').toUpperCase());
    if (!room) throw new Error('Room not found');
    return room;
  }

  function join(code, name) {
    const room = get(code);
    const clean = cleanName(name);
    if (room.phase === 'playing') throw new Error('Game already started');
    if (room.players.length >= MAX_PLAYERS) throw new Error('Room is full');
    if (room.players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error('That name is taken');
    }
    const player = newPlayer(clean);
    room.players.push(player);
    return { room, player };
  }

  function rejoin(code, token) {
    const room = get(code);
    const player = room.players.find((p) => p.token === token);
    if (!player) throw new Error('Session expired');
    player.connected = true;
    return { room, player };
  }

  // What every phone is allowed to see (never the tokens)
  const publicState = (room, playerId) => ({
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    players: room.players.map(({ id, name, connected }) => ({ id, name, connected })),
    ...matchView(room, playerId),
  });

  const remove = (code) => rooms.delete(code);

  return { create, join, rejoin, get, remove, publicState };
}
