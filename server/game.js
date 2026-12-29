// Pure game rules: no sockets or timers, so every rule can be tested.
import { randomInt } from 'node:crypto';

export const ROUNDS = 7;
export const MIN_PLAYERS = 3;

function pick(list, count) {
  const pool = [...list];
  return Array.from({ length: Math.min(count, pool.length) }, () => pool.splice(randomInt(pool.length), 1)[0]);
}

const newRound = () => ({ phase: 'guess', guesses: {}, bets: {}, points: {}, deadline: 0 });

export function startGame(room, playerId, questions, rounds = ROUNDS) {
  if (playerId !== room.hostId) throw new Error('Only the host can start');
  if (room.phase === 'playing') throw new Error('Game already started');
  if (room.players.length < MIN_PLAYERS) throw new Error(`Need at least ${MIN_PLAYERS} players`);
  room.phase = 'playing';
  room.game = {
    questions: pick(questions, rounds),
    round: 0,
    scores: Object.fromEntries(room.players.map((p) => [p.id, 0])),
    errors: Object.fromEntries(room.players.map((p) => [p.id, 0])),
    ...newRound(),
  };
}

function expect(room, phase) {
  if (room.phase !== 'playing' || room.game.phase !== phase) throw new Error('Too late for that');
}

export function submitGuess(room, playerId, value) {
  expect(room, 'guess');
  if (playerId in room.game.guesses) throw new Error('You already guessed');
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Enter a number');
  room.game.guesses[playerId] = value;
}

export function submitBet(room, playerId, targetId) {
  expect(room, 'bet');
  const { guesses, bets } = room.game;
  if (playerId in bets) throw new Error('You already bet');
  if (targetId === playerId) throw new Error('Bet on someone else');
  if (!Object.hasOwn(guesses, targetId)) throw new Error('That player did not guess');
  bets[playerId] = targetId;
}

export function everyoneIn(room) {
  if (room.phase !== 'playing' || room.game.phase === 'reveal') return false;
  const done = room.game.phase === 'guess' ? room.game.guesses : room.game.bets;
  const active = room.players.filter((p) => p.connected);
  return active.length > 0 && active.every((p) => p.id in done);
}

// Closest guess +3, exact answer +2 extra, bet on a closest guess +2. Ties all score.
export function scoreRound(answer, guesses, bets) {
  const off = (id) => Math.abs(guesses[id] - answer);
  const best = Math.min(...Object.keys(guesses).map(off));
  const winners = Object.keys(guesses).filter((id) => off(id) === best);
  const points = {};
  const add = (id, n) => (points[id] = (points[id] ?? 0) + n);
  winners.forEach((id) => add(id, best === 0 ? 5 : 3));
  Object.entries(bets).forEach(([id, target]) => winners.includes(target) && add(id, 2));
  return points;
}

export function advance(room) {
  const game = room.game;
  if (room.phase !== 'playing') return;
  // Betting needs at least two guesses to choose from
  if (game.phase === 'guess' && Object.keys(game.guesses).length >= 2) {
    game.phase = 'bet';
  } else if (game.phase !== 'reveal') {
    game.phase = 'reveal';
    const { answer } = game.questions[game.round];
    game.points = scoreRound(answer, game.guesses, game.bets);
    // Tie-breaker: relative error, capped at 1 (also the penalty for not guessing)
    for (const id of Object.keys(game.errors)) {
      const guess = game.guesses[id];
      game.errors[id] += guess === undefined ? 1 : Math.min(1, Math.abs(guess - answer) / Math.abs(answer || 1));
    }
    for (const [id, n] of Object.entries(game.points)) game.scores[id] += n;
  } else if (game.round + 1 < game.questions.length) {
    Object.assign(game, { round: game.round + 1 }, newRound());
  } else {
    room.phase = 'done';
  }
}

// What phones may see: guesses stay hidden until betting, the answer until reveal
export function gameView(room) {
  const game = room.game;
  if (!game) return null;
  const { phase, round, scores, guesses, bets, points } = game;
  return {
    phase: room.phase === 'done' ? 'done' : phase,
    round: round + 1,
    totalRounds: game.questions.length,
    question: game.questions[round].text,
    timeLeft: Math.max(0, game.deadline - Date.now()),
    submitted: Object.keys(phase === 'guess' ? guesses : bets),
    guesses: phase === 'guess' ? null : guesses,
    answer: phase === 'reveal' ? game.questions[round].answer : null,
    points: phase === 'reveal' ? points : null,
    scores,
  };
}
