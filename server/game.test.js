import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoomStore } from './rooms.js';
import { startGame, submitGuess, submitBet, advance, everyoneIn, scoreRound, gameView } from './game.js';

const questions = [{ text: 'Q1', answer: 100 }];

function setup() {
  const store = createRoomStore();
  const { room, player: a } = store.create('A');
  const b = store.join(room.code, 'B').player;
  const c = store.join(room.code, 'C').player;
  startGame(room, a.id, questions);
  return { store, room, a, b, c };
}

test('scoring: closest, exact and ties', () => {
  assert.deepEqual(scoreRound(100, { a: 90, b: 150 }, { b: 'a' }), { a: 3, b: 2 });
  assert.deepEqual(scoreRound(100, { a: 100, b: 150 }, {}), { a: 5 });
  assert.deepEqual(scoreRound(100, { a: 90, b: 110 }, {}), { a: 3, b: 3 });
  assert.deepEqual(scoreRound(100, {}, {}), {});
});

test('full round hides secrets and rejects cheating', () => {
  const { room, a, b, c } = setup();
  submitGuess(room, a.id, 90);
  assert.throws(() => submitGuess(room, a.id, 100), /already/);
  assert.throws(() => submitGuess(room, b.id, '5'), /number/);
  assert.equal(gameView(room).guesses, null);
  assert.equal(gameView(room).answer, null);
  submitGuess(room, b.id, 200);
  submitGuess(room, c.id, 300);
  assert.ok(everyoneIn(room));
  advance(room);
  assert.throws(() => submitBet(room, a.id, a.id), /someone else/);
  assert.throws(() => submitBet(room, a.id, 'toString'), /did not guess/);
  submitBet(room, b.id, a.id);
  advance(room);
  assert.equal(room.game.scores[a.id], 3);
  assert.equal(room.game.scores[b.id], 2);
  assert.throws(() => submitGuess(room, c.id, 1), /Too late/);
  advance(room);
  assert.equal(room.phase, 'done');
});

test('no guesses skips betting; away players are not waited for', () => {
  const { room, a, b, c } = setup();
  c.connected = false;
  submitGuess(room, a.id, 1);
  submitGuess(room, b.id, 2);
  assert.ok(everyoneIn(room));
  const other = setup().room;
  advance(other);
  assert.equal(other.game.phase, 'reveal');
});

test('only the host starts', () => {
  const store = createRoomStore();
  const { room } = store.create('A');
  const b = store.join(room.code, 'B').player;
  assert.throws(() => startGame(room, b.id, questions), /host/);
  assert.throws(() => startGame(room, room.hostId, questions), /at least 3/);
});
