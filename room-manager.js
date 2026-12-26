// In-memory room manager. Holds the live room state (players, ready flags,
// current match) and broadcasts changes over the WebSocket hub. Persistence
// of room/match records lives in db.js; this module is the realtime layer.

import * as db from './db.js';
import * as ttt from './games/tic-tac-toe.js';

const ROOM_TTL_MS = 24 * 60 * 60 * 1000; // rooms expire after 24h
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const CODE_LENGTH = 6;

// rooms: code -> { code, gameId, mode, status, hostId, players: Map, ready: Set, match: {...} }
const rooms = new Map();

function generateCode() {
  let code;
  do {
    code = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
  } while (rooms.has(code) || db.getRoom(code));
  return code;
}

export function createRoom({ gameId, mode, hostName }) {
  const code = generateCode();
  const hostId = newPlayerId();
  db.createRoom({ code, gameId, mode, hostId, ttlMs: ROOM_TTL_MS });
  db.addPlayer({ id: hostId, roomCode: code, name: hostName, isHost: true });

  const room = {
    code,
    gameId,
    mode,
    status: 'waiting',
    hostId,
    players: new Map([[hostId, { id: hostId, name: hostName, isHost: true, connected: false }]]),
    ready: new Set(),
    match: null,
  };
  rooms.set(code, room);
  return room;
}

export function getRoom(code) {
  return rooms.get(code);
}

export function roomExists(code) {
  return rooms.has(code);
}

function newPlayerId() {
  return 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function addPlayer(room, name) {
  const id = newPlayerId();
  db.addPlayer({ id, roomCode: room.code, name, isHost: false });
  room.players.set(id, { id, name, isHost: false, connected: false });
  return id;
}

export function setPlayerConnected(room, playerId, connected) {
  const p = room.players.get(playerId);
  if (p) {
    p.connected = connected;
    broadcastRoom(room);
  }
}

export function setReady(room, playerId, ready) {
  const p = room.players.get(playerId);
  if (!p) return;
  if (ready) room.ready.add(playerId);
  else room.ready.delete(playerId);
  broadcastRoom(room);
}

export function canStart(room) {
  return (
    room.status === 'waiting' &&
    room.players.size >= ttt.MIN_PLAYERS &&
    room.players.size <= ttt.MAX_PLAYERS &&
    room.ready.size === room.players.size
  );
}

export function startMatch(room) {
  if (!canStart(room)) return { ok: false, error: 'Not everyone is ready yet.' };
  const state = ttt.createState();
  const matchId = db.createMatch({ roomCode: room.code, gameId: room.gameId, state });
  room.status = 'in_progress';
  room.ready.clear();
  room.match = { id: matchId, state, status: 'in_progress', result: null };
  db.setRoomStatus(room.code, 'in_progress');
  broadcastRoom(room);
  return { ok: true };
}

export function applyMove(room, playerId, action) {
  if (room.status !== 'in_progress' || !room.match) {
    return { ok: false, error: 'The game hasn\'t started.' };
  }
  const match = room.match;
  if (match.status !== 'in_progress') {
    return { ok: false, error: 'This game is already over.' };
  }
  const order = [...room.players.keys()];
  const idx = order.indexOf(playerId);
  if (idx === -1) return { ok: false, error: 'You\'re not in this game.' };
  const playerMark = idx === 0 ? 'X' : 'O';
  if (match.state.turn !== playerMark) {
    return { ok: false, error: 'It\'s not your turn.' };
  }

  let next;
  try {
    next = ttt.applyAction(match.state, action);
  } catch (e) {
    return { ok: false, error: e.message };
  }

  match.state = next;
  if (next.winner) {
    match.status = 'completed';
    room.status = 'completed';
    const r = ttt.result(next);
    match.result = r;
    db.updateMatch(match.id, { state: next, status: 'completed', result: r.outcome });
    db.setRoomStatus(room.code, 'completed');
  } else {
    db.updateMatch(match.id, { state: next, status: 'in_progress', result: null });
  }
  broadcastRoom(room);
  return { ok: true, state: next };
}

export function requestRematch(room, playerId) {
  if (room.status !== 'completed' || !room.match) {
    return { ok: false, error: 'There\'s nothing to rematch yet.' };
  }
  room.ready.add(playerId);
  broadcastRoom(room);
  return { ok: true };
}

export function acceptRematch(room) {
  if (room.status !== 'completed') return { ok: false, error: 'No completed match to rematch.' };
  if (room.ready.size < room.players.size) {
    return { ok: false, error: 'Waiting for the other player.' };
  }
  const state = ttt.createState();
  const matchId = db.createMatch({ roomCode: room.code, gameId: room.gameId, state });
  room.status = 'in_progress';
  room.ready.clear();
  room.match = { id: matchId, state, status: 'in_progress', result: null };
  db.setRoomStatus(room.code, 'in_progress');
  broadcastRoom(room);
  return { ok: true };
}

export function leaveRoom(room, playerId) {
  room.players.delete(playerId);
  room.ready.delete(playerId);
  db.removePlayer(playerId);
  broadcastRoom(room);

  if (room.players.size === 0) {
    rooms.delete(room.code);
    db.deleteRoom(room.code);
    return;
  }
  // If the host left, promote the next player.
  if (room.hostId === playerId) {
    const next = [...room.players.values()][0];
    room.hostId = next.id;
    next.isHost = true;
    broadcastRoom(room);
  }
}

export function serializeRoom(room) {
  const players = [...room.players.values()].map((p) => ({
    id: p.id,
    name: p.name,
    isHost: p.isHost,
    connected: p.connected,
    ready: room.ready.has(p.id),
  }));
  return {
    code: room.code,
    gameId: room.gameId,
    mode: room.mode,
    status: room.status,
    hostId: room.hostId,
    players,
    match: room.match
      ? {
          state: room.match.state,
          status: room.match.status,
          result: room.match.result,
        }
      : null,
  };
}

// --- WebSocket integration ---
// The WS hub registers a broadcast function here so room-manager stays
// decoupled from the transport details.

let broadcastFn = null;
export function setBroadcast(fn) {
  broadcastFn = fn;
}

export function broadcastRoom(room) {
  if (broadcastFn) broadcastFn(room.code, serializeRoom(room));
}

export function roomSnapshot(code) {
  const room = rooms.get(code);
  return room ? serializeRoom(room) : null;
}