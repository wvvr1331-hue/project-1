# Project notes

## How to run / test
- `npm install` then `npm run dev` (auto-restart) or `npm start`. Server binds `127.0.0.1:3000` (set `PORT`/`HOST` to override).
- Tests: `npm test` (Node's built-in `node:test`). Includes a two-WebSocket-client integration test.
- In this sandbox, `localhost` may resolve to `::1` and fail fetch/WS from scripts — use `127.0.0.1` (server binds `127.0.0.1`).

## Architecture pitfalls
- The server is authoritative. Clients only render state and submit actions via WebSocket.
- Room broadcasts are sent as a flat message: `{ type:'room', code, status, players, match, ... }` — the serialized room fields are at the **top level**, NOT under `payload`. The `joined` message wraps its snapshot under `snapshot`.
- When a match ends, `applyMove` must set BOTH `match.status` and `room.status` to `'completed'` (the broadcast reads `room.status`; forgetting this leaves the room stuck in `in_progress`).
- The game engine (`games/tic-tac-toe.js`) is pure and shared — keep it free of UI/server imports so it stays unit-testable.

## Decisions
- Host is always `X` and moves first; guest is `O`.
- Room codes: 6 chars, no ambiguous letters, expire after 24h.
- See `DECISIONS.md` for the full recorded decisions.