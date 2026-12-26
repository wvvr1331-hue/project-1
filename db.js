// SQLite persistence layer. Rooms and matches are the two core entities.
// The server is authoritative for game state; the DB stores the canonical
// room/match records so sessions survive restarts and reconnects.

import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'arcade.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS rooms (
    code TEXT PRIMARY KEY,
    game_id TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'classic',
    status TEXT NOT NULL DEFAULT 'waiting',
    host_id TEXT,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    room_code TEXT NOT NULL,
    name TEXT NOT NULL,
    is_host INTEGER NOT NULL DEFAULT 0,
    joined_at INTEGER NOT NULL,
    FOREIGN KEY (room_code) REFERENCES rooms(code)
  );

  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_code TEXT NOT NULL,
    game_id TEXT NOT NULL,
    state TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    result TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (room_code) REFERENCES rooms(code)
  );
`);

const stmts = {
  insertRoom: db.prepare(
    `INSERT INTO rooms (code, game_id, mode, status, host_id, created_at, expires_at)
     VALUES (@code, @gameId, @mode, @status, @hostId, @createdAt, @expiresAt)`
  ),
  getRoom: db.prepare(`SELECT * FROM rooms WHERE code = ?`),
  updateRoomStatus: db.prepare(`UPDATE rooms SET status = ? WHERE code = ?`),
  deleteRoom: db.prepare(`DELETE FROM rooms WHERE code = ?`),

  insertPlayer: db.prepare(
    `INSERT INTO players (id, room_code, name, is_host, joined_at)
     VALUES (@id, @roomCode, @name, @isHost, @joinedAt)`
  ),
  getPlayers: db.prepare(`SELECT * FROM players WHERE room_code = ? ORDER BY joined_at`),
  getPlayer: db.prepare(`SELECT * FROM players WHERE id = ?`),
  deletePlayer: db.prepare(`DELETE FROM players WHERE id = ?`),
  deletePlayers: db.prepare(`DELETE FROM players WHERE room_code = ?`),

  insertMatch: db.prepare(
    `INSERT INTO matches (room_code, game_id, state, status, created_at, updated_at)
     VALUES (@roomCode, @gameId, @state, @status, @createdAt, @updatedAt)`
  ),
  getMatch: db.prepare(`SELECT * FROM matches WHERE room_code = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1`),
  updateMatch: db.prepare(
    `UPDATE matches SET state = ?, status = ?, result = ?, updated_at = ? WHERE id = ?`
  ),
};

export function createRoom({ code, gameId, mode, hostId, ttlMs }) {
  const now = Date.now();
  stmts.insertRoom.run({
    code,
    gameId,
    mode,
    status: 'waiting',
    hostId,
    createdAt: now,
    expiresAt: now + ttlMs,
  });
}

export function getRoom(code) {
  return stmts.getRoom.get(code);
}

export function setRoomStatus(code, status) {
  stmts.updateRoomStatus.run(status, code);
}

export function deleteRoom(code) {
  stmts.deletePlayers.run(code);
  stmts.deleteRoom.run(code);
}

export function addPlayer({ id, roomCode, name, isHost }) {
  stmts.insertPlayer.run({ id, roomCode, name, isHost: isHost ? 1 : 0, joinedAt: Date.now() });
}

export function getPlayers(roomCode) {
  return stmts.getPlayers.all(roomCode).map((p) => ({
    id: p.id,
    name: p.name,
    isHost: !!p.is_host,
  }));
}

export function getPlayer(id) {
  return stmts.getPlayer.get(id);
}

export function removePlayer(id) {
  stmts.deletePlayer.run(id);
}

export function createMatch({ roomCode, gameId, state, status = 'in_progress' }) {
  const now = Date.now();
  const info = stmts.insertMatch.run({
    roomCode,
    gameId,
    state: JSON.stringify(state),
    status,
    createdAt: now,
    updatedAt: now,
  });
  return info.lastInsertRowid;
}

export function getActiveMatch(roomCode) {
  const row = stmts.getMatch.get(roomCode);
  if (!row) return null;
  return { id: row.id, state: JSON.parse(row.state), status: row.status, result: row.result };
}

export function updateMatch(id, { state, status, result }) {
  stmts.updateMatch.run(JSON.stringify(state), status, result ?? null, Date.now(), id);
}

export function close() {
  db.close();
}