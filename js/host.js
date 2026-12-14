import { createHost, newCode, cleanCode, keepAwake, LOCAL } from './net.js';
import { COLORS, MAX_PLAYERS, drawEgg } from './shared.js';
import { unlockAudio, sfx, sizzle, setMuted, isMuted } from './audio.js';
import { GAMES, ORDER } from './games/index.js';
import { R0 } from './games/pan.js';
import { sprite, paintSprites } from './icons.js';

// This file is the shared core: the room, players, lobby, match flow, egg physics and drawing.
// The rules of each game live in js/games/*.js.

/* ---------- tuning ---------- */
const EGG_R = 40;
const ACC = 1500, FRICTION = 2.1, MAX_V = 520;
const DASH_V = 680, DASH_T = 0.28, DASH_CD = 1.2, BOT_PUSH = 0.78, BOT_LAG = 0.09, BOT_DASH_CD = 2.4;
const STALE_MS = 250, GONE_MS = 5000, FORGET_MS = 60000;
const STEP = 1 / 60, INTRO = 2.8;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ZERO = { x: 0, y: 0 };

/* ---------- dom ---------- */
const $ = s => document.querySelector(s);
const cv = $('#cv'), g = cv.getContext('2d'), topEl = $('#top');
const el = { lobby: $('#lobby'), list: $('#list'), hint: $('#hint'), start: $('#start'), bot: $('#bot'), target: $('#target'), games: $('#games'), blurb: $('#blurb'),
  code: $('#code'), count: $('#count'), url: $('#url'), qr: $('#qr'), score: $('#score'), hud: $('#hud'), banner: $('#banner'), toast: $('#toast'), mute: $('#mute') };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const names = l => l.length < 2 ? (l[0] || '') : `${l.slice(0, -1).join(', ')} & ${l[l.length - 1]}`;

/* ---------- state ---------- */
const players = new Map(); // pid -> player
let targetAuto = true; // big rooms play shorter matches unless someone picks a length by hand
let phase = 'lobby', phaseT = 0, playT = 0, round = 0, target = 3, lastWinners = [], roundKey = 0;
let picked = 'rumble', game = GAMES.rumble, G = { panR: R0 }, lastGame = null, introT = 0;
try { const s = sessionStorage.getItem('yolk-game'); if (s === 'shuffle' || ORDER.includes(s)) picked = s; } catch {}
let shake = 0;
const confetti = [], PARTY = ['#ffc21a', '#ff3d8b', '#33e1ff', '#3df2a0', '#f3ecd8', '#5b2bd1'];
function party() { if (REDUCED) return; for (let i = 0; i < 220; i++) confetti.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.8, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, s: Math.random() * 6, w: 8 + Math.random() * 8, h: 12 + Math.random() * 10, c: PARTY[i % PARTY.length] }); }
const parts = [];
let net = null, code = null;
let pv = GAMES.rumble, pvT = 0; // the lobby shows the arena of whichever game is picked, as a practice space
const cur = () => phase === 'lobby' ? pv : game;
function preview(id) {
  pv = GAMES[id] || GAMES.rumble; pvT = 0;
  const list = [...players.values()];
  for (const p of list) Object.assign(p, { x: 0, y: 0, vx: 0, vy: 0, alive: true, fall: -1, dashT: 0, cd: 0, cracked: false, team: null, tint: null, crumbs: 0 });
  try { G = pv.setup(api, list) || {}; }
  catch (e) { console.warn('preview failed', id, e); pv = GAMES.rumble; G = pv.setup(api, list) || {}; } // a broken preview must never take the lobby down
}
const previewPick = () => preview(picked === 'shuffle' ? ORDER[0] : picked);
function lobbyBot(p) { // bots just mill about while everyone joins
  p.botWob = (p.botWob || Math.random() * 6) + 0.02;
  const d = Math.hypot(p.x, p.y), pull = d > 150 ? 0.6 : 0;
  return { x: Math.sin(p.botWob * 1.7) * 0.5 - (p.x / (d || 1)) * pull, y: Math.cos(p.botWob * 1.3) * 0.5 - (p.y / (d || 1)) * pull };
}

/* ---------- room ---------- */
function openRoom() {
  try { code = cleanCode(sessionStorage.getItem('yolk-host-code')); } catch {}
  if (!code || code.length !== 4) code = newCode();
  try { sessionStorage.setItem('yolk-host-code', code); } catch {}
  net = createHost(code);
  net.on('ready', c => {
    showJoin(c); hideToast();
    // A QR code that says "localhost" only works on this computer, never on a phone.
    if (!LOCAL && /^(localhost|127\.|\[::1\])/.test(location.hostname)) toast('Phones can\'t open a "localhost" link, so the QR code won\'t work yet. Put the game online first — see the README.');
  });
  net.on('error', kind => {
    if (kind === 'id-taken') { try { sessionStorage.removeItem('yolk-host-code'); } catch {} location.reload(); }
    else toast('Can\'t reach the match server. Check this device\'s internet — retrying…');
  });
  net.on('join', onJoin);
  net.on('leave', pid => { const p = players.get(pid); if (p) markGone(p); });
  net.on('msg', onMsg);
  setInterval(() => { net.broadcast({ t: 'hb' }); housekeeping(); }, 1000);
  setInterval(() => { if (phase === 'play') { broadcastState(); renderHud(); } }, 400); // live scores and prompts on the phones
}

function showJoin(c) {
  const base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const url = `${base}play.html?room=${c}${LOCAL ? '&local=1' : ''}`;
  el.code.innerHTML = [...c].map(ch => `<b>${esc(ch)}</b>`).join(''); // one tile per letter, like entering initials
  el.url.textContent = base.replace(/^https?:\/\//, '') + 'play.html';
  const q = qrcode(0, 'M'); q.addData(url); q.make();
  el.qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  window.__joinUrl = url; // handy for testing
}

function freeColor(want) {
  const used = new Set([...players.values()].map(p => p.ci));
  if (want != null && !used.has(want)) return want;
  for (let i = 0; i < COLORS.length; i++) if (!used.has(i)) return i;
  return Math.floor(Math.random() * COLORS.length);
}
function uniqueName(raw, pid) {
  let base = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!base) base = `Egg ${players.size + 1}`;
  const taken = new Set([...players.values()].filter(p => p.pid !== pid).map(p => p.name.toLowerCase()));
  let n = base, k = 2;
  while (taken.has(n.toLowerCase())) n = `${base.slice(0, 11)} ${k++}`;
  return n;
}
function newPlayer(pid, name, bot = false, want) {
  return { pid, bot, temp: false, name: uniqueName(name, pid), ci: freeColor(want), connected: true, seen: performance.now(), goneAt: 0, joined: performance.now(),
    in: { x: 0, y: 0, s: 0, t: 0 }, ready: bot, score: 0, x: 0, y: 0, vx: 0, vy: 0, alive: false, fall: -1, dashT: 0, cd: 0,
    hitT: 0, blink: 0, look: [0, 0], spectator: false, team: null, crumbs: 0 };
}
const BOT_NAMES = ['Sir Scramble', 'Benedict', 'Sunny', 'Poach Prince', 'Omelette', 'Shelly', 'Yolko Ono', 'Eggward', 'Frittata', 'Meringue'];
function addBot(temp = false) {
  if (!temp && players.size >= MAX_PLAYERS) return null;
  const pid = 'bot-' + Math.random().toString(36).slice(2, 7);
  const name = BOT_NAMES.find(n => ![...players.values()].some(p => p.name === n)) || 'Bot';
  const p = newPlayer(pid, name, true); p.temp = temp; players.set(pid, p);
  if (phase === 'lobby') spawnLobby(p);
  return p;
}
// The player who has been here longest can pick the game and add bots from their phone.
const boss = () => [...players.values()].filter(p => !p.bot && p.connected).sort((a, b) => a.joined - b.joined)[0] || null;

function onJoin(pid, meta) {
  let p = players.get(pid);
  if (p) { // rejoin: same egg, same score
    p.connected = true; p.seen = performance.now(); p.goneAt = 0;
    if (meta.name && meta.name !== p.name) p.name = uniqueName(meta.name, pid);
  } else {
    if (players.size >= MAX_PLAYERS) {
      const bot = [...players.values()].find(q => q.bot); // a real person beats a bot
      if (bot) players.delete(bot.pid);
      else { net.send(pid, { t: 'full' }); setTimeout(() => net.drop(pid), 300); return; }
    }
    p = newPlayer(pid, meta.name, false, meta.color);
    players.set(pid, p);
    if (phase === 'lobby') spawnLobby(p);
    else { p.spectator = true; }
    sfx.join();
  }
  sendYou(p); renderLobby(); renderScore(); broadcastState();
}
function markGone(p) { if (!p.connected) return; p.connected = false; p.goneAt = performance.now(); p.ready = false; renderLobby(); renderScore(); broadcastState(); }

function housekeeping() {
  const now = performance.now();
  for (const p of players.values()) {
    if (p.bot) continue;
    if (p.connected && now - p.seen > GONE_MS) markGone(p);
    if (!p.connected && now - p.goneAt > FORGET_MS && (phase === 'lobby' || phase === 'matchEnd')) { players.delete(p.pid); renderLobby(); renderScore(); }
  }
}

function onMsg(pid, m) {
  const p = players.get(pid);
  if (!p || !m) return;
  p.seen = performance.now();
  if (!p.connected) { p.connected = true; p.goneAt = 0; renderLobby(); renderScore(); }
  switch (m.t) {
    case 'i': {
      const x = +m.x, y = +m.y, s = +m.s || 0;
      if (Number.isFinite(x) && Number.isFinite(y)) { const l = Math.hypot(x, y); const k = l > 1 ? 1 / l : 1; p.in = { x: x * k, y: y * k, s: Math.max(0, Math.min(1, s)), t: p.seen }; }
      break;
    }
    case 'dash': tryDash(p); break;
    case 'swing': if (phase === 'play' && p.alive && p.fall < 0) game.onSwing?.(api, p, Math.max(0.3, Math.min(1, +m.p || 0.6)), !!m.m); break;
    case 'ready': if (phase === 'lobby') { p.ready = !!m.v; renderLobby(); broadcastState(); maybeAutoStart(); } break;
    case 'start': if (phase === 'lobby' && canStart()) startMatch(); break;
    case 'again': if (phase === 'matchEnd') startMatch(); break;
    case 'lobby': if (phase === 'matchEnd') toLobby(); break;
    case 'pick': if (p === boss()) setPicked(m.id); break;
    case 'bot': if (p === boss() && phase === 'lobby') el.bot.click(); break;
    case 'emote': emote(p, m.e); break;
    case 'bye': markGone(p); break;
  }
}

// Reactions from the phones float up the big screen, so players who are out still get to make noise.
const EMOTES = ['😂', '🔥', '👏', '😱'];
function emote(p, i) {
  const now = performance.now();
  if (!EMOTES[i] || phase === 'lobby' || now - (p.emoteAt || 0) < 350) return;
  p.emoteAt = now;
  const box = $('#emotes'); if (box.childElementCount > 40) return;
  const n = document.createElement('span');
  n.style.left = `${6 + Math.random() * 84}%`; n.style.setProperty('--c', COLORS[p.ci].c);
  n.textContent = EMOTES[i];
  const who = document.createElement('small'); who.textContent = p.name; n.append(who);
  box.append(n); setTimeout(() => n.remove(), 2700);
}

function sendYou(p) {
  if (p.bot) return;
  net.send(p.pid, { t: 'you', name: p.name, color: COLORS[p.ci].c, colorName: COLORS[p.ci].name });
  sendState(p);
}
const GAME_LIST = [...ORDER.map(id => [id, GAMES[id].name]), ['shuffle', 'Shuffle']];
const colorOf = p => (phase !== 'lobby' && p.tint) || COLORS[p.ci].c; // team games dress each side in its own colours
function sendState(p) {
  if (p.bot) return;
  const gm = phase === 'lobby' ? null : game, extra = (gm && phase === 'play' && gm.status?.(api, p)) || {};
  net.send(p.pid, { t: 'st', phase, alive: p.alive && p.fall < 0, spectator: p.spectator, ready: p.ready, score: p.score, target,
    count: players.size, canStart: canStart(), winners: lastWinners, place: rank().indexOf(p) + 1, round,
    game: gm ? gm.name : picked === 'shuffle' ? 'Shuffle' : GAMES[picked].name, controls: gm ? gm.controls : 'roll', zones: !gm || gm.zones !== false, tip: gm?.tip,
    color: colorOf(p), big: extra.big, status: extra.status, hot: !!extra.hot, boss: p === boss(), picked, games: GAME_LIST, canBot: players.size < MAX_PLAYERS });
}
const broadcastState = () => players.forEach(sendState);
const rank = () => [...players.values()].sort((a, b) => b.score - a.score);

/* ---------- phases ---------- */
const active = () => [...players.values()].filter(p => (p.connected || p.bot) && !p.temp);
const canStart = () => active().length >= 2;

let autoTimer = null;
function maybeAutoStart() {
  clearTimeout(autoTimer);
  const a = active();
  if (phase === 'lobby' && a.length >= 2 && a.every(p => p.ready) && a.some(p => !p.bot)) { // a room of only bots waits for a person
    el.hint.textContent = 'Everyone is ready — starting…';
    autoTimer = setTimeout(() => { if (phase === 'lobby' && active().every(p => p.ready) && canStart()) startMatch(); }, 1500);
  }
}

function setPhase(p) { phase = p; phaseT = 0; broadcastState(); renderLobby(); renderScore(); renderHud(); }

function setPicked(id) {
  if (!(id === 'shuffle' || ORDER.includes(id)) || !(phase === 'lobby' || phase === 'matchEnd')) return;
  picked = id; try { sessionStorage.setItem('yolk-game', id); } catch {}
  if (phase === 'lobby') previewPick();
  renderLobby(); broadcastState();
}
const purgeTemps = () => { for (const p of [...players.values()]) if (p.temp) players.delete(p.pid); };

function startMatch() {
  clearTimeout(autoTimer); confetti.length = 0;
  for (const p of players.values()) { p.score = 0; p.spectator = false; }
  round = 0; lastWinners = []; lastGame = null;
  nextRound();
}
function nextRound() {
  purgeTemps();
  round++; playT = 0; roundKey++;
  if (picked === 'shuffle') { const pool = ORDER.filter(id => GAMES[id] !== lastGame); game = GAMES[pool[Math.floor(Math.random() * pool.length)]]; }
  else game = GAMES[picked];
  introT = game !== lastGame ? INTRO : 0; lastGame = game; // explain the rules whenever the game changes
  const need = game.fill ? game.fill(active().length) : 0;
  for (let i = 0; i < need; i++) addBot(true); // fill-in bots: gone after the round, can't win the match
  const list = [...players.values()].filter(p => p.connected || p.bot);
  for (const p of players.values()) { p.alive = false; p.fall = -1; p.spectator = !(p.connected || p.bot); }
  for (const p of list) Object.assign(p, { x: 0, y: 0, vx: 0, vy: 0, alive: true, fall: -1, dashT: 0, cd: 0, hitT: 0, spectator: false, cracked: false, team: null, tint: null, crumbs: 0 });
  G = game.setup(api, list) || {};
  el.lobby.classList.add('away');
  tick.last = null;
  setPhase('countdown');
}
function endRound(winners) {
  const real = winners.filter(p => !p.temp);
  for (const w of real) w.score++;
  const champs = [...players.values()].filter(p => p.score >= target);
  const label = game.winLabel?.(api) || names(winners.map(p => p.name));
  lastWinners = (champs.length ? champs : winners).map(p => p.name);
  if (champs.length) sfx.champion(); else sfx.win();
  setPhase(champs.length ? 'matchEnd' : 'roundEnd');
  if (champs.length) party();
  if (champs.length) banner(`${names(champs.map(p => p.name))} win${champs.length > 1 ? '' : 's'}!`, 'Top of the board. Rematch?', true);
  else if (winners.length) banner(label, `take${winners.length > 1 && !game.winLabel ? '' : 's'} round ${round}${real.length === 1 ? ` · ${real[0].score}/${target}` : ''}`);
  else banner(game.nobody || 'Scrambled!', 'Nobody takes that one');
}
function toLobby() {
  purgeTemps();
  phase = 'lobby'; roundKey++; confetti.length = 0;
  for (const p of players.values()) { p.ready = p.bot; p.spectator = false; }
  previewPick();
  hideBanner();
  el.lobby.classList.remove('away');
  setPhase('lobby');
}
function spawnLobby(p) {
  const a = Math.random() * Math.PI * 2, d = Math.random() * R0 * 0.5;
  Object.assign(p, { x: Math.cos(a) * d, y: Math.sin(a) * d, vx: 0, vy: 0, alive: true, fall: -1, cracked: false, dashT: 0, cd: 0 });
}

/* ---------- physics ---------- */
const eggsNow = () => [...players.values()].filter(p => p.alive && p.fall < 0);
function inputOf(p, now) {
  if (p.bot) {
    if (phase === 'lobby') return lobbyBot(p);
    // Bots are there to fill seats, not to win: they react a beat late and push less hard than a person can.
    const want = phase === 'play' && game.bot ? game.bot(api, p) : ZERO, b = p.botIn || (p.botIn = { x: 0, y: 0 });
    b.x += (want.x * BOT_PUSH - b.x) * BOT_LAG; b.y += (want.y * BOT_PUSH - b.y) * BOT_LAG;
    return b;
  }
  if (!p.connected || now - p.in.t > STALE_MS) return ZERO;
  return p.in;
}
function tryDash(p) {
  if (!(phase === 'lobby' || (phase === 'play' && game.controls === 'roll')) || !p.alive || p.fall >= 0 || p.cd > 0) return;
  const i = p.bot ? (p.lastIn || ZERO) : inputOf(p, performance.now());
  let dx = i.x, dy = i.y, l = Math.hypot(dx, dy);
  if (l < 0.2) { dx = p.vx; dy = p.vy; l = Math.hypot(dx, dy); }
  if (l < 1) { dx = -p.x; dy = -p.y; l = Math.hypot(dx, dy) || 1; }
  p.vx += dx / l * DASH_V; p.vy += dy / l * DASH_V;
  p.dashT = DASH_T; p.cd = p.bot && phase === 'play' ? BOT_DASH_CD : DASH_CD;
  sfx.dash();
  for (let k = 0; k < 8; k++) puff(p.x - dx / l * EGG_R, p.y - dy / l * EGG_R, '#fff6e6', 90);
}
function wallCircle(eggs, R) {
  for (const p of eggs) {
    const d = Math.hypot(p.x, p.y); if (d <= R - EGG_R) continue;
    const nx = p.x / d, ny = p.y / d; p.x = nx * (R - EGG_R); p.y = ny * (R - EGG_R);
    const vn = p.vx * nx + p.vy * ny; if (vn > 0) { p.vx -= 1.6 * vn * nx; p.vy -= 1.6 * vn * ny; }
  }
}
function wallRect(eggs, hw, hh) {
  for (const p of eggs) {
    if (p.x < -hw + EGG_R) { p.x = -hw + EGG_R; if (p.vx < 0) p.vx *= -0.6; }
    if (p.x > hw - EGG_R) { p.x = hw - EGG_R; if (p.vx > 0) p.vx *= -0.6; }
    if (p.y < -hh + EGG_R) { p.y = -hh + EGG_R; if (p.vy < 0) p.vy *= -0.6; }
    if (p.y > hh - EGG_R) { p.y = hh - EGG_R; if (p.vy > 0) p.vy *= -0.6; }
  }
}

function step(dt) {
  if (phase === 'lobby' && picked === 'shuffle') { pvT += dt; if (pvT > 4) preview(ORDER[(ORDER.indexOf(pv.id) + 1) % ORDER.length]); } // Shuffle flicks through the games
  const now = performance.now(), gm = cur();
  const moving = phase === 'play' || phase === 'lobby';
  if (phase === 'play') playT += dt;
  const eggs = eggsNow();
  for (const p of eggs) {
    p.dashT = Math.max(0, p.dashT - dt); p.cd = Math.max(0, p.cd - dt); p.hitT = Math.max(0, p.hitT - dt);
    p.blink -= dt; if (p.blink < -3 - Math.random() * 3) p.blink = 0.12;
  }
  if (gm.physics !== false || phase === 'lobby') {
    for (const p of eggs) {
      const i = moving ? inputOf(p, now) : ZERO, k = gm.speed?.(api, p) ?? 1;
      p.lastIn = i;
      p.vx += i.x * ACC * k * dt; p.vy += i.y * ACC * k * dt;
      const f = Math.exp(-FRICTION * dt); p.vx *= f; p.vy *= f;
      const sp = Math.hypot(p.vx, p.vy), cap = (p.dashT > 0 ? MAX_V + DASH_V : MAX_V) * k;
      if (sp > cap) { p.vx *= cap / sp; p.vy *= cap / sp; }
      if (!moving) { p.vx *= 0.8; p.vy *= 0.8; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      const l = Math.hypot(i.x, i.y);
      p.look = l > 0.15 ? [i.x / Math.max(l, 1), i.y / Math.max(l, 1)] : [p.look[0] * 0.9, p.look[1] * 0.9];
    }
    // egg vs egg
    for (let a = 0; a < eggs.length; a++) for (let b = a + 1; b < eggs.length; b++) {
      const p = eggs[a], q = eggs[b];
      let nx = q.x - p.x, ny = q.y - p.y; const d = Math.hypot(nx, ny), min = EGG_R * 2;
      if (d >= min || d === 0) continue;
      nx /= d; ny /= d;
      const mp = p.dashT > 0 ? 2.2 : 1, mq = q.dashT > 0 ? 2.2 : 1, inv = 1 / mp + 1 / mq;
      const over = min - d; p.x -= nx * over * (1 / mp) / inv; p.y -= ny * over * (1 / mp) / inv; q.x += nx * over * (1 / mq) / inv; q.y += ny * over * (1 / mq) / inv;
      const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny, k = Math.min(1, Math.max(0, -rel) / 700), hard = -rel > 120;
      if (phase === 'play') gm.onBump?.(api, p, q, k, hard);
      if (rel > 0) continue;
      const j = -(1 + 0.95) * rel / inv * 1.18; // a little extra punch makes hits feel great
      p.vx -= j / mp * nx; p.vy -= j / mp * ny; q.vx += j / mq * nx; q.vy += j / mq * ny;
      if (hard) {
        sfx.bonk(k); p.hitT = q.hitT = 0.25; if (!REDUCED) shake = Math.max(shake, 14 * k);
        for (let s = 0; s < 6 + 10 * k; s++) puff(p.x + nx * EGG_R, p.y + ny * EGG_R, '#ffe27a', 260 * k);
        for (const e of [p, q]) if (!e.bot) net.send(e.pid, { t: 'hit', k });
      }
    }
  }
  if (phase === 'play') gm.step(api, dt, eggs);
  gm.contain?.(api, eggsNow(), phase === 'play');
  for (const p of players.values()) if (p.fall >= 0) { p.fall += dt; p.x += p.vx * dt * 0.5; p.y += p.vy * dt * 0.5; if (p.fall > 0.55 && !p.cracked) { p.cracked = true; sfx.crack(); } }
  for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; if (q.t <= 0) parts.splice(i, 1); }
  shake *= 0.86;
  // phase clock
  phaseT += dt;
  if (phase === 'countdown') {
    if (phaseT < introT) { if (tick.last !== 'intro') { tick.last = 'intro'; banner(game.name, game.blurb); sfx.join(); } }
    else {
      const n = 3 - Math.floor(phaseT - introT);
      if (n !== tick.last) { tick.last = n; if (n > 0) { banner(n, game.tip); sfx.beep(false); } }
      if (phaseT - introT >= 3) { tick.last = null; banner('Go!'); sfx.beep(true); setTimeout(() => phase === 'play' && el.banner.textContent === 'Go!' && hideBanner(), 600); setPhase('play'); }
    }
  } else if (phase === 'play') {
    const w = gm.over(api);
    if (w) endRound(w);
  } else if (phase === 'roundEnd' && phaseT > 3) { hideBanner(); nextRound(); }
  sizzle(phase === 'play' && game.id === 'rumble' ? 1 : 0); // only the hot pan sizzles, and quietly
}
const tick = { last: null };

function knockOut(p) {
  if (p.fall >= 0) return;
  p.fall = 0; p.cracked = false; p.alive = true; // alive stays true until the fall ends, so we can draw it
  sfx.fall();
  if (!p.bot) net.send(p.pid, { t: 'out' });
  const key = roundKey;
  setTimeout(() => { if (key !== roundKey) return; p.alive = false; sendState(p); renderScore(); }, 900);
  renderScore();
}
function puff(x, y, c, sp) { if (REDUCED) return; const a = Math.random() * 7, v = sp * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.5, t0: 0.5, c, r: 3 + Math.random() * 4 }); }
function bubble(R) { if (REDUCED) return; const a = Math.random() * 7, d = Math.sqrt(Math.random()) * R * 0.95; parts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, vx: 0, vy: 0, t: 0.8, t0: 0.8, c: 'oil', r: 2 + Math.random() * 4 }); }
function flash(big, small, ms = 1200) { banner(big, small); const key = roundKey; setTimeout(() => { if (key === roundKey && phase === 'play') hideBanner(); }, ms); }

// What a game module is allowed to touch.
const api = {
  EGG_R, players, sfx, puff, bubble, knockOut, tryDash, wallCircle, wallRect, flash,
  eggs: eggsNow, sync: broadcastState,
  send: (p, m) => { if (!p.bot) net.send(p.pid, m); },
  shake: k => { if (!REDUCED) shake = Math.max(shake, k); },
  shakeOf: p => (!p.connected || performance.now() - p.in.t > STALE_MS) ? 0 : p.in.s,
  get G() { return G; }, get phase() { return phase; }, get playT() { return playT; },
};

/* ---------- rendering ---------- */
let W = 0, H = 0, dpr = 1, cam = { x: 0, y: 0, s: 1 }, lastDraw = -1e9;
function resize() { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; }
addEventListener('resize', resize); resize();

function draw(t) {
  const gm = cur(), view = typeof gm.view === 'function' ? gm.view(api) : gm.view, R = gm.eggR || EGG_R;
  const lobbyOpen = phase === 'lobby' && !el.lobby.classList.contains('away');
  const narrow = W < 760;
  const vw = lobbyOpen && !narrow ? W - Math.min(420, W * 0.4) : W;
  const vh = lobbyOpen && narrow ? H * 0.44 : H;
  const top = phase === 'lobby' ? 0 : topEl.offsetHeight + 18; // room for the score chips and the game's own counter
  const want = { x: vw / 2, y: (vh + top) / 2, s: Math.min(vw / (view.w * 2), (vh - top) / (view.h * 2)) };
  const ease = t - lastDraw > 400 ? 1 : 0.08; lastDraw = t; // coming back from a hidden tab: jump straight there
  cam.x += (want.x - cam.x) * ease; cam.y += (want.y - cam.y) * ease; cam.s += (want.s - cam.s) * ease;

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H); // the page background (the dark arcade grid) shows through
  const sh = shake > 0.3 ? [(Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake] : [0, 0];
  g.translate(cam.x + sh[0], cam.y + sh[1]); g.scale(cam.s, cam.s);

  gm.draw(api, g, t);

  for (const q of parts) { // oil bubbles & sparks
    const k = q.t / q.t0;
    if (q.c === 'oil') { g.strokeStyle = `rgba(255,235,190,${0.35 * k})`; g.lineWidth = 1.5; g.beginPath(); g.arc(q.x, q.y, q.r * (1.6 - k), 0, 7); g.stroke(); }
    else { g.fillStyle = q.c; g.globalAlpha = k; g.beginPath(); g.arc(q.x, q.y, q.r * k + 1, 0, 7); g.fill(); g.globalAlpha = 1; }
  }

  // eggs, back to front
  const list = [...players.values()].filter(p => p.alive || p.fall >= 0).sort((a, b) => a.y - b.y);
  const leader = phase !== 'lobby' ? rank()[0] : null;
  for (const p of list) {
    const c = colorOf(p);
    let r = R, alpha = 1, mood = 'calm';
    if (p.fall >= 0) { r = R * Math.max(0.2, 1 - p.fall * 0.7); alpha = Math.max(0, 1 - p.fall * 1.1); mood = 'out'; }
    else if (phase === 'matchEnd' || phase === 'roundEnd') mood = lastWinners.includes(p.name) ? 'win' : 'calm';
    else if (p.dashT > 0 || p.hitT > 0) mood = 'dash';
    else mood = gm.mood?.(api, p) || 'calm';
    if (!p.connected && !p.bot) alpha *= 0.45;
    g.globalAlpha = alpha;
    const sp = Math.hypot(p.vx, p.vy);
    drawEgg(g, p.x, p.y, r, c, { mood, look: p.look, blink: p.blink > 0, squash: Math.min(0.12, sp / 5000) + (p.hitT > 0 ? 0.1 : 0), cracked: p.cracked ? 1 : 0 });
    g.globalAlpha = 1;
    if (p.fall < 0) {
      g.font = '700 22px "Chakra Petch", system-ui'; g.textAlign = 'center';
      const label = (!p.connected && !p.bot ? '⚠ ' : '') + p.name;
      const w = g.measureText(label).width + 18;
      const side = gm.labelSide, lx = side ? p.x + r + 16 + w / 2 : p.x, ly = side ? p.y - 12 : p.y - r - 52; // racing lanes: name beside the egg
      g.fillStyle = 'rgba(20,15,12,.8)'; roundRect(lx - w / 2, ly, w, 30, 15); g.fill();
      g.fillStyle = (phase !== 'lobby' && gm.labelColor?.(api, p)) || c; g.fillText(label, lx, ly + 22);
      if (leader && leader === p && p.score > 0) { g.fillStyle = '#ffc21a'; g.font = '400 30px system-ui'; g.fillText('♛', side ? lx + w / 2 + 20 : p.x, side ? ly + 25 : p.y - r - 58); }
      if (p.cd > 0 && phase === 'play') { g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y, r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - p.cd / DASH_CD)); g.stroke(); }
    }
  }
  gm.drawTop?.(api, g, t);
  if (confetti.length) { // match won: it rains
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i]; c.vy += 0.12; c.x += c.vx + Math.sin(t / 300 + c.s) * 1.2; c.y += c.vy; c.a += c.va;
      if (c.y > H + 30) { confetti.splice(i, 1); continue; }
      g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.fillStyle = c.c; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h * Math.abs(Math.cos(c.a * 1.3))); g.restore();
    }
  }
}
function roundRect(x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }

let last = performance.now(), acc = 0;
function frame(t) {
  acc += Math.min(0.1, (t - last) / 1000); last = t; // a background tab can't make physics explode
  while (acc >= STEP) { step(STEP); acc -= STEP; }
  draw(t);
  requestAnimationFrame(frame);
}

/* ---------- ui ---------- */
function renderLobby() {
  const ps = [...players.values()].filter(p => !p.temp), open = MAX_PLAYERS - ps.length;
  el.list.innerHTML = ps.map((p, i) => `<li><span class="tag">P${i + 1}</span><span class="dot" style="background:${COLORS[p.ci].c}"></span><span class="name">${esc(p.name)}</span>
    ${p.bot ? `<button data-kick="${esc(p.pid)}" aria-label="Remove ${esc(p.name)}">✕</button>` : `<span class="st ${!p.connected ? 'off' : p.ready ? 'ok' : ''}">${!p.connected ? 'Lost' : p.ready ? 'Ready' : 'Joined'}</span>${p.connected ? '' : `<button data-kick="${esc(p.pid)}" aria-label="Remove ${esc(p.name)}">✕</button>`}`}</li>`).join('')
    + (open ? `<li class="open">${ps.length ? `Room for ${open} more` : 'Scan the code with a phone to join'}</li>` : '');
  el.count.textContent = `${ps.length}/${MAX_PLAYERS}`;
  if (targetAuto && phase === 'lobby') { target = active().length >= 6 ? 2 : 3; el.target.textContent = `First to ${target}`; }
  el.games.innerHTML = GAME_LIST.map(([id, name]) => `<button data-g="${id}" class="${id === picked ? 'on' : ''}" aria-pressed="${id === picked}"><i>${sprite(id)}</i>${esc(name)}</button>`).join('');
  el.blurb.textContent = picked === 'shuffle' ? 'A different game every round. Keeps everyone guessing.' : GAMES[picked].blurb;
  const n = active().length;
  el.start.disabled = n < 2;
  el.bot.disabled = players.size >= MAX_PLAYERS;
  el.hint.textContent = n === 1 ? 'One more player needed. Invite a friend or add a bot.' : '';
}
function renderScore() {
  el.score.hidden = phase === 'lobby';
  el.score.innerHTML = [...players.values()].filter(p => !p.temp && (!p.spectator || p.score)).map(p => `<div class="chip ${p.alive && p.fall < 0 ? '' : 'out'}" style="--c:${colorOf(p)}"><i></i>${esc(p.name)}<span class="pips">${Array.from({ length: target }, (_, i) => `<b class="${i < p.score ? 'on' : ''}"></b>`).join('')}</span></div>`).join('');
}
function renderHud() {
  const h = phase === 'play' ? game.hud?.(api) : null;
  el.hud.hidden = !h; if (h) el.hud.innerHTML = h; // game modules only put numbers and fixed text here
}
function banner(big, small = '', buttons = false) {
  el.banner.hidden = false;
  el.banner.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}${buttons ? '<div class="btns"><button class="go" id="again">Rematch</button><button class="ghost" id="tolobby">Change game</button></div>' : ''}`;
  el.banner.classList.toggle('long', String(big).length > 12);
  el.banner.style.animation = 'none'; void el.banner.offsetWidth; el.banner.style.animation = '';
  if (buttons) { $('#again').onclick = startMatch; $('#tolobby').onclick = toLobby; }
}
const hideBanner = () => { el.banner.hidden = true; };
function toast(s) { el.toast.textContent = s; el.toast.hidden = false; }
const hideToast = () => { el.toast.hidden = true; };

el.bot.onclick = () => { if (addBot()) { sfx.join(); renderLobby(); broadcastState(); maybeAutoStart(); } };
el.list.onclick = e => { const id = e.target.dataset?.kick; if (id) { players.delete(id); renderLobby(); broadcastState(); } };
el.games.onclick = e => { const id = e.target.closest('[data-g]')?.dataset.g; if (id) setPicked(id); };
el.target.onclick = () => { targetAuto = false; target = target === 1 ? 2 : target === 2 ? 3 : target === 3 ? 5 : 1; el.target.textContent = `First to ${target}`; broadcastState(); };
el.start.onclick = () => canStart() && startMatch();
const muteIcon = () => { el.mute.textContent = '♪'; el.mute.style.opacity = isMuted() ? 0.4 : 1; el.mute.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Mute sound'); };
el.mute.onclick = () => { setMuted(!isMuted()); muteIcon(); };
muteIcon();
$('#fs').onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch {} };
addEventListener('keydown', e => { if (e.key === 'm') el.mute.click(); if (e.key === 'f') $('#fs').click(); });
addEventListener('pointerdown', unlockAudio);

$('#open').onclick = () => { unlockAudio(); keepAwake(); $('#gate').hidden = true; };
if (new URLSearchParams(location.search).has('nogate')) $('#gate').hidden = true;

$('#lineup').innerHTML = ORDER.map(id => `<li><i>${sprite(id)}</i>${esc(GAMES[id].name)}</li>`).join('');
paintSprites();
openRoom();
previewPick();
renderLobby();
requestAnimationFrame(frame);
// for automated tests
window.__game = { players, api, GAMES, get phase() { return phase; }, get game() { return game; }, get G() { return G; }, setPicked, startMatch, toLobby, addBot,
  run(sec) { for (let i = 0; i < sec * 60; i++) step(STEP); } };
