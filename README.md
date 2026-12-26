# Arcade — Mobile-first social gaming platform

**Milestone 1: Playable Tic-tac-toe with real multiplayer.**

A mobile-first gaming arcade where people discover games, play alone or
challenge friends through shareable links. This first milestone delivers a
complete, genuinely playable Tic-tac-toe experience backed by a real
authoritative server — two separate clients can play each other in real time.

## Product promise

> Challenge your friends. Play instantly. Come back for the next match.

## What works today

- **Game library** — Home and Play screens with game cards.
- **Create a room** — host picks a game, gets a short room code and an invite link.
- **Join by link/code** — a guest opens the link or enters the code, joins as a guest (no account needed), and lands directly in the lobby.
- **Lobby** — player list, ready status, host indicator, copy-invite action.
- **Real-time Tic-tac-toe** — two players take turns over WebSocket; the server validates every move and is authoritative for the result.
- **Results & rematch** — win/draw/loss overlay, one-tap rematch.
- **Lock-in Mode** — during gameplay the site navigation is hidden for an immersive board; exit returns to the lobby.
- **Mobile-first** — bottom nav, large touch targets, no horizontal overflow.

## Stack

- **Backend:** Node + Express + `ws` (WebSocket) + SQLite (`better-sqlite3`).
- **Frontend:** plain HTML/CSS/JS (no build step), served by Express.
- **Tests:** Node's built-in `node:test`.

## Setup

```bash
npm install
npm run dev      # start with auto-restart
npm start        # start
npm test         # run unit + integration tests
```

The server listens on `http://localhost:3000` by default. Set `PORT` and
`HOST` env vars to override.

## How to play (two clients)

1. Open the app on one device, go to **Play → Tic-tac-toe → Create room**.
2. Copy the invite link (or note the room code).
3. On a second device/browser, open the link (or enter the code in Play → Join).
4. Enter a guest name, tap **Ready** on both, then the host taps **Start game**.
5. Take turns. The server validates moves and declares the result.
6. Tap **Rematch** to play again.

## Architecture

```
server.js            Express app: static files + REST (create/join/snapshot room)
ws.js                WebSocket hub: binds connections to rooms, validates messages
room-manager.js      In-memory live room state + game orchestration
db.js                SQLite persistence (rooms, players, matches)
games/tic-tac-toe.js Pure game engine (no UI/server deps) — shared game contract
public/              Mobile-first frontend (HTML/CSS/JS)
test/                Unit tests (engine) + integration tests (two WS clients)
```

The server is **authoritative**: clients only render state and submit
actions. Every move is validated against the current state; results are
computed server-side.

## Tests

- `test/tic-tac-toe.test.js` — engine: legal/illegal moves, turn order, win/draw, results.
- `test/match.integration.test.js` — two WebSocket clients create/join/ready/start, play a full match, verify result, rematch, and reject out-of-turn/illegal moves.

## Roadmap

See `GAME_PLATFORM_BLUEPRINT.md` for the full product plan. Next milestones:
friend challenges, more games (RPS, Four in a Row, Trivia), async turn-based
play, daily challenges, accounts/profiles.

## Documentation

- `GAME_PLATFORM_BLUEPRINT.md` — product & build blueprint.
- `PRODUCT_VOICE_AND_MICROCOPY_GUIDE.md` — voice and wording.
- `DECISIONS.md` — recorded technical/product decisions and assumptions.