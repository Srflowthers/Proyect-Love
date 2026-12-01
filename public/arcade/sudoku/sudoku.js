/* ═══════════════════════════════════════════════════════════════
   SUDOKU DE A DOS 💞 — Solo, Cooperativo en Pareja y 1v1 Duelo
   Lógica de Alto Rendimiento (60 FPS) + Sincronización WebSocket
   ═══════════════════════════════════════════════════════════════ */

/* ─────────────────────────────────────────────────────────────
   A) ESTADO DEL JUEGO Y PARÁMETROS DE MODO
   ───────────────────────────────────────────────────────────── */
let N,            // tamaño del tablero (6, 9 o 12)
    BR, BC,       // alto y ancho de cada caja
    sol,          // solución completa
    grid,         // estado actual del tablero (0 = vacía)
    given,        // true en casillas dadas
    owner,        // quién puso cada número (-1 nadie, 0 J1, 1 J2)
    turn = 0,     // turno / asiento activo
    score = [0, 0], // puntajes / casillas resueltas
    sel = -1,     // casilla seleccionada (-1 = ninguna)
    errs = 0,     // errores cometidos
    over = false, // true cuando termina la partida
    hintsLeft = 3, // pistas disponibles
    hc = -1,      // casilla con pista activa
    hu = [],      // casillas que ya fueron pista
    totalToFill = 0;

let peerMask = null; // Matriz precalculada de pares O(1)
let sudokuStartTime = Date.now();

const $ = id => document.getElementById(id);

const urlParams = new URLSearchParams(window.location.search);
const rawModeParam = (urlParams.get('mode') || 'solo').toLowerCase();
const PLAY_MODE = (rawModeParam === 'coop' || rawModeParam === 'versus') ? rawModeParam : 'solo';

const NET = {
  enabled: PLAY_MODE === 'coop' || PLAY_MODE === 'versus',
  mode: PLAY_MODE,
  joining: urlParams.get('join') === '1',
  forceNew: urlParams.get('force') === '1',
  roomId: urlParams.get('room') || (`couple_${PLAY_MODE === 'versus' ? '1v1' : 'coop'}_${urlParams.get('coupleId') || 'default'}`),
  uid: urlParams.get('auth') || ('u_' + Math.random().toString(36).slice(2, 7)),
  name: urlParams.get('name') || 'Tú',
  partnerName: urlParams.get('partnerName') || 'Tu Pareja',
  ws: null,
  pingTimer: null,
  reconnectTimer: null,
  closedByUser: false,
  seat: 0,
  players: [],
  sessionMatchId: null,
  pendingInit: null,
  versusStarted: false,
  partnerFocusCell: -1,
  partnerProgress: 0,
  myProgress: 0
};

/* ─────────────────────────────────────────────────────────────
   B) SONIDO Y EFECTOS (Ligeros y sin sobrecarga)
   ───────────────────────────────────────────────────────────── */
let snd = true, AC,
    PI = 0, PK = 0;

function tone(f, d = 0.12, t = 'sine', v = 0.08, dl = 0) {
  if (!snd) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator();
    const g = AC.createGain();
    const T = AC.currentTime + dl;
    o.type = t;
    o.frequency.value = f;
    g.gain.setValueAtTime(v, T);
    g.gain.exponentialRampToValueAtTime(0.0001, T + d);
    o.connect(g);
    g.connect(AC.destination);
    o.start(T);
    o.stop(T + d);
  } catch (e) {}
}

const sfx = {
  ok() { tone(660); tone(880, 0.15, 'sine', 0.08, 0.08); },
  bad() { tone(180, 0.25, 'sawtooth', 0.06); },
  tap() { tone(420, 0.04, 'triangle', 0.04); },
  hint() { tone(780); tone(990, 0.1, 'sine', 0.08, 0.1); tone(1320, 0.18, 'sine', 0.08, 0.2); },
  line() { tone(988, 0.08); tone(1318, 0.12, 'sine', 0.08, 0.07); },
  start() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'sine', 0.07, i * 0.07)); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, 'sine', 0.09, i * 0.12)); }
};

function burst(x, y, em, n = 8) {
  for (let i = 0; i < n; i++) {
    const e = document.createElement('div');
    e.className = 'pt';
    e.textContent = em[i % em.length];
    e.style.left = x + 'px';
    e.style.top = y + 'px';
    document.body.appendChild(e);
    const a = Math.random() * 6.28;
    const r = 35 + Math.random() * 60;
    const an = e.animate([
      { transform: 'translate(-50%,-50%) scale(.5)', opacity: 1 },
      {
        transform: `translate(calc(-50% + ${Math.cos(a) * r}px),calc(-50% + ${Math.sin(a) * r - 25}px)) scale(${1 + Math.random() * 0.5}) rotate(${Math.random() * 90 - 45}deg)`,
        opacity: 0
      }
    ], {
      duration: 600 + Math.random() * 300,
      easing: 'cubic-bezier(.2,.8,.3,1)'
    });
    an.onfinish = () => e.remove();
  }
}

function rain() {
  for (let i = 0; i < 40; i++) {
    setTimeout(() => {
      const e = document.createElement('div');
      e.className = 'pt';
      e.textContent = ['💖', '✨', '🎉', '💜', '💗', '⭐'][i % 6];
      e.style.left = Math.random() * 100 + 'vw';
      e.style.top = '-25px';
      e.style.fontSize = 16 + Math.random() * 14 + 'px';
      document.body.appendChild(e);
      const an = e.animate([
        { transform: 'translateY(0) rotate(0)' },
        { transform: `translateY(${innerHeight + 40}px) rotate(${Math.random() * 540 - 270}deg)` }
      ], {
        duration: 2000 + Math.random() * 1200,
        easing: 'ease-in'
      });
      an.onfinish = () => e.remove();
    }, i * 50);
  }
}

const cc = i => {
  const b = $('board');
  if (!b || !b.children[i]) return [window.innerWidth / 2, window.innerHeight / 2];
  const r = b.children[i].getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};

function units(i) {
  const r = (i / N) | 0;
  const c = i % N;
  const u = [[], [], []];
  for (let k = 0; k < N; k++) {
    u[0].push(r * N + k);
    u[1].push(k * N + c);
  }
  const r0 = r - (r % BR);
  const c0 = c - (c % BC);
  for (let a = 0; a < BR; a++) {
    for (let b = 0; b < BC; b++) {
      u[2].push((r0 + a) * N + c0 + b);
    }
  }
  return u;
}

function celebrate(i) {
  let any = false;
  for (const u of units(i)) {
    if (u.every(k => grid[k])) {
      any = true;
      u.forEach((k, j) => {
        const e = $('board').children[k];
        if (!e) return;
        setTimeout(() => {
          e.classList.remove('wave');
          void e.offsetWidth;
          e.classList.add('wave');
        }, j * 40);
      });
    }
  }
  if (any) {
    sfx.line();
    const [x, y] = cc(i);
    burst(x, y, ['✨', '💫', '⭐'], 10);
  }
}

function bump(w) {
  const s = $(w ? 'sb' : 'sa');
  if (!s) return;
  s.classList.remove('bump');
  void s.offsetWidth;
  s.classList.add('bump');
}

function after(who) {
  const e = $('board').children[PI];
  if (!e) return;
  if (PK) {
    e.classList.add('pop');
    const [x, y] = cc(PI);
    burst(x, y, who ? ['💜', '✨'] : ['💗', '✨'], 8);
    sfx.ok();
    bump(who);
    celebrate(PI);
  } else {
    e.classList.add('bad');
    const b = $('board');
    b.classList.remove('err');
    void b.offsetWidth;
    b.classList.add('err');
    sfx.bad();
    if (navigator.vibrate) navigator.vibrate(80);
    const [x, y] = cc(PI);
    burst(x, y, ['💔'], 4);
  }
}

/* ─────────────────────────────────────────────────────────────
   C) GENERACIÓN DE TABLEROS
   ───────────────────────────────────────────────────────────── */
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function ok(g, i, v) {
  const r = (i / N) | 0;
  const c = i % N;
  for (let k = 0; k < N; k++) {
    if (g[r * N + k] === v || g[k * N + c] === v) return false;
  }
  const r0 = r - (r % BR);
  const c0 = c - (c % BC);
  for (let a = 0; a < BR; a++) {
    for (let b = 0; b < BC; b++) {
      if (g[(r0 + a) * N + c0 + b] === v) return false;
    }
  }
  return true;
}

function fill(g) {
  const i = g.indexOf(0);
  if (i < 0) return true;
  for (const v of shuffle([...Array(N).keys()].map(x => x + 1))) {
    if (ok(g, i, v)) {
      g[i] = v;
      if (fill(g)) return true;
      g[i] = 0;
    }
  }
  return false;
}

let nodes = 0, NL = 30000;
function count(g, lim) {
  if (++nodes > NL) return lim;
  let best = -1, bc = 99, bo = null;
  for (let i = 0; i < g.length; i++) {
    if (!g[i]) {
      const o = [];
      for (let v = 1; v <= N; v++) {
        if (ok(g, i, v)) o.push(v);
      }
      if (o.length < bc) {
        bc = o.length;
        best = i;
        bo = o;
        if (bc <= 1) break;
      }
    }
  }
  if (best < 0) return 1;
  let n = 0;
  for (const v of bo) {
    g[best] = v;
    n += count(g, lim - n);
    g[best] = 0;
    if (n >= lim) break;
  }
  return n;
}

function pat() {
  const rs = [], cs = [];
  for (const b of shuffle([...Array(N / BR).keys()])) {
    for (const r of shuffle([...Array(BR).keys()])) rs.push(b * BR + r);
  }
  for (const s of shuffle([...Array(N / BC).keys()])) {
    for (const c of shuffle([...Array(BC).keys()])) cs.push(s * BC + c);
  }
  const nums = shuffle([...Array(N).keys()].map(x => x + 1));
  const g = [];
  for (const r of rs) {
    for (const c of cs) {
      g.push(nums[(BC * (r % BR) + ((r / BR) | 0) + c) % N]);
    }
  }
  return g;
}

function generatePuzzleBoard(sizeVal, diffVal) {
  N = sizeVal;
  BR = N === 6 ? 2 : 3;
  BC = N === 12 ? 4 : 3;
  NL = N === 12 ? 500 : N === 9 ? 8000 : 30000;

  let generatedSol;
  if (N === 12) {
    generatedSol = pat();
  } else {
    generatedSol = Array(N * N).fill(0);
    fill(generatedSol);
  }

  const generatedGrid = generatedSol.slice();
  const target = Math.round(N * N * (N === 12 ? [0.4, 0.5, 0.58] : [0.45, 0.55, 0.65])[diffVal]);
  let removed = 0, fails = 0;
  for (const i of shuffle([...generatedGrid.keys()])) {
    if (removed >= target) break;
    const t = generatedGrid[i];
    generatedGrid[i] = 0;
    nodes = 0;
    if (count(generatedGrid.slice(), 2) === 1) {
      removed++;
    } else {
      generatedGrid[i] = t;
      if (++fails > 40) break;
    }
  }

  return { sol: generatedSol, grid: generatedGrid };
}

/* ─────────────────────────────────────────────────────────────
   D) MOTOR EN TIEMPO REAL (COOPERATIVO Y 1v1 DUELO)
   ───────────────────────────────────────────────────────────── */
function getSudokuWsUrl() {
  const rawBackend = urlParams.get('backendUrl') || (
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? 'http://localhost:8787'
      : window.location.origin
  );
  const clean = rawBackend.replace(/\/+$/, '');
  const wsBase = clean.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
  return `${wsBase}/api/sudoku/ws?room=${encodeURIComponent(NET.roomId)}&uid=${encodeURIComponent(NET.uid)}&name=${encodeURIComponent(NET.name)}`;
}

function netSend(payload) {
  if (!NET.enabled || !NET.ws || NET.ws.readyState !== WebSocket.OPEN) return false;
  try {
    NET.ws.send(JSON.stringify(payload));
    return true;
  } catch (_) {
    return false;
  }
}

function getPartnerPlayer() {
  return (NET.players || []).find(p => p.uid !== NET.uid) || null;
}

function updateLiveHeaderUI() {
  const pill = $('sdkLivePill');
  const txt = $('sdkLiveTxt');
  const pb = $('pb');
  const vsBars = $('vsBars');
  const na = $('na');
  const nb = $('nb');

  if (!NET.enabled) {
    // Modo SOLO: mostrar solo al jugador actual
    if (pill) pill.hidden = true;
    if (vsBars) vsBars.hidden = true;
    if (pb) pb.style.display = 'none';
    if (na) {
      na.value = NET.name;
      na.readOnly = false;
    }
    return;
  }

  if (pb) pb.style.display = 'flex';
  if (vsBars) vsBars.hidden = NET.mode !== 'versus';

  const partner = getPartnerPlayer();
  const partnerDisplayName = partner?.name || NET.partnerName;

  if (na) {
    na.value = NET.seat === 0 ? NET.name : partnerDisplayName;
    na.readOnly = true;
  }
  if (nb) {
    nb.value = NET.seat === 1 ? NET.name : partnerDisplayName;
    nb.readOnly = true;
  }

  if (pill && txt) {
    pill.hidden = false;
    pill.classList.toggle('versus', NET.mode === 'versus');
    if (partner) {
      pill.classList.add('online');
      txt.textContent = NET.mode === 'versus'
        ? `1v1 vs ${partner.name} · En vivo`
        : `Con ${partner.name} · En vivo`;
    } else if (NET.ws && NET.ws.readyState === WebSocket.OPEN) {
      pill.classList.remove('online');
      txt.textContent = `Esperando a ${NET.partnerName}...`;
    } else {
      pill.classList.remove('online');
      txt.textContent = 'Conectando sala...';
    }
  }

  // En 1v1 Duelo, actualizar barras de progreso
  if (NET.mode === 'versus') {
    const total = Math.max(1, totalToFill);
    const p0Val = NET.seat === 0 ? NET.myProgress : NET.partnerProgress;
    const p1Val = NET.seat === 1 ? NET.myProgress : NET.partnerProgress;
    score = [p0Val, p1Val];
    const fillA = $('vsFillA');
    const fillB = $('vsFillB');
    if (fillA) fillA.style.width = Math.min(100, (p0Val / total) * 100) + '%';
    if (fillB) fillB.style.width = Math.min(100, (p1Val / total) * 100) + '%';
  }
}

function updateVersusWaitOverlay() {
  const overlay = $('vsWaitOverlay');
  if (!overlay) return;
  if (NET.mode !== 'versus') {
    overlay.hidden = true;
    return;
  }
  const waiting = !NET.versusStarted && !over;
  overlay.hidden = !waiting;
  const titleEl = $('vsWaitTitle');
  const descEl = $('vsWaitDesc');
  if (titleEl) titleEl.textContent = `Duelo 1v1 (${N}×${N}) ⚔️`;
  if (descEl) {
    descEl.textContent = `Esperando a ${NET.partnerName}... Ya le aparece el aviso En Vivo en el Catálogo de Juegos para unirse con 1 clic.`;
  }
}

function syncCoopScoresFromServer(serverScores) {
  if (!serverScores) return;
  let s0 = 0, s1 = 0;
  Object.values(serverScores).forEach(entry => {
    if (!entry) return;
    if (entry.seat === 0) s0 = entry.count || 0;
    else s1 = entry.count || 0;
  });
  score = [s0, s1];
}

function applyRemoteSession(session) {
  if (!session) return;
  NET.sessionMatchId = session.matchId;
  NET.mode = session.mode === 'versus' ? 'versus' : 'coop';
  N = session.size || 9;
  BR = N === 6 ? 2 : 3;
  BC = N === 12 ? 4 : 3;
  $('size').value = String(N);
  $('diff').value = String(session.diff ?? (N === 6 ? 0 : N === 12 ? 2 : 1));

  sol = session.sol.slice();
  given = session.initialGrid.map(v => v > 0);
  totalToFill = session.totalToFill || given.filter(g => !g).length;

  if (NET.mode === 'coop') {
    grid = session.grid.slice();
    owner = Array.isArray(session.owner) ? session.owner.slice() : Array(N * N).fill(-1);
    hintsLeft = typeof session.hintsLeft === 'number' ? session.hintsLeft : 3;
    syncCoopScoresFromServer(session.scores);
  } else {
    grid = session.initialGrid.slice();
    owner = Array(N * N).fill(-1);
    hintsLeft = 2; // 2 pistas individuales en 1v1 Duelo
    NET.myProgress = 0;
    const partner = getPartnerPlayer();
    NET.partnerProgress = partner?.progress || 0;
    NET.versusStarted = Boolean(session.started);
  }

  sel = -1;
  hc = -1;
  hu = [];
  errs = 0;
  over = Boolean(session.done);
  NET.partnerFocusCell = -1;
  sudokuStartTime = session.startedAt || Date.now();

  const winModal = $('win-modal');
  if (winModal && !over) winModal.style.display = 'none';

  build();
  updateLiveHeaderUI();
  updateVersusWaitOverlay();
  render();

  if (NET.mode === 'coop') {
    say('💞 Cooperativo en vivo: ¡completen el tablero juntos!');
  } else if (NET.versusStarted) {
    say('⚔️ ¡Duelo 1v1 en curso! Gana quien termine primero.');
  } else {
    say(`⏳ Esperando a ${NET.partnerName} para iniciar el 1v1...`);
  }
}

function handleNetMessage(msg) {
  if (!msg || !msg.t) return;
  if (msg.t === 'pong') return;

  if (msg.t === 'room_full') {
    say('⚠️ Esta sala ya tiene 2 jugadores.');
    return;
  }

  if (msg.t === 'welcome') {
    NET.seat = msg.seat === 1 ? 1 : 0;
    NET.players = msg.players || [];
    updateLiveHeaderUI();

    if (msg.session && !msg.session.done && !NET.forceNew) {
      applyRemoteSession(msg.session);
      NET.pendingInit = null;
      return;
    }

    if (NET.joining && !msg.session) {
      say('⚠️ La sala ya cerró. Creando un tablero nuevo...');
      NET.joining = false;
      newGame({ forceReset: true });
      return;
    }

    if (NET.pendingInit) {
      netSend(NET.pendingInit);
      NET.pendingInit = null;
    }
    return;
  }

  if (msg.t === 'room_state' && msg.session) {
    if (msg.players) NET.players = msg.players;
    applyRemoteSession(msg.session);
    return;
  }

  if (msg.t === 'player_joined') {
    NET.players = msg.players || NET.players;
    updateLiveHeaderUI();
    if (msg.uid !== NET.uid) {
      sfx.line();
      say(`💕 ¡${msg.name || NET.partnerName} se unió a la partida!`);
    }
    return;
  }

  if (msg.t === 'versus_start') {
    NET.players = msg.players || NET.players;
    NET.versusStarted = true;
    sudokuStartTime = msg.startedAt || Date.now();
    updateLiveHeaderUI();
    updateVersusWaitOverlay();
    sfx.start();
    say('⚔️ ¡DUELO INICIADO! Completa tu tablero antes que tu pareja.');
    render();
    return;
  }

  if (msg.t === 'player_left') {
    NET.players = msg.players || [];
    NET.partnerFocusCell = -1;
    updateLiveHeaderUI();

    if (msg.versusAborted && NET.mode === 'versus' && !over) {
      over = true;
      render();
      showFinishModal({
        title: 'Duelo finalizado',
        desc: `${msg.name || NET.partnerName} salió del duelo 1v1. En salas privadas de pareja solo se otorgan LP y monedas al terminar la partida completa.`,
        rewardText: 'Sin recompensa por abandono',
        noReward: true
      });
      return;
    }

    if (msg.uid !== NET.uid) {
      say(`${msg.name || NET.partnerName} salió de la sala (puedes seguir o esperar que regrese).`);
    }
    render();
    return;
  }

  if (msg.t === 'partner_focus') {
    if (msg.uid === NET.uid || NET.mode !== 'coop') return;
    NET.partnerFocusCell = typeof msg.cellIndex === 'number' ? msg.cellIndex : -1;
    render();
    return;
  }

  if (msg.t === 'coop_move') {
    if (NET.mode !== 'coop') return;
    const idx = msg.cellIndex;
    const whoSeat = msg.bySeat === 1 ? 1 : 0;
    const isMe = msg.byUid === NET.uid;

    if (msg.correct) {
      PI = idx;
      PK = 1;
      if (idx === hc) hc = -1;
      grid[idx] = msg.val;
      owner[idx] = whoSeat;
      if (sel === idx) sel = -1;
      if (NET.partnerFocusCell === idx && !isMe) NET.partnerFocusCell = -1;
      syncCoopScoresFromServer(msg.scores);
      render();
      after(whoSeat);

      if (msg.done && !over) {
        finishCoop(msg.elapsedMs);
      } else {
        say(isMe ? `✅ ¡Bien hecho! Sigan armándolo juntos.` : `💜 ${msg.byName} puso el ${msg.val}`);
      }
    } else {
      if (isMe) {
        PI = idx;
        PK = 0;
        errs++;
        say(`❌ Ese número no va ahí, intenta otro`);
        render();
        after(whoSeat);
      }
    }
    return;
  }

  if (msg.t === 'coop_hint') {
    if (NET.mode !== 'coop') return;
    hintsLeft = typeof msg.hintsLeft === 'number' ? msg.hintsLeft : Math.max(0, hintsLeft - 1);
    hc = msg.cellIndex;
    if (!hu.includes(hc)) hu.push(hc);
    if (msg.byUid === NET.uid) sel = hc;
    render();
    sfx.hint();
    const [x, y] = cc(hc);
    burst(x, y, ['💡', '✨'], 6);
    say(`💡 Pista (${msg.byName}): ahí va el ${msg.val}`);
    return;
  }

  if (msg.t === 'partner_progress') {
    if (msg.uid === NET.uid || NET.mode !== 'versus') return;
    NET.partnerProgress = msg.filled || 0;
    if (msg.players) NET.players = msg.players;
    updateLiveHeaderUI();
    render();
    return;
  }

  if (msg.t === 'versus_complete') {
    if (NET.mode !== 'versus' || over) return;
    if (msg.players) NET.players = msg.players;
    const iWon = msg.winnerUid === NET.uid;
    finishVersus(iWon, msg.winnerName, msg.elapsedMs);
  }
}

function connectNetSocket() {
  if (!NET.enabled || NET.closedByUser) return;
  if (NET.ws && (NET.ws.readyState === WebSocket.OPEN || NET.ws.readyState === WebSocket.CONNECTING)) return;

  updateLiveHeaderUI();
  try {
    const ws = new WebSocket(getSudokuWsUrl());
    NET.ws = ws;

    ws.onopen = () => {
      updateLiveHeaderUI();
      clearInterval(NET.pingTimer);
      NET.pingTimer = setInterval(() => netSend({ t: 'ping' }), 20000);
    };

    ws.onmessage = (ev) => {
      try {
        handleNetMessage(JSON.parse(ev.data));
      } catch (_) {}
    };

    ws.onclose = () => {
      clearInterval(NET.pingTimer);
      NET.ws = null;
      NET.partnerFocusCell = -1;
      updateLiveHeaderUI();
      if (!NET.closedByUser && NET.enabled) {
        clearTimeout(NET.reconnectTimer);
        NET.reconnectTimer = setTimeout(connectNetSocket, 2500);
      }
    };

    ws.onerror = () => {
      try { ws.close(); } catch (_) {}
    };
  } catch (_) {}
}

function disconnectNetSocket() {
  NET.closedByUser = true;
  clearInterval(NET.pingTimer);
  clearTimeout(NET.reconnectTimer);
  if (NET.ws) {
    try { NET.ws.close(1000, 'USER_EXIT'); } catch (_) {}
    NET.ws = null;
  }
}

/* ─────────────────────────────────────────────────────────────
   E) INICIO DE PARTIDA (SOLO / COOP / 1v1 DUELO)
   ───────────────────────────────────────────────────────────── */
function newGame(opts = {}) {
  sudokuStartTime = Date.now();
  const sizeVal = +$('size').value;
  const diffVal = +$('diff').value;
  const generated = generatePuzzleBoard(sizeVal, diffVal);

  sol = generated.sol;
  grid = generated.grid;
  given = grid.map(v => v > 0);
  owner = Array(N * N).fill(-1);
  totalToFill = given.filter(g => !g).length;
  turn = 0;
  score = [0, 0];
  sel = -1;
  errs = 0;
  over = false;
  hintsLeft = NET.mode === 'versus' ? 2 : 3;
  hc = -1;
  hu = [];
  NET.myProgress = 0;
  NET.partnerProgress = 0;
  NET.partnerFocusCell = -1;

  const winModal = $('win-modal');
  if (winModal) winModal.style.display = 'none';

  build();
  updateLiveHeaderUI();
  updateVersusWaitOverlay();
  render();

  if (NET.enabled && !opts.fromRemote) {
    const payload = {
      t: 'init_room',
      force: Boolean(NET.forceNew || opts.forceReset),
      mode: NET.mode,
      size: N,
      sol,
      grid
    };
    NET.forceNew = false;
    if (!netSend(payload)) {
      NET.pendingInit = payload;
      connectNetSocket();
    }
    if (NET.mode === 'coop') {
      say('💞 Modo Cooperativo: ¡resuelvan el tablero juntos!');
    } else {
      say(`⚔️ Esperando a ${NET.partnerName} para iniciar el duelo 1v1...`);
    }
  } else {
    say(`🧩 Modo Solo · Completa las ${totalToFill} casillas`);
  }
}

/* ─────────────────────────────────────────────────────────────
   F) INTERFAZ OPTIMIZADA (60 FPS)
   ───────────────────────────────────────────────────────────── */
const nameOf = t => $(t ? 'nb' : 'na').value || ('Jugador ' + (t + 1));

function say(t) {
  const m = $('msg');
  if (m) m.textContent = t;
}

function build() {
  const b = $('board');
  const total = N * N;
  b.innerHTML = '';
  b.classList.toggle('big', N === 12);
  b.setAttribute('data-n', N);
  b.style.gridTemplateColumns = `repeat(${N}, 1fr)`;
  b.style.gridTemplateRows = `repeat(${N}, 1fr)`;

  peerMask = new Array(total);
  for (let i = 0; i < total; i++) {
    peerMask[i] = new Uint8Array(total);
    const r = (i / N) | 0;
    const c = i % N;
    const r0 = r - (r % BR);
    const c0 = c - (c % BC);
    for (let j = 0; j < total; j++) {
      if (i === j) continue;
      const jr = (j / N) | 0;
      const jc = j % N;
      if (r === jr || c === jc || (jr >= r0 && jr < r0 + BR && jc >= c0 && jc < c0 + BC)) {
        peerMask[i][j] = 1;
      }
    }
  }

  const frag = document.createDocumentFragment();
  for (let i = 0; i < total; i++) {
    const e = document.createElement('button');
    e.className = 'c';
    e.dataset.i = i;
    const r = (i / N) | 0;
    const c = i % N;
    if (c % BC === BC - 1 && c < N - 1) e.style.borderRight = '3px solid rgba(255,255,255,0.45)';
    if (r % BR === BR - 1 && r < N - 1) e.style.borderBottom = '3px solid rgba(255,255,255,0.45)';
    e.onclick = () => pick(i);
    frag.appendChild(e);
  }
  b.appendChild(frag);

  const p = $('pad');
  p.innerHTML = '';
  p.style.gridTemplateColumns = `repeat(${N === 12 ? 6 : N}, 1fr)`;
  const padFrag = document.createDocumentFragment();
  for (let v = 1; v <= N; v++) {
    const e = document.createElement('button');
    e.textContent = v;
    e.dataset.v = v;
    e.onclick = () => place(v);
    padFrag.appendChild(e);
  }
  p.appendChild(padFrag);
}

function render() {
  const boardEl = $('board');
  if (!boardEl || !grid) return;
  const cs = boardEl.children;
  const total = N * N;
  const selRow = (sel >= 0 && peerMask) ? peerMask[sel] : null;
  const selVal = sel >= 0 ? grid[sel] : 0;
  const partner = getPartnerPlayer();
  const partnerLabel = partner?.name || NET.partnerName;

  const counts = new Uint8Array(N + 1);

  for (let i = 0; i < total; i++) {
    const val = grid[i];
    if (val) counts[val]++;

    const e = cs[i];
    if (!e) continue;
    const nextTxt = val ? String(val) : (i === hc ? String(sol[i]) : '');
    if (e.textContent !== nextTxt) {
      e.textContent = nextTxt;
    }

    const isPeer = selRow ? (selRow[i] === 1) : false;
    const isHl = selVal > 0 && i !== sel && val === selVal;
    const isPartnerSel = NET.mode === 'coop' && i === NET.partnerFocusCell && !grid[i];

    const nextClass = 'c' +
      (given[i] ? ' g' : '') +
      (owner[i] >= 0 ? ' p' + (owner[i] + 1) : '') +
      (i === sel ? ' sel' : '') +
      (isPartnerSel ? ' partner-sel' : '') +
      (i === hc ? ' hint' : '') +
      (isPeer ? ' peer' : '') +
      (isHl ? ' hl' : '');

    if (e.className !== nextClass) {
      e.className = nextClass;
    }
    if (isPartnerSel) {
      e.setAttribute('data-partner-name', partnerLabel);
    } else if (e.hasAttribute('data-partner-name')) {
      e.removeAttribute('data-partner-name');
    }
  }

  const padButtons = $('pad').children;
  for (let k = 0; k < padButtons.length; k++) {
    const b = padButtons[k];
    const v = +b.dataset.v;
    b.classList.toggle('done', counts[v] === N);
  }

  const maxHints = NET.mode === 'versus' ? 2 : 3;
  const hintLabel = hintsLeft ? `Pista (${hintsLeft} de ${maxHints})` : 'Pistas agotadas';
  const hintBtn = $('hint');
  if (hintBtn) {
    const lbl = hintBtn.querySelector('.hint-label');
    if (lbl) lbl.textContent = hintLabel;
    hintBtn.disabled = !hintsLeft || over || (NET.mode === 'versus' && !NET.versusStarted);
  }

  if (!NET.enabled) {
    $('sa').textContent = `${score[0]}/${totalToFill}`;
    $('pa').classList.add('on');
    $('pb').classList.remove('on');
  } else if (NET.mode === 'versus') {
    $('sa').textContent = `${score[0]}/${totalToFill}`;
    $('sb').textContent = `${score[1]}/${totalToFill}`;
    $('pa').classList.toggle('on', NET.seat === 0);
    $('pb').classList.toggle('on', NET.seat === 1);
  } else {
    $('sa').textContent = score[0];
    $('sb').textContent = score[1];
    $('pa').classList.add('on');
    $('pb').classList.toggle('on', Boolean(getPartnerPlayer()));
  }
}

/* ─────────────────────────────────────────────────────────────
   G) JUGADAS
   ───────────────────────────────────────────────────────────── */
function pick(i) {
  if (over || given[i] || grid[i]) return;
  if (NET.mode === 'versus' && !NET.versusStarted) return;
  sel = i;
  sfx.tap();
  render();
  if (NET.mode === 'coop') {
    netSend({ t: 'focus_cell', cellIndex: i });
  }
}

function place(v) {
  if (over) return;
  if (NET.mode === 'versus' && !NET.versusStarted) return;
  if (sel < 0 || grid[sel]) {
    say('👆 Primero toca una casilla vacía');
    return;
  }

  // MODO COOPERATIVO: enviar jugada al servidor autoritativo
  if (NET.mode === 'coop') {
    const idx = sel;
    if (!netSend({ t: 'place_coop', cellIndex: idx, val: v })) {
      say('⚠️ Reconectando con la sala...');
    }
    return;
  }

  // MODO SOLO o 1v1 DUELO (tablero individual)
  const mySeatVisual = NET.mode === 'versus' ? NET.seat : 0;
  if (sol[sel] === v) {
    PI = sel;
    PK = 1;
    if (sel === hc) hc = -1;
    grid[sel] = v;
    owner[sel] = mySeatVisual;

    if (NET.mode === 'versus') {
      NET.myProgress++;
      score[NET.seat] = NET.myProgress;
      updateLiveHeaderUI();
      netSend({ t: 'versus_progress', filled: NET.myProgress, errors: errs });
      if (grid.every(x => x > 0)) {
        sel = -1;
        render();
        after(mySeatVisual);
        netSend({ t: 'versus_finish', grid });
        return;
      }
      say(`⚔️ ¡Muy bien! Llevas ${NET.myProgress}/${totalToFill}`);
    } else {
      score[0]++;
      if (grid.every(x => x > 0)) {
        sel = -1;
        finishSolo();
        return;
      }
      say(`✅ ¡Excelente! ${score[0]} de ${totalToFill} casillas`);
    }
  } else {
    PI = sel;
    PK = 0;
    errs++;
    say('❌ Ese número no va ahí, intenta otro');
  }

  sel = -1;
  render();
  after(mySeatVisual);
}

/* ─────────────────────────────────────────────────────────────
   H) FINALIZACIÓN Y RECOMPENSAS
   ───────────────────────────────────────────────────────────── */
function showFinishModal({ title, desc, rewardText }) {
  const winModal = $('win-modal');
  if (!winModal) return;
  const winTitle = $('win-title');
  const winDesc = $('win-desc');
  const winReward = $('win-reward');
  const btnNextDiff = $('btn-next-diff');

  if (winTitle) winTitle.textContent = title;
  if (winDesc) winDesc.textContent = desc;
  if (winReward) winReward.textContent = rewardText;

  if (btnNextDiff) {
    if (N === 6) btnNextDiff.textContent = '⚡ Subir a 9×9 (Normal)';
    else if (N === 9) btnNextDiff.textContent = '🔥 Subir a 12×12 (Difícil)';
    else btnNextDiff.textContent = '🌟 Reiniciar en 6×6';
  }
  winModal.style.display = 'flex';
}

function finishSolo() {
  over = true;
  render();
  sfx.win();
  rain();
  const durationMs = sudokuStartTime ? (Date.now() - sudokuStartTime) : 180000;
  const { earnedCoins, lpAward } = window.enviarRecompensaSudoku ? window.enviarRecompensaSudoku({
    score: score[0],
    gridSize: N,
    durationMs,
    win: true
  }) : { earnedCoins: 6, lpAward: 20 };

  say(`🏆 ¡Sudoku completado! +${earnedCoins} monedas • +${lpAward} LP`);
  showFinishModal({
    title: '¡Sudoku Completado! 🏆',
    desc: `Resolviste las ${totalToFill} casillas (${errs} ${errs === 1 ? 'error' : 'errores'}).`,
    rewardText: `+${earnedCoins} monedas · +${lpAward} LP ✨`
  });
}

function finishCoop(elapsedMs) {
  over = true;
  render();
  sfx.win();
  rain();
  const [a, b] = score;
  const durationMs = elapsedMs || (Date.now() - sudokuStartTime) || 180000;
  const { earnedCoins, lpAward } = window.enviarRecompensaSudoku ? window.enviarRecompensaSudoku({
    score: a + b,
    gridSize: N,
    durationMs,
    win: true
  }) : { earnedCoins: 6, lpAward: 20 };

  say(`💞 ¡Completado en pareja! +${earnedCoins} monedas • +${lpAward} LP`);
  showFinishModal({
    title: '¡Completado en Pareja! 💞',
    desc: `${nameOf(0)}: ${a} casillas • ${nameOf(1)}: ${b} casillas. ¡Gran trabajo en equipo!`,
    rewardText: `+${earnedCoins} monedas · +${lpAward} LP ✨`
  });
}

function finishVersus(iWon, winnerName, elapsedMs) {
  over = true;
  render();
  if (iWon) {
    sfx.win();
    rain();
  } else {
    sfx.line();
  }
  const durationMs = elapsedMs || (Date.now() - sudokuStartTime) || 180000;
  const { earnedCoins, lpAward } = window.enviarRecompensaSudoku ? window.enviarRecompensaSudoku({
    score: NET.myProgress,
    gridSize: N,
    durationMs,
    win: iWon
  }) : { earnedCoins: iWon ? 16 : 6, lpAward: iWon ? 55 : 20 };

  say(iWon
    ? `🏆 ¡Ganaste el duelo 1v1! +${earnedCoins} monedas • +${lpAward} LP`
    : `⚔️ ${winnerName || NET.partnerName} terminó primero • +${earnedCoins} monedas`
  );
  showFinishModal({
    title: iWon ? '¡Ganaste el Duelo 1v1! 🏆' : `¡${winnerName || NET.partnerName} ganó el 1v1! ⚔️`,
    desc: `${nameOf(0)}: ${score[0]}/${totalToFill} • ${nameOf(1)}: ${score[1]}/${totalToFill}`,
    rewardText: `+${earnedCoins} monedas · +${lpAward} LP ✨`
  });
}

function handleHint() {
  if (over || !hintsLeft) return;
  if (NET.mode === 'versus' && !NET.versusStarted) return;

  let c = -1;
  if (sel >= 0 && !grid[sel] && !hu.includes(sel)) {
    c = sel;
  } else {
    let m = 99;
    for (let i = 0; i < N * N; i++) {
      if (!grid[i] && !hu.includes(i)) {
        let k = 0;
        for (let v = 1; v <= N; v++) {
          if (ok(grid, i, v)) k++;
        }
        if (k < m) {
          m = k;
          c = i;
        }
      }
    }
  }
  if (c < 0) return;

  if (NET.mode === 'coop') {
    netSend({ t: 'hint_coop', cellIndex: c });
    return;
  }

  hintsLeft--;
  hc = sel = c;
  hu.push(c);
  render();
  sfx.hint();
  const [x, y] = cc(c);
  burst(x, y, ['💡', '✨'], 6);
  say(`💡 Pista: en la casilla marcada va el ${sol[c]}`);
}

$('hint').onclick = handleHint;

const btnReplay = $('btn-replay');
if (btnReplay) {
  btnReplay.onclick = () => {
    const winModal = $('win-modal');
    if (winModal) winModal.style.display = 'none';
    newGame({ forceReset: true });
  };
}

const btnNextDiff = $('btn-next-diff');
if (btnNextDiff) {
  btnNextDiff.onclick = () => {
    const winModal = $('win-modal');
    if (winModal) winModal.style.display = 'none';
    if (N === 6) {
      $('size').value = '9';
      $('diff').value = '1';
    } else if (N === 9) {
      $('size').value = '12';
      $('diff').value = '2';
    } else {
      $('size').value = '6';
      $('diff').value = '0';
    }
    newGame({ forceReset: true });
  };
}

/* ─────────────────────────────────────────────────────────────
   I) EVENTOS E INICIALIZACIÓN
   ───────────────────────────────────────────────────────────── */
$('size').onchange = () => {
  const s = $('size').value;
  $('diff').value = s === '6' ? '0' : s === '9' ? '1' : '2';
  newGame({ forceReset: true });
};
$('diff').onchange = () => newGame({ forceReset: true });

document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key >= '1' && e.key <= '9' && +e.key <= N) {
    place(+e.key);
  }
});

const onSudokuUnload = () => disconnectNetSocket();
window.addEventListener('pagehide', onSudokuUnload);
window.addEventListener('beforeunload', onSudokuUnload);

try {
  const qSize = urlParams.get('size');
  if (qSize && ['6', '9', '12'].includes(qSize)) {
    $('size').value = qSize;
    $('diff').value = qSize === '6' ? '0' : qSize === '9' ? '1' : '2';
  }
} catch (_) {}

if (NET.enabled && NET.joining) {
  updateLiveHeaderUI();
  say('🔌 Conectando a la sala de tu pareja...');
  connectNetSocket();
} else {
  newGame();
}
