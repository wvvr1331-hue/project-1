// Express server: serves the static frontend, exposes REST for room
// creation/joining, and attaches the WebSocket realtime hub.

import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as rm from './room-manager.js';
import { attachWebSocket } from './ws.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Create a room. Body: { gameId, mode?, hostName }.
app.post('/api/rooms', (req, res) => {
  const { gameId, mode = 'classic', hostName } = req.body || {};
  if (!gameId) return res.status(400).json({ error: 'Missing game.' });
  const name = sanitizeName(hostName) || 'Player';
  const room = rm.createRoom({ gameId, mode, hostName: name });
  res.status(201).json({ room: rm.serializeRoom(room) });
});

// Join a room as a guest. Body: { code, name }.
app.post('/api/rooms/:code/join', (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  const room = rm.getRoom(code);
  if (!room) return res.status(404).json({ error: 'That room doesn\'t exist.' });

  if (room.status !== 'waiting') {
    return res.status(409).json({ error: 'This room is no longer available.' });
  }
  if (room.players.size >= 2) {
    return res.status(409).json({ error: 'This room is full.' });
  }
  const name = sanitizeName(req.body?.name) || 'Player';
  const playerId = rm.addPlayer(room, name);
  res.status(201).json({ playerId, room: rm.serializeRoom(room) });
});

// Snapshot of a room (used on page load before WS connects).
app.get('/api/rooms/:code', (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  const room = rm.getRoom(code);
  if (!room) return res.status(404).json({ error: 'That room doesn\'t exist.' });
  res.json({ room: rm.serializeRoom(room) });
});

function sanitizeName(name) {
  const s = String(name || '').trim().slice(0, 24);
  return s.replace(/[<>&"]/g, '');
}

const server = http.createServer(app);
attachWebSocket(server);

server.listen(PORT, HOST, () => {
  console.log(`Arcade running at http://${HOST}:${PORT}`);
});