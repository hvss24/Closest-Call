import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from './rooms.js';

test('create and join a room', () => {
  const store = createRoomStore();
  const { room } = store.create('Asha');
  store.join(room.code.toLowerCase(), 'Ravi');
  assert.equal(room.players.length, 2);
});

test('rejects blank, duplicate and unknown', () => {
  const store = createRoomStore();
  const { room } = store.create('Asha');
  assert.throws(() => store.join(room.code, '  '), /name/);
  assert.throws(() => store.join(room.code, 'asha'), /taken/);
  assert.throws(() => store.join('ZZZZZ', 'Ravi'), /not found/);
});

test('rejoin restores the same player and tokens stay private', () => {
  const store = createRoomStore();
  const { room, player } = store.create('Asha');
  player.connected = false;
  assert.equal(store.rejoin(room.code, player.token).player.id, player.id);
  assert.equal(player.connected, true);
  assert.throws(() => store.rejoin(room.code, 'wrong'), /expired/);
  assert.ok(!JSON.stringify(store.publicState(room)).includes(player.token));
});
