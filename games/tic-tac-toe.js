// Tic-tac-toe game engine — pure functions, no UI, no server dependencies.
// Implements the shared game contract (blueprint §19.1) so it can be reused
// and unit-tested independently of the transport layer.

export const GAME_ID = 'tic-tac-toe';
export const GAME_NAME = 'Tic-tac-toe';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 2;

// Board is an array of 9 cells: null | 'X' | 'O'.
export function createState() {
  return {
    board: Array(9).fill(null),
    turn: 'X',
    winner: null, // 'X' | 'O' | 'draw' | null
    moveCount: 0,
    lastMove: null, // index of last placed cell
  };
}

// Return the list of legal actions for the current state.
// An action is the index of an empty cell.
export function legalActions(state) {
  if (state.winner) return [];
  const actions = [];
  for (let i = 0; i < state.board.length; i++) {
    if (state.board[i] === null) actions.push(i);
  }
  return actions;
}

// Apply an action, returning a NEW state. Throws on illegal moves.
export function applyAction(state, action) {
  if (!Number.isInteger(action) || action < 0 || action >= state.board.length) {
    throw new Error('That move isn\'t allowed.');
  }
  if (state.winner) {
    throw new Error('This game is already over.');
  }
  if (state.board[action] !== null) {
    throw new Error('That square is taken.');
  }

  const board = state.board.slice();
  board[action] = state.turn;
  const next = {
    board,
    turn: state.turn === 'X' ? 'O' : 'X',
    winner: null,
    moveCount: state.moveCount + 1,
    lastMove: action,
  };
  next.winner = winner(board);
  return next;
}

// Who is to move next? null when the game is over.
export function turn(state) {
  return state.winner ? null : state.turn;
}

// Determine the winner from a board ('X' | 'O' | 'draw' | null).
export function winner(board) {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
    [0, 4, 8], [2, 4, 6],            // diagonals
  ];
  for (const [a, b, c] of lines) {
    const v = board[a];
    if (v && v === board[b] && v === board[c]) return v;
  }
  if (board.every((cell) => cell !== null)) return 'draw';
  return null;
}

// Human-readable result summary.
export function result(state) {
  if (state.winner === 'draw') return { outcome: 'draw', label: 'draw' };
  if (state.winner) return { outcome: 'win', winner: state.winner, label: `${state.winner} wins` };
  return { outcome: 'ongoing', label: 'in progress' };
}