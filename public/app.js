// Frontend app: view routing, game library, room lobby, Tic-tac-toe board
// with Lock-in Mode, and the WebSocket client. The server is authoritative;
// the client only renders state and submits actions.

const GAMES = [
  {
    id: 'tic-tac-toe',
    name: 'Tic-tac-toe',
    icon: '⭕',
    players: '2 players',
    duration: '~2 min',
    difficulty: 'Easy',
    tag: 'Quick games',
    blurb: 'Three in a row. That\'s the goal.',
  },
  {
    id: 'rps',
    name: 'Rock Paper Scissors',
    icon: '✊',
    players: '2 players',
    duration: '~1 min',
    difficulty: 'Easy',
    tag: 'Quick games',
    blurb: 'Coming soon.',
  },
  {
    id: 'four-in-a-row',
    name: 'Four in a Row',
    icon: '🔴',
    players: '2 players',
    duration: '~5 min',
    difficulty: 'Easy',
    tag: 'Board games',
    blurb: 'Coming soon.',
  },
  {
    id: 'chess',
    name: 'Chess',
    icon: '♞',
    players: '2 players',
    duration: '~20 min',
    difficulty: 'Hard',
    tag: 'Strategy',
    blurb: 'Coming soon.',
  },
];

// --- Client state ---
const state = {
  view: 'home',
  room: null,       // serialized room snapshot
  playerId: null,   // this client's player id
  ws: null,
  connected: false,
  myMark: null,     // 'X' | 'O' for this client
};

const viewContainer = document.getElementById('view-container');
const bottomNav = document.getElementById('bottom-nav');

// --- Helpers ---
function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstChild;
}

function toast(message) {
  const t = el(`<div class="toast">${escapeHtml(message)}</div>`);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function api(path, opts = {}) {
  return fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  }).then(async (r) => {
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  });
}

// --- Routing ---
function setView(view) {
  state.view = view;
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === view);
  });
  render();
}

function render() {
  switch (state.view) {
    case 'home': renderHome(); break;
    case 'play': renderPlay(); break;
    case 'game': renderGameIntro(); break;
    case 'lobby': renderLobby(); break;
    case 'board': renderBoard(); break;
    case 'events': renderPlaceholder('Events', 'The competition starts here. Coming soon.'); break;
    case 'friends': renderPlaceholder('Friends', 'Your people aren\'t here yet. Coming soon.'); break;
    case 'profile': renderPlaceholder('Profile', 'Your stats and achievements will live here.'); break;
    default: renderHome();
  }
}

function renderHome() {
  const featured = GAMES[0];
  viewContainer.innerHTML = `
    <div class="view">
      <h1>Ready to play?</h1>
      <p class="sub">Pick a game. Find a rival. Make it count.</p>
      <div class="section-card">
        <div style="display:flex;align-items:center;gap:12px;">
          <div class="g-icon" style="font-size:26px;">${featured.icon}</div>
          <div>
            <div style="font-weight:700;font-size:17px;">${featured.name}</div>
            <div class="muted" style="font-size:13px;">${featured.blurb}</div>
          </div>
        </div>
        <button class="btn btn-primary btn-block mt" data-action="play-game">Play now</button>
      </div>
      <h2>Continue playing</h2>
      <div class="section-card muted">No games in progress. Start a game.</div>
      <h2>Find your next game</h2>
      ${GAMES.map((g) => gameCard(g)).join('')}
    </div>`;
  bindActions();
}

function renderPlay() {
  viewContainer.innerHTML = `
    <div class="view">
      <h1>Play</h1>
      <p class="sub">Find your next game.</p>
      <div class="section-card">
        <div style="font-weight:700;margin-bottom:10px;">Join with a code</div>
        <div style="display:flex;gap:8px;">
          <input id="join-code" class="input" placeholder="e.g. ABC123" maxlength="6" style="text-transform:uppercase;" />
          <button class="btn btn-secondary" data-action="join-room">Join</button>
        </div>
      </div>
      <h2>Quick games</h2>
      ${GAMES.filter((g) => g.tag === 'Quick games').map(gameCard).join('')}
      <h2>Board games</h2>
      ${GAMES.filter((g) => g.tag === 'Board games').map(gameCard).join('')}
      <h2>Strategy</h2>
      ${GAMES.filter((g) => g.tag === 'Strategy').map(gameCard).join('')}
    </div>`;
  bindActions();
}

function gameCard(g) {
  return `
    <div class="game-card" data-action="open-game" data-game="${g.id}">
      <div class="g-icon">${g.icon}</div>
      <div>
        <div class="g-title">${g.name}</div>
        <div class="g-meta">${g.players} · ${g.duration} · ${g.difficulty}</div>
      </div>
      <div class="g-cta">Play ›</div>
    </div>`;
}

function renderGameIntro() {
  const g = GAMES.find((x) => x.id === state.gameId) || GAMES[0];
  viewContainer.innerHTML = `
    <div class="view">
      <button class="btn btn-secondary" data-action="back-home">‹ Back</button>
      <div class="center" style="margin:24px 0;">
        <div style="font-size:64px;">${g.icon}</div>
        <h1 style="margin-top:12px;">${g.name}</h1>
        <p class="sub">${g.blurb}</p>
        <div class="muted">${g.players} · ${g.duration} · ${g.difficulty}</div>
      </div>
      <div class="section-card">
        <div style="font-weight:700;margin-bottom:8px;">How to play</div>
        <div class="muted">${g.howTo || 'Tap a square to place your mark. Three in a row wins.'}</div>
      </div>
      <button class="btn btn-primary btn-block" data-action="create-room">Create room</button>
      <button class="btn btn-secondary btn-block mt" data-action="back-home">Back to games</button>
    </div>`;
  bindActions();
}

function renderLobby() {
  const room = state.room;
  if (!room) return renderHome();
  const inviteUrl = `${location.origin}/r/${room.code}`;
  const isHost = room.hostId === state.playerId;
  const allReady = room.players.length >= 2 && room.players.every((p) => p.ready);

  viewContainer.innerHTML = `
    <div class="view">
      <button class="btn btn-secondary" data-action="leave-room">‹ Leave room</button>
      <h1 style="margin-top:16px;">${room.gameId === 'tic-tac-toe' ? 'Tic-tac-toe' : room.gameId}</h1>
      <p class="sub">Invite your people. Ready when you are.</p>

      <div class="section-card">
        <div class="muted" style="font-size:13px;font-weight:600;">Room code</div>
        <div class="room-code">${room.code}</div>
        <button class="btn btn-secondary btn-block" data-action="copy-link">Copy invite link</button>
      </div>

      <div class="section-card">
        <div style="font-weight:700;margin-bottom:6px;">Players (${room.players.length}/2)</div>
        ${room.players.map(playerRow).join('')}
        <div class="muted" style="font-size:13px;margin-top:8px;">
          ${room.players.length < 2 ? 'Waiting for players...' : 'Everyone\'s here!'}
        </div>
      </div>

      <button class="btn btn-secondary btn-block" data-action="toggle-ready">
        ${iAmReady() ? 'Not ready' : 'Ready'}
      </button>
      ${isHost ? `
        <button class="btn btn-primary btn-block mt" data-action="start-game" ${allReady ? '' : 'disabled'}>
          Start game
        </button>` : `
        <div class="muted center mt">Waiting for the host to start.</div>`}
    </div>`;
  bindActions();
}

function playerRow(p) {
  const readyBadge = p.ready
    ? '<span class="badge badge-ready">Ready</span>'
    : '<span class="badge badge-waiting">Not ready</span>';
  const hostBadge = p.isHost ? '<span class="badge badge-host">Host</span>' : '';
  const connBadge = p.connected ? '' : '<span class="badge badge-offline">Offline</span>';
  return `
    <div class="player-row">
      <div class="player-avatar">${escapeHtml(p.name.charAt(0).toUpperCase())}</div>
      <div class="player-name">${escapeHtml(p.name)} ${hostBadge}</div>
      ${connBadge}${readyBadge}
    </div>`;
}

function renderBoard() {
  const room = state.room;
  if (!room || !room.match) return renderLobby();
  const match = room.match;
  const board = match.state.board;
  const myTurn = match.state.turn === state.myMark && match.status === 'in_progress';

  document.body.classList.add('locked');

  viewContainer.innerHTML = `
    <div class="view game-view">
      <div class="game-header">
        <button class="lock-exit" data-action="exit-lock">‹ Exit</button>
        <div class="turn-label">${turnLabel(match, room)}</div>
        <div class="lock-exit" style="visibility:hidden;">‹</div>
      </div>
      <div class="board-wrap">
        <div class="board">
          ${board.map((cell, i) => `
            <button class="cell ${cell === 'X' ? 'x' : cell === 'O' ? 'o' : ''} ${match.state.lastMove === i ? 'last' : ''}"
              data-action="move" data-index="${i}" ${cell || !myTurn ? 'disabled' : ''}>${cell || ''}</button>`).join('')}
        </div>
      </div>
      ${match.status === 'completed' ? resultOverlay(match, room) : ''}
    </div>`;
  bindActions();
}

function turnLabel(match, room) {
  if (match.status === 'completed') return 'Game over';
  const whose = match.state.turn === state.myMark ? 'Your move' : 'Their turn';
  const name = opponentName(room);
  return match.state.turn === state.myMark ? `${whose} — ${name} is waiting` : `${whose} — ${name} is thinking`;
}

function opponentName(room) {
  return room.players.find((p) => p.id !== state.playerId)?.name || 'Opponent';
}

function resultOverlay(match, room) {
  const r = match.result;
  let emoji, title;
  if (r.outcome === 'draw') {
    emoji = '🤝'; title = 'Too evenly matched!';
  } else if (r.winner === state.myMark) {
    emoji = '🏆'; title = 'You take the win!';
  } else {
    emoji = '💪'; title = 'Close one!';
  }
  const rematchBtn = `
    <button class="btn btn-primary" data-action="rematch">${iAmReady() ? 'Waiting for opponent...' : 'Rematch'}</button>
    <button class="btn btn-secondary" data-action="share-result">Share result</button>
    <button class="btn btn-secondary" data-action="exit-lock">Back to lobby</button>`;
  return `
    <div class="result-overlay">
      <div class="result-emoji">${emoji}</div>
      <h2>${title}</h2>
      <div class="muted">${r.outcome === 'draw' ? 'Nobody takes this one.' : r.winner === state.myMark ? 'Another one for the record.' : 'Ready to turn it around?'}</div>
      <div class="result-actions">${rematchBtn}</div>
    </div>`;
}

function renderPlaceholder(title, msg) {
  viewContainer.innerHTML = `
    <div class="view center" style="padding-top:40px;">
      <div style="font-size:56px;">🚧</div>
      <h1>${title}</h1>
      <p class="sub">${msg}</p>
      <button class="btn btn-primary" data-action="back-home">Back to home</button>
    </div>`;
  bindActions();
}

// --- Actions ---
function bindActions() {
  viewContainer.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => handleAction(btn.dataset.action, btn));
  });
}

async function handleAction(action, btn) {
  switch (action) {
    case 'back-home': setView('home'); break;
    case 'play-game': setView('play'); break;
    case 'open-game':
      state.gameId = btn.dataset.game;
      setView('game');
      break;
    case 'create-room': await createRoom(); break;
    case 'join-room': await joinRoomByCode(); break;
    case 'copy-link': await copyInviteLink(); break;
    case 'toggle-ready': toggleReady(); break;
    case 'start-game': sendWs('start', {}); break;
    case 'move': sendMove(btn.dataset.index); break;
    case 'rematch': sendWs('rematch', {}); break;
    case 'share-result': shareResult(); break;
    case 'exit-lock': exitLock(); break;
    case 'leave-room': leaveRoom(); break;
  }
}

async function createRoom() {
  try {
    const name = promptGuestName();
    const data = await api('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ gameId: state.gameId || 'tic-tac-toe', mode: 'classic', hostName: name }),
    });
    state.room = data.room;
    state.playerId = data.room.players[0].id;
    state.myMark = 'X';
    connectWs();
    setView('lobby');
  } catch (e) {
    toast(e.message);
  }
}

async function joinRoomByCode() {
  const code = document.getElementById('join-code')?.value.trim().toUpperCase();
  if (!code) return toast('Enter a room code.');
  await joinRoom(code);
}

async function joinRoom(code) {
  try {
    const name = promptGuestName();
    const data = await api(`/api/rooms/${code}/join`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
    state.room = data.room;
    state.playerId = data.playerId;
    state.myMark = 'O';
    connectWs();
    setView('lobby');
  } catch (e) {
    toast(e.message);
  }
}

function promptGuestName() {
  const existing = localStorage.getItem('arcade_name');
  const name = prompt('What should we call you?', existing || '');
  const clean = (name || '').trim().slice(0, 24);
  if (clean) localStorage.setItem('arcade_name', clean);
  return clean || 'Player';
}

async function copyInviteLink() {
  const url = `${location.origin}/r/${state.room.code}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('Invite link copied!');
  } catch {
    prompt('Copy this link:', url);
  }
}

function toggleReady() {
  sendWs('ready', { ready: !iAmReady() });
}

function iAmReady() {
  return state.room?.players?.find((p) => p.id === state.playerId)?.ready;
}

function sendMove(index) {
  sendWs('move', { action: Number(index) });
}

function exitLock() {
  document.body.classList.remove('locked');
  setView('lobby');
}

function leaveRoom() {
  sendWs('leave', {});
  document.body.classList.remove('locked');
  state.room = null;
  state.playerId = null;
  if (state.ws) { state.ws.close(); state.ws = null; }
  setView('home');
}

function shareResult() {
  const text = `I just played Tic-tac-toe on Arcade. Think you can beat me?`;
  if (navigator.share) {
    navigator.share({ title: 'Arcade', text }).catch(() => {});
  } else {
    prompt('Share this:', text);
  }
}

// --- WebSocket ---
function connectWs() {
  if (state.ws) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}`);
  state.ws = ws;

  ws.onopen = () => {
    state.connected = true;
    sendWs('join', { roomCode: state.room.code, playerId: state.playerId });
  };
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    handleWsMessage(msg);
  };
  ws.onclose = () => {
    state.connected = false;
    state.ws = null;
    if (state.room) {
      // Try to reconnect.
      setTimeout(connectWs, 1500);
    }
  };
}

function sendWs(type, payload = {}) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify({ type, payload }));
  }
}

function handleWsMessage(msg) {
  switch (msg.type) {
    case 'room':
      state.room = msg;
      if (state.view === 'lobby') renderLobby();
      else if (state.view === 'board') renderBoard();
      break;
    case 'error':
      toast(msg.message);
      break;
    case 'joined':
      state.room = msg.snapshot;
      break;
  }
}

// --- Deep link handling: /r/{code} ---
async function handleDeepLink() {
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{4,8})$/);
  if (m) {
    const code = m[1].toUpperCase();
    try {
      const data = await api(`/api/rooms/${code}`);
      state.room = data.room;
      // If this is a fresh join (not host), ask for name and join.
      if (!state.playerId) {
        await joinRoom(code);
      } else {
        connectWs();
        setView('lobby');
      }
      return;
    } catch (e) {
      toast(e.message);
      setView('home');
    }
  }
}

// --- Init ---
bottomNav.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

handleDeepLink().finally(() => {
  if (!state.room) setView('home');
});