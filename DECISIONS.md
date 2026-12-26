# Decisions & Assumptions

Recorded per the blueprint (§23.16). These are working defaults for
Milestone 1; revisit as the platform grows.

## Technical decisions

- **Stack:** Node + Express + `ws` + SQLite (`better-sqlite3`). Chosen for a
  lean, zero-external-service MVP that can be swapped later. Blueprint §19
  left the stack open; this is the first concrete choice.
- **Frontend:** plain HTML/CSS/JS served by Express — no build step, keeps the
  MVP fast and dependency-light. Can migrate to a framework later without
  touching the server contract.
- **Realtime:** WebSocket via `ws`. The server is authoritative for game
  state, move validation and results (blueprint §6.3, §19.2).
- **Persistence:** SQLite (WAL). Rooms, players and matches are stored so
  sessions survive restarts. In-memory room state is the live layer; the DB is
  the canonical record.
- **Room codes:** 6-char, alphabet without ambiguous chars (no 0/O/1/I),
  generated server-side, non-sequential. Rooms expire after 24h.
- **Guest play:** no account required to create or join a room (blueprint §1).
  Display name is stored in `localStorage` for convenience only.

## Product decisions (working defaults from blueprint §1)

- **Identity:** guest-first; registration deferred to a later milestone.
- **Multiplayer model:** live multiplayer for Tic-tac-toe. Async/turn-based
  deferred.
- **Matchmaking:** none in MVP — rooms are invitation-only (blueprint §24).

## Assumptions

- **Player marks:** the host is always `X` and moves first; the guest is `O`.
  Simple and predictable for a 2-player room.
- **Rematch:** both players must tap "Rematch" before the host can start the
  next round. The host triggers the actual restart.
- **Result wording** follows the voice guide (win/draw/loss copy).

## Deferred (not in this milestone)

- Accounts/registration, friends graph, daily challenges, events, rewards,
  async turns, other games, matchmaking, ads/monetisation.