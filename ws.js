// WebSocket realtime hub. Each connection is bound to a room and a player.
// The server is authoritative: it validates every message against the room
// state and broadcasts accepted changes to all clients in the room.

import { WebSocketServer } from 'ws';
import * as rm from './room-manager.js';

// Map: roomCode -> Map(playerId -> ws)
const roomClients = new Map();

function send(ws, type, payload = {}) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify({ type, ...payload }));
  }
}

function broadcastToRoom(roomCode, message) {
  const clients = roomClients.get(roomCode);
  if (!clients) return;
  for (const ws of clients.values()) {
    send(ws, message.type, message.payload);
  }
}

export function attachWebSocket(server) {
  const wss = new WebSocketServer({ server });

  rm.setBroadcast((roomCode, snapshot) => {
    broadcastToRoom(roomCode, { type: 'room', payload: snapshot });
  });

  wss.on('connection', (ws) => {
    let roomCode = null;
    let playerId = null;

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return send(ws, 'error', { message: 'Something went wrong.' });
      }

      const { type, payload = {} } = msg;

      switch (type) {
        case 'join': {
          roomCode = String(payload.roomCode || '').toUpperCase();
          playerId = String(payload.playerId || '');
          const room = rm.getRoom(roomCode);
          if (!room) return send(ws, 'error', { message: 'That room doesn\'t exist.' });
          if (!room.players.has(playerId)) {
            return send(ws, 'error', { message: 'You\'re not in this room.' });
          }
          if (!roomClients.has(roomCode)) roomClients.set(roomCode, new Map());
          roomClients.get(roomCode).set(playerId, ws);
          rm.setPlayerConnected(room, playerId, true);
          send(ws, 'joined', { snapshot: rm.roomSnapshot(roomCode) });
          break;
        }

        case 'ready': {
          const room = rm.getRoom(roomCode);
          if (!room) return send(ws, 'error', { message: 'That room doesn\'t exist.' });
          rm.setReady(room, playerId, !!payload.ready);
          break;
        }

        case 'start': {
          const room = rm.getRoom(roomCode);
          if (!room) return send(ws, 'error', { message: 'That room doesn\'t exist.' });
          if (playerId !== room.hostId) {
            return send(ws, 'error', { message: 'Only the host can start the game.' });
          }
          const res = rm.startMatch(room);
          if (!res.ok) send(ws, 'error', { message: res.error });
          break;
        }

        case 'move': {
          const room = rm.getRoom(roomCode);
          if (!room) return send(ws, 'error', { message: 'That room doesn\'t exist.' });
          const res = rm.applyMove(room, playerId, payload.action);
          if (!res.ok) send(ws, 'error', { message: res.error });
          break;
        }

        case 'rematch': {
          const room = rm.getRoom(roomCode);
          if (!room) return send(ws, 'error', { message: 'That room doesn\'t exist.' });
          rm.requestRematch(room, playerId);
          break;
        }

        case 'accept_rematch': {
          const room = rm.getRoom(roomCode);
          if (!room) return send(ws, 'error', { message: 'That room doesn\'t exist.' });
          const res = rm.acceptRematch(room);
          if (!res.ok) send(ws, 'error', { message: res.error });
          break;
        }

        case 'leave': {
          const room = rm.getRoom(roomCode);
          if (room) rm.leaveRoom(room, playerId);
          break;
        }

        default:
          send(ws, 'error', { message: 'Something went wrong.' });
      }
    });

    ws.on('close', () => {
      if (roomCode && playerId) {
        const clients = roomClients.get(roomCode);
        if (clients) {
          clients.delete(playerId);
          if (clients.size === 0) roomClients.delete(roomCode);
        }
        const room = rm.getRoom(roomCode);
        if (room) rm.setPlayerConnected(room, playerId, false);
      }
    });
  });
}