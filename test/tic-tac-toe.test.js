import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createState,
  legalActions,
  applyAction,
  turn,
  winner,
  result,
} from '../games/tic-tac-toe.js';

test('createState starts empty with X to move', () => {
  const s = createState();
  assert.deepEqual(s.board, Array(9).fill(null));
  assert.equal(s.turn, 'X');
  assert.equal(s.winner, null);
  assert.equal(s.moveCount, 0);
});

test('legalActions lists all cells on a fresh board', () => {
  assert.equal(legalActions(createState()).length, 9);
});

test('applyAction places a mark and switches turn', () => {
  const s = applyAction(createState(), 4);
  assert.equal(s.board[4], 'X');
  assert.equal(s.turn, 'O');
  assert.equal(s.moveCount, 1);
  assert.equal(s.lastMove, 4);
});

test('turn returns null when the game is over', () => {
  const s = createState();
  const moves = [0, 3, 1, 4, 2]; // X wins on top row
  let cur = s;
  for (const m of moves) cur = applyAction(cur, m);
  assert.equal(cur.winner, 'X');
  assert.equal(turn(cur), null);
});

test('rejects a move on an occupied square', () => {
  const s = applyAction(createState(), 0);
  assert.throws(() => applyAction(s, 0), /taken/);
});

test('rejects an out-of-range action', () => {
  assert.throws(() => applyAction(createState(), 9), /isn't allowed/);
  assert.throws(() => applyAction(createState(), -1), /isn't allowed/);
});

test('rejects a move after the game is over', () => {
  const moves = [0, 3, 1, 4, 2]; // X wins
  let cur = createState();
  for (const m of moves) cur = applyAction(cur, m);
  assert.throws(() => applyAction(cur, 8), /already over/);
});

test('winner detects a row', () => {
  assert.equal(winner(['X', 'X', 'X', null, null, null, null, null, null]), 'X');
});

test('winner detects a column', () => {
  assert.equal(winner(['O', null, null, 'O', null, null, 'O', null, null]), 'O');
});

test('winner detects a diagonal', () => {
  assert.equal(winner(['X', null, null, null, 'X', null, null, null, 'X']), 'X');
});

test('winner detects a draw', () => {
  const board = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'];
  assert.equal(winner(board), 'draw');
});

test('winner returns null for an unfinished board', () => {
  assert.equal(winner(Array(9).fill(null)), null);
});

test('full game: X wins with correct result', () => {
  const moves = [0, 3, 1, 4, 2]; // X: 0,1,2 | O: 3,4
  let cur = createState();
  for (const m of moves) cur = applyAction(cur, m);
  assert.equal(cur.winner, 'X');
  assert.deepEqual(result(cur), { outcome: 'win', winner: 'X', label: 'X wins' });
});

test('full game: draw result', () => {
  // A known draw sequence.
  const moves = [0, 1, 2, 4, 3, 5, 7, 6, 8];
  let cur = createState();
  for (const m of moves) cur = applyAction(cur, m);
  assert.equal(cur.winner, 'draw');
  assert.deepEqual(result(cur), { outcome: 'draw', label: 'draw' });
});

test('legalActions is empty after the game ends', () => {
  const moves = [0, 3, 1, 4, 2];
  let cur = createState();
  for (const m of moves) cur = applyAction(cur, m);
  assert.deepEqual(legalActions(cur), []);
});