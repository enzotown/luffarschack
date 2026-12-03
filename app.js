// Luffarschack — tre i rad mot Kotten, i den pixliga skogen.
// Barnet trycker på en ruta. Kotten svarar — snällare än hon behöver.
'use strict';

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const live = document.getElementById('sr');

const COL = {
  sky1: '#a9dcc0', sky2: '#8fcfae',
  hill: '#3f7d54', hill2: '#356b47',
  trunk: '#5a3b22', leaf: '#2f6b46', leaf2: '#3d8256',
  boardBg: '#f4e9cf', boardLine: '#7c5a34', boardEdge: '#5c4022',
  berry: '#d64550', berryDark: '#a52f39', berryLeaf: '#4f8c4a',
  ink: '#2b1d12', cream: '#fdf6e6', star: '#f7c948',
  shadow: 'rgba(20,40,25,.18)'
};

let W = 0, H = 0, DPR = 1;
let lay = {};
let state = {
  board: new Array(9).fill(''),
  turn: 'child',
  mood: 'calm',
  win: null,
  stars: 0,
  msg: 'Din tur',
  locked: false,
  t: 0,
  last: -1,
  pop: [],           // {i, t, who}
  spotlight: -1
};

/* Skolappars kodsnutt: rapportera omgångar */
function skolStart() { try { window.skolappar?.event('round_start'); } catch (e) {} }
function skolKlar(pct) { try { window.skolappar?.event('round_done', Math.max(0, Math.min(100, Math.round(pct)))); } catch (e) {} }
function skolNiva(n) { try { window.skolappar?.event('level', Math.max(1, Math.min(50, Math.round(n)))); } catch (e) {} }

/* ---------------- liten pixelhjälp ---------------- */
function rect(x, y, w, h, col) { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h)); }
function px(x, y, s, col) { rect(x, y, s, s, col); }

// Ritar en pixelbild från rader av tecken. '.' = genomskinlig.
function sprite(rows, palette, x, y, s) {
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c];
      if (ch === '.') continue;
      const col = palette[ch];
      if (col) px(x + c * s, y + r * s, s, col);
    }
  }
}

const BERRY = [
  '....gg....',
  '...gGGg...',
  '..RRRRRR..',
  '.RRRRRRRR.',
  'RRRWRRRRRR',
  'RRWRRRRRRR',
  'RRRRRRRRRR',
  '.RRRRRRRR.',
  '..RRRRRR..',
  '...RRRR...'
];
const BERRY_P = { g: '#4f8c4a', G: '#6fae63', R: COL.berry, W: '#ffd9dc' };

const ACORN = [
  '...kkkk...',
  '..kKKKKk..',
  '.kKKKKKKk.',
  '.kkkkkkkk.',
  '.kBBBBBBk.',
  '.kBWBWBBk.',
  '.kBpBBpBk.',
  '.kBBmmBBk.',
  '..kBBBBk..',
  '...kkkk...'
];
const ACORN_P = { k: '#5a3a1e', K: '#8a5a2c', B: '#c98f52', W: '#fffaf0', p: '#e0605e', m: '#7a3b22' };

/* ---------------- ljud ---------------- */
let actx = null;
function audio() {
  if (!actx) {
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
  }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, type = 'sine', vol = 0.06, delay = 0) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
const sfx = {
  tap: () => { tone(660, 0.09, 'triangle', 0.05); tone(880, 0.08, 'sine', 0.03, 0.04); },
  kotten: () => { tone(420, 0.12, 'sine', 0.045); tone(330, 0.14, 'sine', 0.035, 0.08); },
  star: () => { [784, 988, 1175].forEach((f, i) => tone(f, 0.16, 'sine', 0.05, i * 0.07)); },
  same: () => { tone(392, 0.18, 'sine', 0.05); tone(392, 0.18, 'sine', 0.04, 0.16); }
};

let voice = null, speechOn = true;
function say(text) {
  /* rösten är en inspelad mp3-fil (Shipholm TTS) – saknas den är appen tyst */
  if (!text) return;
  if (window.__rost && window.__rost(text)) return;
}

/* ---------------- layout ---------------- */
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = false;

  const portrait = H >= W;
  const pad = Math.max(12, Math.min(W, H) * 0.03);
  const topBar = Math.max(78, H * 0.145);
  const bottomBar = Math.max(76, H * 0.13);

  let availW = W - pad * 2;
  let availH = H - topBar - bottomBar - pad;
  // porträtt: Kotten står under brädet, landskap: vid sidan
  if (portrait) availH -= Math.min(H * 0.22, 220);
  else availW -= Math.min(W * 0.26, 300);

  const side = Math.max(180, Math.min(availW, availH));
  const bx = portrait ? (W - side) / 2 : pad + (availW - side) / 2 + Math.min(W * 0.02, 16);
  const by = Math.max(topBar + 10, topBar + (availH - side) / 2);

  lay = {
    portrait, side,
    bx: Math.round(bx), by: Math.round(by),
    cell: side / 3,
    topBar, bottomBar, pad,
    restart: { x: W / 2 - Math.min(150, W * 0.34) / 1, y: Math.max(Math.round(by + side) + 8, Math.min(H - bottomBar + 8, H - Math.min(64, bottomBar * 0.56) - 56)), w: Math.min(300, W * 0.62), h: Math.min(64, bottomBar * 0.56) },   /* fri från röstkrediten */
    mascot: portrait
      ? { x: W * 0.5, y: H - bottomBar - Math.min(H * 0.06, 60), w: Math.min(side * 0.5, 150) }
      : { x: W - Math.min(W * 0.16, 140), y: H - bottomBar - Math.min(H * 0.08, 70), w: Math.min(W * 0.20, 170) }
  };
  lay.restart.x = (W - lay.restart.w) / 2;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

/* ---------------- spel ---------------- */
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

function winner(b) {
  for (const L of LINES) if (b[L[0]] && b[L[0]] === b[L[1]] && b[L[1]] === b[L[2]]) return { who: b[L[0]], line: L };
  return null;
}
function emptyCells(b) { const r = []; for (let i = 0; i < 9; i++) if (!b[i]) r.push(i); return r; }

// Kotten: vinner bara när barnet redan är varm i kläderna, blockerar ibland.
function kottenMove() {
  const b = state.board.slice();
  const empty = emptyCells(b);
  if (!empty.length) return -1;

  // 1. egen vinst? bara om barnet har minst 3 stjärnor och slumpen vill
  const wins = [];
  for (const i of empty) { b[i] = 'kotten'; if (winner(b)) wins.push(i); b[i] = ''; }
  if (wins.length && state.stars >= 3 && Math.random() < 0.45) return wins[0];

  // 2. stoppar barnet? oftast, men inte varje gång
  const blocks = [];
  for (const i of empty) { b[i] = 'child'; if (winner(b)) blocks.push(i); b[i] = ''; }
  if (blocks.length && Math.random() < 0.75) return blocks[0];

  // 3. mitten, sedan hörn, sedan slump
  if (b[4] === '') return 4;
  const corners = [0, 2, 6, 8].filter(i => b[i] === '');
  if (corners.length && Math.random() < 0.7) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}

function place(i, who) {
  state.board[i] = who;
  state.pop.push({ i, t: 0, who });
  state.last = i;
}

function childTurn(i) {
  if (state.locked || state.win || state.board[i]) { if (state.board[i]) tone(220, 0.08, 'sine', 0.03); return; }
  audio();
  place(i, 'child');
  sfx.tap();
  const w = winner(state.board);
  if (w) return finish(w);
  if (!emptyCells(state.board).length) return draw();
  state.locked = true; state.turn = 'kotten'; state.msg = 'Kottens tur';
  setTimeout(kottenTurn, 620);
}

function kottenTurn() {
  const i = kottenMove();
  if (i < 0) { state.locked = false; return; }
  place(i, 'kotten'); sfx.kotten();
  const w = winner(state.board);
  if (w) return finish(w);
  if (!emptyCells(state.board).length) return draw();
  state.locked = false; state.turn = 'child'; state.msg = 'Din tur';
}

function finish(w) {
  state.win = w;
  state.locked = true;
  skolKlar(w.who === 'child' ? 100 : 0);
  if (w.who === 'child') {
    state.stars++;
    state.mood = 'happy';
    state.msg = 'Tre i rad!';
    sfx.star();
    say('Tre i rad! Vad duktig du är!');
    burst();
    saveStars();
  } else {
    state.mood = 'calm';
    state.msg = 'Kotten fick tre. Igen!';
    sfx.kotten();
    say('Oj, jag fick tre i rad. Spela igen!');
  }
  setTimeout(() => { state.msg = 'Tryck på den gröna knappen'; }, 2100);
}

function draw() { // oavgjort — ingen förlust
  state.locked = true; state.mood = 'happy'; state.msg = 'Lika! Bra spelat.';
  skolKlar(50);
  sfx.same(); say('Lika! Bra spelat.');
  burst();
}

const parts = [];
function burst() {
  for (let k = 0; k < 26; k++) {
    parts.push({
      x: lay.bx + lay.side / 2 + (Math.random() - 0.5) * lay.side * 0.8,
      y: lay.by + lay.side / 2 + (Math.random() - 0.5) * lay.side * 0.5,
      vx: (Math.random() - 0.5) * 180, vy: -Math.random() * 220 - 40,
      life: 1, col: [COL.star, COL.berry, '#8fd6a8', COL.cream][k % 4], s: 4 + Math.random() * 5
    });
  }
}

function newRound() {
  skolStart();
  state.board = new Array(9).fill('');
  state.win = null; state.pop = []; state.locked = false; state.turn = 'child';
  state.mood = 'calm'; state.msg = 'Din tur'; state.last = -1;
  parts.length = 0;
  sfx.tap();
  say('Din tur!');
}

/* ---------------- spara ---------------- */
function loadStars() {
  const n = parseInt(localStorage.getItem('kotten-luffarschack-stjarnor') || '0', 10);
  state.stars = isNaN(n) ? 0 : Math.min(n, 99);
}
function saveStars() {
  try { localStorage.setItem('kotten-luffarschack-stjarnor', String(state.stars)); } catch (e) {}
}

/* ---------------- rita ---------------- */
function drawSky() {
  // pixliga band i stället för mjuk gradient — retro men lugnt
  const bands = 14;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    ctx.fillStyle = mix(COL.sky1, COL.sky2, t);
    ctx.fillRect(0, Math.round(H * (i / bands)), W, Math.ceil(H / bands) + 1);
  }
  // sol
  const r = Math.max(20, Math.min(W, H) * 0.045);
  const sx = Math.min(W - r * 2.1, W * 0.84), sy = Math.max(r * 2.1, H * 0.11);
  ctx.fillStyle = '#ffe9a8';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + state.t * 0.0002;
    ctx.fillRect(Math.round(sx + Math.cos(a) * r * 1.6) - 4, Math.round(sy + Math.sin(a) * r * 1.6) - 4, 8, 8);
  }
  ctx.fillStyle = '#ffd75e';
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.3); ctx.fill();
  // moln (pixliga block)
  ctx.fillStyle = 'rgba(255,255,255,.72)';
  const cl = [[0.12, 0.09, 1], [0.45, 0.16, 0.8], [0.7, 0.07, 0.6]];
  for (const [cx, cy, s] of cl) {
    const x = W * cx + Math.sin(state.t * 0.00008 + cx * 10) * 14, y = H * cy, u = 14 * s;
    ctx.fillRect(x, y, u * 3, u); ctx.fillRect(x + u, y - u, u * 2, u); ctx.fillRect(x - u, y + u * 0.4, u * 4, u * 0.8);
  }
  // träd i två lager
  const groundY = H * 0.72;
  for (let i = 0; i < 9; i++) {
    const x = (i / 8) * W - 20, h = 60 + ((i * 37) % 40);
    pixelTree(x, groundY - h * 0.4, h * 0.9, COL.hill2);
  }
  for (let i = 0; i < 6; i++) {
    const x = (i / 5) * W + 30, h = 80 + ((i * 53) % 50);
    pixelTree(x, groundY - h * 0.25, h, COL.hill);
  }
}

function mix(a, b, t) {
  const pa = [parseInt(a.substr(1, 2), 16), parseInt(a.substr(3, 2), 16), parseInt(a.substr(5, 2), 16)];
  const pb = [parseInt(b.substr(1, 2), 16), parseInt(b.substr(3, 2), 16), parseInt(b.substr(5, 2), 16)];
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

function pixelTree(x, baseY, h, leafCol) {
  const u = Math.max(4, Math.round(h / 12));
  // stam
  rect(x - u, baseY, u * 2, h * 0.45, COL.trunk);
  // krona i trappsteg
  const top = baseY - h * 0.55;
  for (let i = 0; i < 6; i++) {
    const wUnits = 1 + i * 0.9;
    rect(x - u * wUnits, top + i * u * 1.1, u * 2 * wUnits, u * 1.2, leafCol);
  }
}

function drawBoard() {
  const { bx, by, side, cell } = lay;
  // skugga
  ctx.fillStyle = COL.shadow;
  ctx.fillRect(bx + 8, by + 10, side, side);
  // ram
  ctx.fillStyle = COL.boardEdge;
  ctx.fillRect(bx - 12, by - 12, side + 24, side + 24);
  ctx.fillStyle = COL.boardBg;
  ctx.fillRect(bx, by, side, side);
  // kornig yta
  ctx.fillStyle = 'rgba(124,90,52,.10)';
  for (let i = 0; i < 90; i++) {
    const gx = bx + ((i * 97) % side), gy = by + ((i * 61) % side);
    ctx.fillRect(gx, gy, 3, 3);
  }
  // rutnät
  ctx.fillStyle = COL.boardLine;
  for (let i = 1; i < 3; i++) {
    ctx.fillRect(bx + i * cell - 3, by + 6, 6, side - 12);
    ctx.fillRect(bx + 6, by + i * cell - 3, side - 12, 6);
  }
  // markering av senaste drag
  if (state.last >= 0) {
    const c = state.last % 3, r = Math.floor(state.last / 3);
    ctx.strokeStyle = 'rgba(43,29,18,.22)'; ctx.lineWidth = 4;
    ctx.strokeRect(bx + c * cell + 6, by + r * cell + 6, cell - 12, cell - 12);
  }
  // bricka i varje ruta
  for (let i = 0; i < 9; i++) {
    if (!state.board[i]) continue;
    const c = i % 3, r = Math.floor(i / 3);
    const p = state.pop.find(q => q.i === i);
    const k = p ? Math.min(1, p.t / 180) : 1;
    const s = (cell * 0.62 / 10) * (0.6 + 0.4 * k);
    const cx = bx + c * cell + cell / 2, cy = by + r * cell + cell / 2;
    const ox = cx - s * 5, oy = cy - s * 5;
    if (state.board[i] === 'child') sprite(BERRY, BERRY_P, ox, oy, s);
    else sprite(ACORN, ACORN_P, ox, oy, s);
  }
  // vinstlinje
  if (state.win) {
    const L = state.win.line;
    const a = cellCenter(L[0]), b = cellCenter(L[2]);
    ctx.strokeStyle = state.win.who === 'child' ? COL.star : '#e6a24b';
    ctx.lineWidth = Math.max(8, cell * 0.10);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
}

function cellCenter(i) {
  const c = i % 3, r = Math.floor(i / 3);
  return { x: lay.bx + c * lay.cell + lay.cell / 2, y: lay.by + r * lay.cell + lay.cell / 2 };
}

function drawTop() {
  /* Kottens hörn (80×80 uppe till vänster) ska vara tomt: stjärnan och budskapet
     börjar därför till höger om rutan i stället för vid kanten. */
  const pad = 84;
  // stjärnor
  const n = state.stars;
  ctx.fillStyle = COL.cream;
  ctx.font = `700 ${Math.round(Math.min(W, H) * 0.035 + 12)}px ui-rounded, "Trebuchet MS", system-ui, sans-serif`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  starPath(pad + 14, lay.topBar * 0.5, 15);
  ctx.fill();
  ctx.fillStyle = '#20351f';
  ctx.fillText(String(n), pad + 38, lay.topBar * 0.5 + 1);

  // budskap – håll vänsterkanten utanför hörnet och krymp texten om den inte ryms
  ctx.textAlign = 'center';
  let fs = Math.round(Math.min(W, H) * 0.032 + 11);
  ctx.font = `700 ${fs}px ui-rounded, "Trebuchet MS", system-ui, sans-serif`;
  const text = state.msg;
  let tw = ctx.measureText(text).width;
  const maxW = Math.min(W - 40, W - 16 - (pad + 60));
  while (tw + 34 > maxW && fs > 13) {
    fs--;
    ctx.font = `700 ${fs}px ui-rounded, "Trebuchet MS", system-ui, sans-serif`;
    tw = ctx.measureText(text).width;
  }
  const bxw = Math.min(tw + 34, maxW), bxx = Math.max(pad + 60, (W - bxw) / 2), bxy = lay.topBar * 0.5 - fs * 1.15, bxh = fs * 2.1;
  ctx.fillStyle = 'rgba(253,246,230,.92)';
  roundRect(bxx, bxy, bxw, bxh, bxh / 2); ctx.fill();
  ctx.fillStyle = COL.ink;
  ctx.fillText(text, bxx + bxw / 2, lay.topBar * 0.5 + 1);
}

function starPath(cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}

function roundRect(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawMascot() {
  const m = lay.mascot;
  const bob = Math.sin(state.t * 0.0016) * 3;
  ctx.save();
  ctx.fillStyle = COL.shadow;
  ctx.beginPath(); ctx.ellipse(m.x, m.y + 4, m.w * 0.30, m.w * 0.075, 0, 0, 6.3); ctx.fill();
  ctx.restore();
  KOTTEN.drawAtFeet(ctx, m.x, m.y + bob, m.w, {
    wave: state.mood === 'happy' ? Math.abs(Math.sin(state.t * 0.008)) : 0.25
  });
}

function drawButton() {
  const b = lay.restart;
  ctx.fillStyle = '#2f7d4f';
  roundRect(b.x, b.y + 5, b.w, b.h, b.h / 2); ctx.fill();
  ctx.fillStyle = '#3ea267';
  roundRect(b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
  ctx.fillStyle = COL.cream;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(b.h * 0.42)}px ui-rounded, "Trebuchet MS", system-ui, sans-serif`;
  ctx.fillText('IGEN', b.x + b.w / 2, b.y + b.h / 2 + 1);
}

function drawParts(dt) {
  /* partiklarna hålls utanför Kottens hörn (80×80 uppe till vänster) */
  ctx.save();
  ctx.beginPath(); ctx.rect(84, 0, Math.max(0, W - 84), H); ctx.clip();
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 0.55;
    if (p.life <= 0 || p.y > H + 40) { parts.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.col;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ---------------- loop ---------------- */
let lastT = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastT) / 1000 || 0.016);
  lastT = ts;
  state.t = ts;
  for (const p of state.pop) p.t += dt * 1000;

  ctx.clearRect(0, 0, W, H);
  drawSky();
  drawBoard();
  drawMascot();
  drawButton();
  drawTop();
  drawParts(dt);
  requestAnimationFrame(frame);
}

/* ---------------- inmatning ---------------- */
function hitCell(x, y) {
  const { bx, by, cell } = lay;
  if (x < bx || y < by || x > bx + cell * 3 || y > by + cell * 3) return -1;
  const c = Math.floor((x - bx) / cell), r = Math.floor((y - by) / cell);
  return r * 3 + c;
}

cv.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio();
  const x = e.clientX, y = e.clientY;
  const b = lay.restart;
  if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8) { newRound(); return; }
  const i = hitCell(x, y);
  if (i >= 0) childTurn(i);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.key >= '1' && e.key <= '9') childTurn(parseInt(e.key, 10) - 1);
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); newRound(); }
});

// testkrokar
window.__luff = {
  state: () => ({ board: state.board.slice(), turn: state.turn, stars: state.stars, msg: state.msg, win: state.win && state.win.who }),
  tap: (i) => childTurn(i),
  ny: () => newRound(),
  kottenMove,
  setStars: (n) => { state.stars = n; },
  layout: () => lay
};

loadStars();
resize();
skolStart();
requestAnimationFrame(frame);