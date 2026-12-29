import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from './rooms.js';
import { startMatch, splitTables, nextStage, stageDone, tableOf } from './match.js';

const questions = Array.from({ length: 10 }, (_, i) => ({ text: `Q${i}`, answer: 100 }));

function roomOf(n) {
  const store = createRoomStore();
  const { room } = store.create('P1');
  for (let i = 2; i <= n; i++) store.join(room.code, `P${i}`);
  return { store, room };
}

test('tables are balanced, with 3 to 6 players', () => {
  for (let n = 7; n <= 100; n++) {
    const sizes = splitTables(Array(n).fill(0)).map((t) => t.length);
    assert.ok(Math.min(...sizes) >= 3 && Math.max(...sizes) <= 6, `n=${n}: ${sizes}`);
  }
});

test('100 players narrow down to one final', () => {
  const { room } = roomOf(100);
  startMatch(room, room.hostId, questions, true);
  const sizes = [];
  while (room.phase === 'playing') {
    sizes.push(room.match.tables.reduce((n, t) => n + t.players.length, 0));
    room.match.tables.forEach((t) => (t.phase = 'done'));
    assert.ok(stageDone(room));
    nextStage(room, questions);
  }
  assert.deepEqual(sizes, [100, 34, 12, 4]);
});

test('top two by score, then accuracy, go through', () => {
  const { room } = roomOf(7);
  startMatch(room, room.hostId, questions, true);
  const expected = room.match.tables.flatMap((t) => {
    const [a, b, c] = t.players.map((p) => p.id);
    Object.assign(t.game.scores, { [a]: 9, [b]: 5, [c]: 5 });
    Object.assign(t.game.errors, { [b]: 2, [c]: 1 });
    t.phase = 'done';
    return [a, c];
  });
  nextStage(room, questions);
  assert.equal(room.match.tables.length, 1);
  assert.deepEqual(room.match.tables[0].players.map((p) => p.id).sort(), expected.sort());
});

test('each player sees only their own table', () => {
  const { store, room } = roomOf(7);
  startMatch(room, room.hostId, questions, true);
  const [first, second] = room.match.tables;
  const state = store.publicState(room, first.players[0].id);
  assert.equal(tableOf(room, first.players[0].id), first);
  assert.ok(second.players.every((p) => !(p.id in state.game.scores)));
});

test('tournament needs 7 players', () => {
  const { room } = roomOf(6);
  assert.throws(() => startMatch(room, room.hostId, questions, true), /at least 7/);
});
