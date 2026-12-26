// Integration test: two WebSocket clients create a room, join, ready up,
// play a full match, and rematch — all through the authoritative server.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import * as rm from '../room-manager.js';
import { attachWebSocket } from '../ws.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let server;
let baseUrl;

before(async () => {
  server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (req.url === '/api/rooms' && req.method === 'POST') {
        const { gameId, hostName } = JSON.parse(body || '{}');
        const room = rm.createRoom({ gameId, mode: 'classic', hostName });
        res.statusCode = 201;
        res.end(JSON.stringify({ room: rm.serializeRoom(room) }));
      } else if (req.url.startsWith('/api/rooms/') && req.method === 'POST') {
        const code = req.url.split('/')[3];
        const room = rm.getRoom(code);
        const { name } = JSON.parse(body || '{}');
        const playerId = rm.addPlayer(room, name);
        res.statusCode = 201;
        res.end(JSON.stringify({ playerId, room: rm.serializeRoom(room) }));
      } else {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'not found' }));
      }
    });
  });
  attachWebSocket(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const client of allClients) {
    try { client.ws.close(); } catch {}
  }
  await new Promise((resolve) => server.close(resolve));
});

const allClients = [];

function post(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then((r) => r.json());
}

function connect(roomCode, playerId) {
  const wsUrl = baseUrl.replace('http', 'ws');
  const ws = new WebSocket(`${wsUrl}/`);
  const messages = [];
  ws.on('message', (raw) => messages.push(JSON.parse(raw.toString())));
  const opened = new Promise((resolve) => ws.on('open', resolve));
  const waitFor = (type, predicate = () => true, label = type) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for [${label}] (have ${messages.length} msgs)`)), 5000);
      const check = () => {
        try {
          const m = messages.find((m) => m.type === type && predicate(m));
          if (m) {
            clearTimeout(timer);
            resolve(m);
          } else setTimeout(check, 10);
        } catch (e) {
          clearTimeout(timer);
          reject(new Error(`waitFor [${label}] predicate threw: ${e.message}`));
        }
      };
      check();
    });
  const client = { ws, messages, opened, waitFor, send: (type, payload) => ws.send(JSON.stringify({ type, payload })) };
  allClients.push(client);
  return client;
}

test('two clients play a full match and rematch', async () => {
  const created = await post(`${baseUrl}/api/rooms`, { gameId: 'tic-tac-toe', hostName: 'Ada' });
  const code = created.room.code;
  const hostId = created.room.players[0].id;

  const joined = await post(`${baseUrl}/api/rooms/${code}/join`, { name: 'Grace' });
  const guestId = joined.playerId;

  const host = connect(code, hostId);
  const guest = connect(code, guestId);
  await host.opened;
  await guest.opened;

  host.send('join', { roomCode: code, playerId: hostId });
  guest.send('join', { roomCode: code, playerId: guestId });
  await host.waitFor('joined');
  await guest.waitFor('joined');

  // Both ready.
  host.send('ready', { ready: true });
  guest.send('ready', { ready: true });
  await host.waitFor('room', (m) => m.players?.every((p) => p.ready), 'all ready');

  // Host starts.
  host.send('start', {});
  await host.waitFor('room', (m) => m.status === 'in_progress', 'host sees in_progress');

  // Host (X) plays 0, guest (O) plays 3, host 1, guest 4, host 2 -> X wins.
  host.send('move', { action: 0 });
  await guest.waitFor('room', (m) => m.match?.state?.board[0] === 'X', 'guest sees X@0');
  guest.send('move', { action: 3 });
  await host.waitFor('room', (m) => m.match?.state?.board[3] === 'O', 'host sees O@3');
  host.send('move', { action: 1 });
  await guest.waitFor('room', (m) => m.match?.state?.board[1] === 'X', 'guest sees X@1');
  guest.send('move', { action: 4 });
  await host.waitFor('room', (m) => m.match?.state?.board[4] === 'O', 'host sees O@4');
  host.send('move', { action: 2 });

  const done = await host.waitFor('room', (m) => m.status === 'completed', 'host sees completed');
  assert.equal(done.match.result.outcome, 'win');
  assert.equal(done.match.result.winner, 'X');

  // Illegal move after game over is rejected.
  guest.send('move', { action: 8 });
  await guest.waitFor('error');

  // Both request rematch, host accepts.
  host.send('rematch', {});
  guest.send('rematch', {});
  await host.waitFor('room', (m) => m.players?.every((p) => p.ready));
  host.send('accept_rematch', {});
  const restarted = await host.waitFor('room', (m) => m.status === 'in_progress');
  assert.deepEqual(restarted.match.state.board, Array(9).fill(null));

  host.ws.close();
  guest.ws.close();
});

test('rejects a move when it is not the player\'s turn', async () => {
  const created = await post(`${baseUrl}/api/rooms`, { gameId: 'tic-tac-toe', hostName: 'A' });
  const code = created.room.code;
  const hostId = created.room.players[0].id;
  const joined = await post(`${baseUrl}/api/rooms/${code}/join`, { name: 'B' });
  const guestId = joined.playerId;

  const host = connect(code, hostId);
  const guest = connect(code, guestId);
  await host.opened;
  await guest.opened;
  host.send('join', { roomCode: code, playerId: hostId });
  guest.send('join', { roomCode: code, playerId: guestId });
  await host.waitFor('joined');
  await guest.waitFor('joined');
  host.send('ready', { ready: true });
  guest.send('ready', { ready: true });
  await host.waitFor('room', (m) => m.players?.every((p) => p.ready));
  host.send('start', {});
  await host.waitFor('room', (m) => m.status === 'in_progress');

  // Guest tries to move first — should be rejected.
  guest.send('move', { action: 0 });
  const err = await guest.waitFor('error');
  assert.match(err.message, /not your turn/i);

  host.ws.close();
  guest.ws.close();
});