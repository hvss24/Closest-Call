// A match is one or more tables. A casual game is simply a match with one table.
// Each table has the same shape as a small room, so game.js runs it unchanged.
import { startGame, gameView, ROUNDS, MIN_PLAYERS } from './game.js';

export const TABLE_SIZE = 6;
export const TOURNAMENT_MIN = 7;
const HEAT_ROUNDS = 4;
const QUALIFIERS = 2;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Fewest tables of at most 6, with sizes differing by no more than one
export function splitTables(players, size = TABLE_SIZE) {
  const tables = Array.from({ length: Math.ceil(players.length / size) }, () => []);
  players.forEach((p, i) => tables[i % tables.length].push(p));
  return tables;
}

// Highest score first. Tie-break: smaller total guessing error, then random.
export function ranking(table) {
  const { scores, errors } = table.game;
  return shuffle(table.players.map((p) => p.id)).sort((a, b) => scores[b] - scores[a] || errors[a] - errors[b]);
}

function newStage(room, players, stage, questions) {
  const groups = room.match.tournament ? splitTables(shuffle(players)) : [players];
  const rounds = room.match.tournament && groups.length > 1 ? HEAT_ROUNDS : ROUNDS;
  room.match.stage = stage;
  room.match.tables = groups.map((group) => {
    const table = { players: group, hostId: group[0].id, phase: 'lobby' };
    startGame(table, table.hostId, questions, rounds);
    return table;
  });
}

export function startMatch(room, playerId, questions, tournament = false) {
  if (playerId !== room.hostId) throw new Error('Only the host can start');
  if (room.phase === 'playing') throw new Error('Game already started');
  const min = tournament ? TOURNAMENT_MIN : MIN_PLAYERS;
  if (room.players.length < min) throw new Error(`Need at least ${min} players`);
  room.phase = 'playing';
  room.match = { tournament };
  newStage(room, [...room.players], 1, questions);
}

export const tableOf = (room, playerId) => room.match?.tables.find((t) => t.players.some((p) => p.id === playerId));
export const stageDone = (room) => room.match.tables.every((t) => t.phase === 'done');

// Call when every table has finished. One table left means it was the final.
export function nextStage(room, questions) {
  const { tables, stage } = room.match;
  if (tables.length === 1) {
    room.phase = 'done';
    return;
  }
  const through = new Set(tables.flatMap((t) => ranking(t).slice(0, QUALIFIERS)));
  newStage(room, room.players.filter((p) => through.has(p.id)), stage + 1, questions);
}

// What one particular player may see: their own table, plus standings for all tables
export function matchView(room, playerId) {
  if (!room.match) return { match: null, game: null };
  const { tournament, stage, tables } = room.match;
  const mine = tableOf(room, playerId);
  return {
    match: {
      tournament,
      stage,
      final: tables.length === 1,
      tables: tables.map((t) => ({
        done: t.phase === 'done',
        round: t.game.round + 1,
        totalRounds: t.game.questions.length,
        standings: Object.entries(t.game.scores).sort((a, b) => b[1] - a[1]),
      })),
    },
    game: mine ? gameView(mine) : null,
  };
}
