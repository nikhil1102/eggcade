import { createHost, newCode, cleanCode, keepAwake, LOCAL } from './net.js';
import { COLORS, MAX_PLAYERS, bright, drawEgg, shuffled } from './shared.js';
import { unlockAudio, sfx, sizzle, setMuted, isMuted } from './audio.js';
import { GAMES, ORDER } from './games/index.js';
import { R0 } from './games/pan.js';
import { marquee, cover } from './illustrations.js';
import { standings, showPodium } from './results.js';
import { soloControls } from './solo.js';
import { loadArt, art, artLeft, backdrop, prop } from './art3d.js';
import { conduct, musicOn, setMusic } from './music.js';
import { LENGTHS, TOUR, BOARD, LAST_BOARD, planParty, award, showTour, tourAt, showBoard, boardAt } from './party.js';
import { extras, BONUS, dealMissions, missionOf, clearMissions, did, bumped, fell, judgeMissions, SECRETS, revealAt, showSecrets, secretsAt, REVENGE, food, slicks, clearFood, revengeOf, throwFood, stepFood, botThrow, gripOf, dodge, drawUnder, drawOver, paintExtras } from './extras.js';
import { icon, paintIcons, sprite, paintSprites } from './icons.js';

// This file is the shared core: the room, players, lobby, match flow, egg physics and drawing.
// The rules of each game live in js/games/*.js.

/* ---------- tuning ---------- */
const EGG_R = 40;
const ACC = 1500, FRICTION = 2.1, MAX_V = 520;
const DASH_V = 680, DASH_T = 0.28, DASH_CD = 1.2, BOT_PUSH = 0.78, BOT_LAG = 0.09, BOT_DASH_CD = 2.4;
const STALE_MS = 250, GONE_MS = 5000, FORGET_MS = 60000;
const STEP = 1 / 60, INTRO = 2.8;
const explained = new Set(), reading = s => Math.max(INTRO, Math.min(7.5, 1.4 + s.split(' ').length * .22)); // a game's first rules card stays up long enough for a newcomer to read it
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
const MIXES = { party: 'Party Mode', shuffle: 'Shuffle' }; // picks that are more than one game
const pickName = () => MIXES[picked] || GAMES[picked].name;
let secrets = null; // the reveal that is on screen
let partyLen = 5, run = null, board = null; // run: tonight's games while a party is on
let targetAuto = true; // big rooms play shorter matches unless someone picks a length by hand
let phase = 'lobby', phaseT = 0, playT = 0, round = 0, target = 3, lastWinners = [], roundKey = 0;
let picked = 'party', game = GAMES.rumble, G = { panR: R0 }, lastGame = null, introT = 0;
try { const s = sessionStorage.getItem('yolk-game'); if (MIXES[s] || ORDER.includes(s)) picked = s; } catch {}
const params = new URLSearchParams(location.search);
const solo = params.has('solo');
let practice, result, deck; // result keeps each place's pid inside the host; phones and cards get publicResult
const publicResult = r => r && { ...r, places: r.places.map(({ pid, ...q }) => q) };
if (ORDER.includes(params.get('game')) || params.get('game') === 'party') picked = params.get('game');
const menu = $('#menu'); // the big screen's own pause and exit
let shake = 0;
const confetti = [], PARTY = ['#ffc21a', '#ff3d8b', '#33e1ff', '#3df2a0', '#f3ecd8', '#5b2bd1'];
function party() { if (REDUCED) return; for (let i = 0; i < 220; i++) confetti.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.8, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, s: Math.random() * 6, w: 8 + Math.random() * 8, h: 12 + Math.random() * 10, c: PARTY[i % PARTY.length] }); }
const parts = [];
let net = null, code = null;
let pv = GAMES.rumble, pvT = 0; // the lobby shows the arena of whichever game is picked, as a practice space
const cur = () => phase === 'lobby' || phase === 'tour' ? pv : game;
function preview(id) {
  pv = GAMES[id] || GAMES.rumble; pvT = 0;
  const list = [...players.values()];
  for (const p of list) Object.assign(p, { x: 0, y: 0, vx: 0, vy: 0, alive: true, fall: -1, dashT: 0, cd: 0, cracked: false, team: null, tint: null, crumbs: 0 });
  labels.clear(); fried.length = 0;
  try { G = pv.setup(api, list) || {}; }
  catch (e) { console.warn('preview failed', id, e); pv = GAMES.rumble; G = pv.setup(api, list) || {}; } // a broken preview must never take the lobby down
}
const previewPick = () => preview(MIXES[picked] ? ORDER[0] : picked);
const spot = p => p.ci * 5 * Math.PI * 2 / 12; // each colour's place round the lobby. Steps of five keep a small group spread out
function lobbyBot(p) { // Give each bot space to roam, with room to read the names.
  p.botWob = (p.botWob || Math.random() * 6) + 0.02;
  const angle = spot(p) + phaseT * 0.11;
  const dx = Math.cos(angle) * 218 + Math.sin(p.botWob) * 23 - p.x;
  const dy = Math.sin(angle) * 175 + Math.cos(p.botWob) * 23 - p.y;
  const scale = Math.max(100, Math.hypot(dx,dy) * 1.6);
  return { x: dx / scale, y: dy / scale };
}

/* ---------- room ---------- */
function openRoom() {
  try { code = cleanCode(sessionStorage.getItem('yolk-host-code')); } catch {}
  if (!code || code.length !== 4) code = newCode();
  try { sessionStorage.setItem('yolk-host-code', code); } catch {}
  net = createHost(code);
  net.on('ready', c => {
    $('#roomRecovery').hidden = true;
    showJoin(c); hideToast();
    // A QR code that says "localhost" only works on this computer, never on a phone.
    if (!LOCAL && !params.has('phones') && /^(localhost|127\.|\[::1\])/.test(location.hostname)) toast('Phones can\'t open a "localhost" link, so the QR code won\'t work yet. Put the game online first — see the README.');
  });
  net.on('error', kind => {
    if (kind === 'id-taken') { try { sessionStorage.removeItem('yolk-host-code'); } catch {} location.reload(); }
    else {
      // A signaling outage prevents new joins but existing data channels can still work.
      el.qr.disabled = true;
      updateInvite();
      window.__joinUrl = null;
      $('#joinMethod').textContent = 'Room service offline. Check internet access.';
      el.code.textContent = el.url.textContent = '';
      $('#codeHint').hidden = true;
      $('#roomRecovery').hidden = false;
      if (phase === 'lobby') toast('New joins are paused. Retrying automatically…');
    }
  });
  $('#retryRoom').onclick = () => net.retryNow();
  addEventListener('online', () => { if (el.qr.disabled) net.retryNow?.(); });
  net.on('join', onJoin);
  net.on('leave', pid => { const p = players.get(pid); if (p && !p.bot) markGone(p); });
  net.on('msg', onMsg);
  setInterval(() => {
    const now = performance.now();
    for (const p of players.values()) {
      // A silent input channel can still report "open" while control messages work.
      if (!p.bot) net.send(p.pid, { t: 'hb', stalled: now - p.seen > 1000 });
    }
    housekeeping();
  }, 1000);
  setInterval(() => { if (phase === 'play' && !menu.open) broadcastState(); }, 400); // live scores and prompts on the phones
}

let inviteOpen = true, previousSize = 0;
function updateInvite() {
  const shown = inviteOpen && phase === 'lobby' && $('#gate').hidden && !el.qr.disabled;
  $('#invite').hidden = !shown;
  el.qr.setAttribute('aria-expanded',String(shown));
  el.qr.setAttribute('aria-label', shown ? 'Preview the arena' : 'Enlarge room QR code');
  if (!el.qr.disabled) $('#joinMethod').textContent = shown ? 'No camera? Visit' : 'Scan to join, or visit';
  const featured = $('#featured');
  if (shown && featured.dataset.game !== picked) {
    featured.dataset.game = picked;
    featured.innerHTML = cover(picked);
  }
}
function toggleInvite() {
  inviteOpen = !inviteOpen;
  updateInvite();
  if (!inviteOpen) el.qr.focus({preventScroll:true});
}
el.qr.onclick = $('#invite').onclick = toggleInvite;
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#invite').hidden && !$('#extras').open) toggleInvite();
});

function showJoin(c) {
  const base = (params.get('phones') || location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const url = `${base}play.html?room=${c}${LOCAL ? '&local=1' : ''}`;
  el.code.innerHTML = [...c].map(ch => `<b>${esc(ch)}</b>`).join(''); // one tile per letter, like entering initials
  el.url.innerHTML = esc(base.replace(/^https?:\/\//, '') + 'play.html').replace(/\//g, '/<wbr>'); // a long address breaks between its parts, not mid-word
  const q = qrcode(0, 'M'); q.addData(url); q.make();
  $('#miniQR').innerHTML = `<img alt="" src="data:image/svg+xml,${encodeURIComponent(q.createSvgTag({ cellSize: 4, margin: 4, scalable: true }))}">`; // a picture, white edge included, so no browser can recolour it
  $('#largeQR').innerHTML = $('#miniQR').innerHTML;
  $('#codeHint').hidden = false;
  $('#largeCode').innerHTML = el.code.innerHTML;
  el.qr.disabled = false;
  updateInvite();
  window.__joinUrl = url; // handy for testing
}

function freeColor(want) {
  const used = new Set([...players.values()].map(p => p.ci));
  if (Number.isInteger(want) && COLORS[want] && !used.has(want)) return want;
  for (let i = 0; i < COLORS.length; i++) if (!used.has(i)) return i;
  return Math.floor(Math.random() * COLORS.length);
}
function uniqueName(raw, pid) {
  let base = (typeof raw === 'string' ? raw : '').replace(/\s+/g, ' ').trim().slice(0, 14); // a name is text, never an object's toString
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
const BOT_NAMES = ['Sir Scramble', 'Benedict', 'Sunny', 'Poach Prince', 'Omelette', 'Shelly', 'Yolko Ono', 'Eggward', 'Frittata', 'Meringue', 'Hollandaise', 'Quiche', 'Custard'];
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
    if (p.left) { p.left = p.bot = p.temp = false; } // changed their mind: take the egg back from the bot
    p.connected = true; p.seen = performance.now(); p.goneAt = 0;
    p.lastSeq = -1;
    p.in = ZERO;
    if (meta.name && meta.name !== p.name) p.name = uniqueName(meta.name, pid);
  } else {
    // The current game can still hold references to a hitter, thrower or pepper holder.
    // Reserve the bot's seat for the next round without pulling it out of this one.
    const seats = roster();
    const bot = seats.length >= MAX_PLAYERS && seats.find(q => q.bot);
    if (seats.length >= MAX_PLAYERS && !bot) {
      net.send(pid, { t: 'full' });
      setTimeout(() => { if (!players.has(pid)) net.drop(pid); }, 300);
      return;
    }
    if (bot) {
      if (phase === 'lobby' || phase === 'matchEnd') players.delete(bot.pid);
      else bot.retiring = true;
    }
    p = newPlayer(pid, meta.name, false, meta.color);
    if (bot) p.ci = bot.ci;
    players.set(pid, p);
    if (phase === 'lobby') spawnLobby(p);
    else { p.spectator = true; }
    sfx.voice(p.ci);
  }
  sendYou(p); renderLobby(); renderScore(); broadcastState();
}
function markGone(p) {
  if (!p.connected) return;
  p.connected = false; p.goneAt = performance.now(); p.ready = false; p.in = ZERO;
  renderLobby(); renderScore(); broadcastState();
}

// Someone chose to leave, so nobody waits for them. A bot plays their egg until the round ends.
function leaveSeat(p) {
  if (phase === 'lobby' || phase === 'matchEnd' || p.spectator) players.delete(p.pid);
  else {
    Object.assign(p, { left: true, bot: true, temp: true, connected: true, in: ZERO });
    if (!roster().some(q => !q.bot)) return toLobby(); // that was the last person
    note(`${p.name} left. A bot is filling in.`);
  }
  renderLobby(); renderScore(); broadcastState();
}

function housekeeping() {
  const now = performance.now();
  for (const p of players.values()) {
    if (p.bot) continue;
    if (p.connected && now - p.seen > GONE_MS) markGone(p);
    if (!p.connected && now - p.goneAt > FORGET_MS && (phase === 'lobby' || phase === 'matchEnd')) {
      players.delete(p.pid); net.drop(p.pid); renderLobby(); renderScore(); broadcastState();
    }
  }
}

function onMsg(pid, m) {
  const p = players.get(pid);
  if (!p || p.bot || !m) return;
  if (m.t === 'i' && m.seq != null) {
    if (!Number.isSafeInteger(m.seq) || m.seq <= (p.lastSeq ?? -1)) return;
    p.lastSeq = m.seq;
  }
  p.seen = performance.now();
  if (!p.connected) { p.connected = true; p.goneAt = 0; renderLobby(); renderScore(); broadcastState(); }
  if ((waitingT || document.hidden || menu.open) && (m.t === 'dash' || m.t === 'swing' || m.t === 'throw')) return;
  switch (m.t) {
    case 'sync': sendState(p); break;
    case 'i': {
      const x = +m.x, y = +m.y, s = +m.s || 0;
      if (Number.isFinite(x) && Number.isFinite(y)) { const l = Math.hypot(x, y); const k = l > 1 ? 1 / l : 1; p.in = { x: x * k, y: y * k, s: Math.max(0, Math.min(1, s)), t: p.seen }; }
      break;
    }
    case 'dash': tryDash(p); break;
    case 'swing': if (phase === 'play' && p.alive && p.fall < 0) game.onSwing?.(api, p, Math.max(0.3, Math.min(1, +m.p || 0.6)), !!m.m); break;
    case 'throw': if (throwFood(p, m, api, game, arenaView(), p.name, colorOf(p))) sendState(p); break;
    case 'ready': if (phase === 'lobby') { p.ready = !!m.v; renderLobby(); broadcastState(); maybeAutoStart(); } break;
    case 'start': if (phase === 'lobby' && canStart()) startMatch(); break;
    case 'again': if (phase === 'matchEnd') startMatch(); break;
    case 'lobby': if (phase === 'matchEnd' || (phase !== 'lobby' && p === boss())) { menu.close(); toLobby(); } break;
    case 'skip': if (p === boss()) skip(); break;
    case 'pick': if (p === boss()) setPicked(m.id); break;
    case 'bot': if (p === boss() && phase === 'lobby') el.bot.click(); break;
    case 'emote': emote(p, m.e); break;
    case 'bye': leaveSeat(p); break;
  }
}

// Reactions from the phones float up the big screen, so players who are out still get to make noise.
const EMOTES = ['😂', '🔥', '👏', '😱'];
function emote(p, i) {
  const now = performance.now();
  if (!Number.isInteger(i) || !EMOTES[i] || phase === 'lobby' || now - (p.emoteAt || 0) < 350) return; // only a real index: "constructor" would print code on the TV
  p.emoteAt = now;
  sfx.emote(i);
  const box = $('#emotes'); if (box.childElementCount > 40) return;
  const n = document.createElement('span');
  n.style.left = `${6 + Math.random() * 84}%`; n.style.setProperty('--c', COLORS[p.ci].c);
  n.textContent = EMOTES[i];
  const who = document.createElement('small'); who.textContent = p.name; n.append(who);
  box.append(n); setTimeout(() => n.remove(), 2700);
}

function sendYou(p) {
  if (p.bot) return;
  net.send(p.pid, { t: 'you', name: p.name, color: COLORS[p.ci].c, colorName: COLORS[p.ci].name, voice: p.ci });
  sendState(p);
}
const GAME_LIST = [...Object.entries(MIXES), ...ORDER.map(id => [id, GAMES[id].name])];
const colorOf = p => (phase !== 'lobby' && p.tint) || COLORS[p.ci].c; // team games dress each side in its own colours
function sendState(p) {
  if (p.bot || solo) return;
  const gm = phase === 'lobby' || phase === 'tour' ? null : game, extra = (gm && !p.spectator && phase === 'play' && gm.status?.(api, p)) || {};
  net.send(p.pid, { t: 'st', phase, waiting: !!waitingT, waitFor: waitingT ? missingTeam() : null, paused: !!document.hidden, menu: menu.open, party: run && { n: round, of: run.length, gain: p.gain, bonus: p.bonus || 0, place: p.place, next: phase === 'board' && round < run.length ? GAMES[run[round]].name : '' }, alive: p.alive && p.fall < 0, spectator: p.spectator, ready: p.ready, score: p.score, target,
    count: roster().length, canStart: canStart(), winners: lastWinners.map(w => w.name), round,
    // Who won is decided by the player's own session id, never by a name someone else could take.
    won: lastWinners.some(w => w.pid === p.pid), place: result?.places.find(q => q.pid === p.pid)?.place, result: publicResult(result),
    mission: missionFor(p), revenge: revengeFor(p) || undefined, throws: extras.revenge && gm && REVENGE.includes(gm.id) || undefined,
    game: gm ? gm.name : pickName(), controls: gm ? gm.controls : 'roll', zones: !gm || gm.zones !== false, tip: gm?.tip,
    color: colorOf(p), big: extra.big, status: extra.status, word: extra.word, role: extra.role, hot: !!extra.hot, boss: p === boss(), rules: phase === 'countdown' && phaseT < introT, picked, games: GAME_LIST, canBot: players.size < MAX_PLAYERS });
}
const broadcastState = () => players.forEach(sendState);
// A mission goes to its own phone and to nobody else's.
function missionFor(p) {
  const j = missionOf(p);
  if (!j || p.spectator || p.bot) return undefined;
  if (phase === 'countdown' || phase === 'play') return { text: j.text, color: j.target && colorOf(j.target), bonus: BONUS };
  if (phase === 'secrets' && secrets.told.has(p.pid)) { const r = secrets.told.get(p.pid); return { text: j.text, ok: r.ok, at: Math.max(0, r.at - phaseT), bonus: BONUS }; } // "at" keeps the phone from telling before the big screen does
}
function revengeFor(p) {
  const r = revengeOf(p, api, game);
  return r && { left: r.left, cd: r.cd, pan: game.id === 'pepper' ? 'grill' : 'pan' };
}
const arenaView = () => typeof game.view === 'function' ? game.view(api) : game.view;
const rank = () => [...players.values()].sort((a, b) => b.score - a.score);

/* ---------- phases ---------- */
const roster = () => [...players.values()].filter(p => !p.temp && !p.retiring);
const active = () => roster().filter(p => p.connected);
const canStart = () => active().length >= 2;
let waitingT = 0;
const WAIT_S = 30; // long enough for a phone call or a locked screen

// Never start a new round with an empty roster. Give dropped phones time to
// reclaim their current round before returning the room to the lobby.
// A team game also needs someone on every side: a team whose people have all dropped would
// otherwise hand the other side free points. Bots (fill-ins included) can hold a side; spectators can't.
function missingTeam() {
  const sides = game.teams || [];
  return sides.find((_, t) => ![...players.values()].some(p => p.team === t && !p.spectator && (p.bot || p.connected))) || null;
}
function waitingForPlayers(dt) {
  const playing = [...players.values()].filter(p => !p.temp && !p.spectator);
  const here = playing.filter(p => p.connected);
  const away = missingTeam();
  if (!away && here.length >= 2 && (here.some(p => !p.bot) || playing.every(p => p.bot))) {
    if (waitingT) { waitingT = 0; hideBanner(); tick.last = null; broadcastState(); }
    return false;
  }
  const previous = waitingT;
  waitingT += dt;
  if (!previous) { sizzle(0); broadcastState(); }
  if (!previous || Math.floor(previous) !== Math.floor(waitingT)) {
    if (waitingT >= WAIT_S) toLobby();
    else banner('Game paused', `Waiting for ${away ? `the ${away}` : 'players'} to reconnect · Lobby in ${WAIT_S - Math.floor(waitingT)}s`);
  }
  return true;
}

let autoTimer = null;
function maybeAutoStart() {
  clearTimeout(autoTimer);
  const a = active();
  if (phase === 'lobby' && a.length >= 2 && a.every(p => p.ready) && a.some(p => !p.bot)) { // a room of only bots waits for a person
    el.hint.textContent = 'Everyone is ready — starting…';
    autoTimer = setTimeout(() => { if (phase === 'lobby' && active().every(p => p.ready) && canStart()) startMatch(); }, 1500);
  }
}

function setPhase(p) {
  $('#result').hidden = p !== 'matchEnd';
  if (p !== 'board' && p !== 'tour' && p !== 'secrets') $('#board').hidden = true;
  $('#quit').hidden = solo || p === 'lobby' || p === 'matchEnd';
  $('#tools').inert = p === 'matchEnd' || !$('#gate').hidden;
  $('#home').hidden = !solo && p !== 'lobby';
  practice?.phase(p);
  phase = p; phaseT = 0; broadcastState(); renderLobby(); renderScore(); renderHud(); }

function setPicked(id) {
  if (!(Object.hasOwn(MIXES, id) || ORDER.includes(id)) || !(phase === 'lobby' || phase === 'matchEnd')) return;
  picked = id; try { sessionStorage.setItem('yolk-game', id); } catch {}
  if (phase === 'lobby') previewPick();
  renderLobby(); broadcastState();
}
const purgeTemps = () => { for (const p of players.values()) if (p.temp || p.retiring) players.delete(p.pid); };

function suitTarget() { if (targetAuto) { const n = active().length; target = n > 8 && picked === 'curling' ? 1 : n >= 6 ? 2 : 3; } } // twelve throws are a match on their own
function startMatch() {
  suitTarget(); // people may have joined since the last match
  if (!canStart()) return toLobby();
  clearTimeout(autoTimer); confetti.length = 0; parts.length = 0; fried.length = 0; hideBanner();
  for (const p of players.values()) { p.score = 0; p.spectator = false; }
  result = undefined;
  clearMissions(); clearFood();
  round = 0; lastWinners = []; lastGame = null; deck = [];
  run = null;
  if (picked !== 'party' || solo) return nextRound();
  run = planParty(partyLen, active().length, lastRun); lastRun = run;
  for (const p of players.values()) p.gain = p.place = p.bonus = undefined;
  game = GAMES[run[0]];
  el.lobby.classList.add('away'); el.lobby.inert = true;
  showTour($('#board'), run); sfx.join();
  setPhase('tour');
}
let lastRun = [];
function skip() { // straight on to the next game, or past the rules once everybody has read them
  if (phase === 'countdown' && phaseT < introT) { if (phaseT > .8) phaseT = introT; return; } // a late second tap on "Next game" is not a skip
  if (phase === 'tour' || (phase === 'board' && round < run.length)) nextRound();
}
function showScores() {
  board = showBoard($('#board'), { run, done: round, rows: roster().filter(p => !p.spectator || p.score).map(p => ({ name: p.name, color: COLORS[p.ci].c, before: p.score - (p.gain || 0) - (p.bonus || 0), gain: (p.gain || 0) + (p.bonus || 0) })) });
  const b = $('#skip'); if (b) { b.onclick = skip; }
  hideBanner(); setPhase('board');
}
// Between the game and the scoreboard: who had to do what, and who managed it.
function tellSecrets() {
  const told = roster().filter(p => p.secret);
  if (!told.length) return showScores();
  for (const p of told) { p.bonus = p.secret.ok ? BONUS : 0; p.score += p.bonus; }
  secrets = { ...showSecrets($('#board'), told.map(p => ({ name: p.name, color: COLORS[p.ci].c, text: p.secret.text, ok: p.secret.ok }))), n: told.length,
    told: new Map(told.map((p, i) => [p.pid, { ok: p.secret.ok, at: revealAt(i) }])) };
  hideBanner(); setPhase('secrets');
}
function finishParty() {
  const everyone = roster().filter(p => !p.spectator || p.score);
  if (!everyone.length) return toLobby();
  const top = Math.max(...everyone.map(p => p.score));
  lastWinners = everyone.filter(p => p.score === top).map(p => ({ pid: p.pid, name: p.name }));
  crown(standings(everyone.map(p => ({ pid: p.pid, name: p.name, color: COLORS[p.ci].c, score: p.score, spectator: false })), MIXES.party, round, true));
}
function crown(r) { // the podium, for a match or a party
  result = r;
  sfx.champion(); setPhase('matchEnd'); hideBanner(); party();
  showPodium($('#result'), publicResult(result), solo, startMatch, toLobby);
}
function nextRound() {
  purgeTemps();
  if (!canStart()) return toLobby();
  round++; playT = 0; roundKey++;
  if (run) game = GAMES[run[round - 1]];
  else if (picked === 'shuffle') {
    if (!deck.length) {
      deck = shuffled(ORDER);
      if (deck[0] === lastGame?.id) deck.push(deck.shift());
    }
    game = GAMES[deck.shift()];
  } else game = GAMES[picked];
  introT = game === lastGame ? 0 : (explained.has(game.id) || solo ? INTRO : reading((run && game.quick) || game.blurb)) + (run ? .6 : 0); lastGame = game; explained.add(game.id); // explain the rules whenever the game changes
  const need = game.fill ? game.fill(active().length) : 0;
  for (let i = 0; i < need; i++) addBot(true); // fill-in bots: gone after the round, can't win the match
  const list = [...players.values()].filter(p => p.connected || p.bot);
  for (const p of players.values()) { p.alive = false; p.fall = -1; p.spectator = !(p.connected || p.bot); }
  for (const p of list) Object.assign(p, { x: 0, y: 0, vx: 0, vy: 0, alive: true, fall: -1, dashT: 0, cd: 0, hitT: 0, spectator: false, cracked: false, team: null, tint: null, crumbs: 0, outAt: undefined, throwAt: 0, throwCd: 0, botThrowAt: 0, armed: false });
  for (const p of players.values()) { p.secret = undefined; p.bonus = 0; }
  fried.length = 0; clearFood(); clearMissions();
  G = game.setup(api, list) || {};
  if (run) dealMissions(game, api, list);
  el.lobby.classList.add('away');
  el.lobby.inert = true;
  tick.last = null;
  setPhase('countdown');
}
function endRound(winners) {
  clearFood();
  winners = winners.filter(p => p.connected);
  const real = winners.filter(p => !p.temp && !p.retiring);
  if (run) {
    const last = round === run.length, playing = roster().filter(p => !p.spectator && p.connected);
    const got = award(game, api, playing, real, last ? 2 : 1);
    for (const p of players.values()) { const a = got.get(p.pid); p.gain = a?.gain ?? 0; p.place = a?.place; p.score += p.gain; }
    if (extras.missions) for (const [pid, j] of judgeMissions(playing, p => p.place)) players.get(pid).secret = j;
  } else for (const w of real) w.score++;
  const champs = run ? [] : [...players.values()].filter(p => p.score >= target);
  const label = game.winLabel?.(api) || (winners.length > 3 ? `${winners.length} players` : names(winners.map(p => p.name)));
  lastWinners = (champs.length ? champs : winners).map(p => ({ pid: p.pid, name: p.name })); // names as they were when it was won
  const only = target === 1 && round === 1 && picked !== 'shuffle' && !game.teams && award(game, api, roster().filter(p => !p.spectator && p.connected), real); // one round decides it all, so its finishing order fills the podium
  if (champs.length) return crown(standings(roster().map(p => ({pid:p.pid, name:p.name, color:COLORS[p.ci].c, score:p.score, spectator:p.spectator, order:only ? only.get(p.pid)?.place ?? 99 : 0})), picked === 'shuffle' ? 'Shuffle' : game.name, round));
  sfx.win();
  setPhase('roundEnd');
  if (run && winners.length) banner(label, `win${winners.length > 1 && !game.winLabel ? '' : 's'} ${game.name}${game.winWhy?.(api) || ''}`);
  else if (winners.length) banner(label, `take${winners.length > 1 && !game.winLabel ? '' : 's'} round ${round}${real.length === 1 ? ` · ${real[0].score}/${target}` : ''}${game.winWhy?.(api) || ''}`);
  else banner(game.nobody || 'Scrambled!', 'Nobody takes that one');
}
function toLobby() {
  result = undefined;
  waitingT = 0;
  purgeTemps();
  run = null; secrets = null; clearMissions(); clearFood(); if (menu.open) menu.close();
  phase = 'lobby'; roundKey++; confetti.length = 0;
  for (const p of players.values()) { p.ready = p.bot; p.spectator = false; }
  previewPick();
  hideBanner();
  el.lobby.classList.remove('away');
  el.lobby.inert = !$('#gate').hidden;
  setPhase('lobby');
  $('#games .on')?.focus?.({ preventScroll: true });
}
function spawnLobby(p) {
  const a = spot(p), d = 215; // each colour has its own spot, so nobody lands on anybody
  Object.assign(p, { x: Math.cos(a) * d, y: Math.sin(a) * d, vx: 0, vy: 0, alive: true, fall: -1, burn: false, cracked: false, dashT: 0, cd: 0 });
}

/* ---------- physics ---------- */
const eggsNow = () => [...players.values()].filter(p => p.alive && p.fall < 0);
function inputOf(p, now) {
  if (solo && !p.bot) return practice.input();
  if (p.bot) {
    if (phase === 'lobby') return lobbyBot(p);
    // Bots are there to fill seats, not to win: they react a beat late and push less hard than a person can.
    const want = phase === 'play' && game.bot ? dodge(p, game.bot(api, p)) : ZERO, b = p.botIn || (p.botIn = { x: 0, y: 0 });
    b.x += (want.x * BOT_PUSH - b.x) * BOT_LAG; b.y += (want.y * BOT_PUSH - b.y) * BOT_LAG;
    return b;
  }
  if (!p.connected || now - p.in.t > STALE_MS) return ZERO;
  return p.in;
}
function tryDash(p) {
  if (!(phase === 'lobby' || (phase === 'play' && game.controls === 'roll' && game.speed?.(api, p) !== 0)) || !p.alive || p.fall >= 0 || p.cd > 0) return;
  const i = p.bot ? (p.lastIn || ZERO) : inputOf(p, performance.now());
  let dx = i.x, dy = i.y, l = Math.hypot(dx, dy);
  if (l < 0.2) {
    dx = p.vx; dy = p.vy; l = Math.hypot(dx, dy);
    if (l < 1) { dx = -p.x; dy = -p.y; l = Math.hypot(dx, dy); }
    if (!l) { dx = 0; dy = -1; l = 1; }
  }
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
  if (menu.open) return;
  if ((phase === 'countdown' || phase === 'play') && waitingForPlayers(dt)) return;
  if (phase === 'lobby' && MIXES[picked]) { pvT += dt; if (pvT > 4) preview(ORDER[(ORDER.indexOf(pv.id) + 1) % ORDER.length]); } // the mixes flick through the games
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
      const i = moving ? inputOf(p, now) : ZERO, k = gm.speed?.(api, p) ?? 1, grip = slicks.length ? gripOf(p) : 1;
      p.lastIn = i;
      p.vx += i.x * ACC * k * grip * dt; p.vy += i.y * ACC * k * grip * dt;
      const f = Math.exp(-FRICTION * grip * dt); p.vx *= f; p.vy *= f;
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
      if (phase === 'play' && hard) bumped(p, q, nx, ny, playT);
      if (phase === 'play') gm.onBump?.(api, p, q, k, hard);
      if (rel > 0) continue;
      const j = -(1 + 0.95) * rel / inv * 1.18 * (phase === 'play' && gm.punch?.(api) || 1); // a little extra punch makes hits feel great
      p.vx -= j / mp * nx; p.vy -= j / mp * ny; q.vx += j / mq * nx; q.vy += j / mq * ny;
      if (hard) {
        sfx.bonk(k); p.hitT = q.hitT = 0.25; if (!REDUCED) shake = Math.max(shake, 14 * k);
        for (let s = 0; s < 6 + 10 * k; s++) puff(p.x + nx * EGG_R, p.y + ny * EGG_R, '#ffe27a', 260 * k);
        for (const e of [p, q]) if (!e.bot) net.send(e.pid, { t: 'hit', k });
      }
    }
  }
  if (phase === 'play') gm.step(api, dt, eggs);
  if (phase === 'play' && extras.revenge) revengeStep(dt);
  gm.contain?.(api, eggsNow(), phase === 'play');
  for (const p of players.values()) if (p.fall >= 0) { p.fall += dt; if (p.burn) { p.vx *= .86; p.vy *= .86; } p.x += p.vx * dt * 0.5; p.y += p.vy * dt * 0.5; if (phase === 'lobby' && p.fall > 1.1) { spawnLobby(p); continue; } if (p.fall > 0.55 && !p.cracked) { p.cracked = true; sfx.crack(); fry(p); } }
  for (const f of fried) f.t += dt;
  if (!REDUCED) for (const p of players.values()) wobble(p, dt);
  for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; if (q.t <= 0) parts.splice(i, 1); }
  shake *= 0.86;
  // phase clock
  phaseT += dt;
  if (phase === 'countdown') {
    if (phaseT < introT) { if (tick.last !== 'intro') { tick.last = 'intro'; intro(); sfx.swoosh(); } }
    else if (game.ownStart) { tick.last = null; hideBanner(); setPhase('play'); }
    else {
      const n = 3 - Math.floor(phaseT - introT);
      if (n !== tick.last) { if (tick.last === 'intro') broadcastState(); tick.last = n; if (n > 0) { banner(n, practice?.tip || game.tip); sfx.beep(false); } }
      if (phaseT - introT >= 3) { tick.last = null; banner('Go!'); sfx.beep(true); setTimeout(() => phase === 'play' && el.banner.textContent === 'Go!' && hideBanner(), 600); setPhase('play'); }
    }
  } else if (phase === 'play') {
    const w = gm.over(api);
    if (w) endRound(w);
  } else if (phase === 'roundEnd' && phaseT > (run ? 2.6 : 3)) { hideBanner(); if (run) tellSecrets(); else nextRound(); }
  else if (phase === 'secrets') { secretsAt(secrets, phaseT, sfx); if (phaseT > SECRETS(secrets.n)) showScores(); }
  else if (phase === 'tour') { tourAt($('#board'), phaseT, sfx); if (phaseT > TOUR(run.length)) nextRound(); }
  else if (phase === 'board') { boardAt(board, phaseT, sfx); if (phaseT > (round < run.length ? BOARD : LAST_BOARD)) { if (round < run.length) nextRound(); else finishParty(); } }
  sizzle(phase === 'play' && game.id === 'rumble' ? 1 : 0); // only the hot pan sizzles, and quietly
}
const tick = { last: null };

// Whoever is out throws food. Their phones get a small live map to aim at.
let mapT = 0;
function revengeStep(dt) {
  if (!REVENGE.includes(game.id)) return;
  stepFood(dt, api);
  const out = [...players.values()].filter(p => revengeOf(p, api, game));
  if (!out.length) return;
  for (const p of out) {
    if (!p.armed) { p.armed = true; sendState(p); } // counted in game time, so a slow TV can't miss the moment
    if (p.bot) botThrow(p, api, game, arenaView(), p.name, colorOf(p));
  }
  if ((mapT += dt) < .1) return;
  mapT = 0;
  const m = { t: 'map', r: Math.round((G.panR ?? R0) / R0 * 100) / 100, e: eggsNow().map(p => [colorOf(p), Math.round(p.x / R0 * 1000) / 1000, Math.round(p.y / R0 * 1000) / 1000]), b: slicks.map(s => [Math.round(s.x / R0 * 100) / 100, Math.round(s.y / R0 * 100) / 100]) };
  for (const p of out) api.send(p, m);
}

// Over the edge (with a push outward, or a slow egg would sink into the metal), or fried on the spot if there is metal under it.
function tumble(p) {
  p.fall = 0; p.cracked = false; p.alive = true; p.burn = !!cur().drop && !cur().drop(api, p);
  if (cur().drop && !p.burn) { const d = Math.hypot(p.x, p.y) || 1, nx = p.x / d, ny = p.y / d, more = Math.max(0, 230 - (p.vx * nx + p.vy * ny)); p.vx += nx * more; p.vy += ny * more; }
  sfx.fall(); if (phase === 'lobby' && !p.bot) net.send(p.pid, { t: 'out' });
}
function knockOut(p) {
  if (p.fall >= 0) return;
  p.outAt = playT; fell(p, playT); tumble(p); // alive stays true until the fall ends, so we can draw it
  if (!p.bot) net.send(p.pid, { t: 'out' });
  const key = roundKey;
  setTimeout(() => { if (key !== roundKey) return; p.alive = false; sendState(p); renderScore(); }, 900);
  renderScore();
}
// An egg leans the way it is going and wobbles upright again. Only the picture moves; the physics never see it.
function wobble(p, dt) {
  let want = Math.max(-.3, Math.min(.3, p.vx / 1300)); // a soft spring with a little overshoot
  const fear = cur().teeter?.(api, p) || 0; if (fear && p.fall < 0) { want += fear * (Math.sin(phaseT * 34 + p.ci) * .16 + p.x / R0 * .16); } // arms out, trying not to go over
  p.leanV = (p.leanV || 0) + ((want - (p.lean || 0)) * 190 - (p.leanV || 0) * 11) * dt; p.lean = (p.lean || 0) + p.leanV * dt;
}
const fried = []; // what is left of the eggs that went out this round
function fry(p) {
  const d = Math.hypot(p.x, p.y) || 1, off = cur().drop && !p.burn, k = off ? (R0 + 52) / d : Math.min(1, (R0 - 44) / d); // off the pan it lands on the burner, half underneath
  if (cur().fry && phase !== 'lobby') fried.push({ x: p.x * k, y: p.y * k, a: Math.random() * 6, t: 0, off });
  if (!REDUCED) for (let i = 0; i < 14; i++) { const a = Math.random() * 7, v = 90 + Math.random() * 330, t = .5 + Math.random() * .5; parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t, t0: t, c: colorOf(p), r: 6 + Math.random() * 8, shard: Math.random() * 6 }); }
}
function puff(x, y, c, sp) { if (REDUCED) return; const a = Math.random() * 7, v = sp * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.5, t0: 0.5, c, r: 3 + Math.random() * 4 }); }
function bubble(R) { if (REDUCED) return; const a = Math.random() * 7, d = Math.sqrt(Math.random()) * R * 0.95; parts.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, vx: 0, vy: 0, t: 0.8, t0: 0.8, c: 'oil', r: 2 + Math.random() * 4 }); }
function flash(big, small, ms = 1200) { banner(big, small); const key = roundKey; setTimeout(() => { if (key === roundKey && phase === 'play' && !waitingT) hideBanner(); }, ms); }

// What a game module is allowed to touch.
const api = {
  did, EGG_R, players, sfx, puff, bubble, knockOut, tumble, tryDash, wallCircle, wallRect, flash,
  eggs: eggsNow, sync() { broadcastState(); renderHud(); },
  send: (p, m) => { if (!p.bot) net.send(p.pid, m); },
  shake: k => { if (!REDUCED) shake = Math.max(shake, k); },
  shakeOf: p => (!p.connected || performance.now() - p.in.t > STALE_MS) ? 0 : p.in.s,
  solo, get quick() { return !!run; }, get G() { return G; }, get phase() { return phase; }, get playT() { return playT; }, get paused() { return !!waitingT; },
};

/* ---------- rendering ---------- */
let W = 0, H = 0, dpr = 1, cam = { x: 0, y: 0, s: 1 }, lastDraw = -1e9;
function resize() { lastDraw = -1e9; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; }
addEventListener('resize', resize); resize();

const labels = new Map(); // pid -> where a name tag sits against its egg: the spot it picked, and how far it has popped up there
const over = (ax, ay, aw, ah, bx, by, bw, bh) => Math.max(0, (aw + bw) / 2 - Math.abs(ax - bx)) * Math.max(0, (ah + bh) / 2 - Math.abs(ay - by));
function nameTags(tags) {
  const gm = cur(), badges = phase === 'lobby' || !gm.badge ? [] : tags.flatMap(q => { const b = gm.badge(players.get(q.pid), api); return b ? [{ h: 34, ...b, pid: q.pid }] : []; }), placed = [];
  for (const q of tags) { // every tag looks for a place where it hides nobody's face and no other name
    const was = labels.get(q.pid) || { at: 0, k: 1 };
    if (!q.fixed) {
      const out = q.r + 12 + q.w / 2, spots = [[0, 0], [0, 2 * q.r + 62], [out, q.r + 38], [-out, q.r + 38], [0, -34]];
      const cost = spots.map(([dx, dy], i) => {
        const x = q.x + dx, y = q.y + dy + 14; let n = [0, 260, 420, 420, 200][i] - (i === was.at ? 340 : 0); // staying put is worth something, so tags don't flicker
        for (const o of tags) if (o !== q) n += over(x, y, q.w, 28, o.ex, o.ey, o.r * 1.7, o.r * 1.7);
        for (const o of placed) n += 3 * over(x, y, q.w + 6, 32, o.x, o.y + 14, o.w, 28);
        for (const o of badges) if (o.pid !== q.pid || i > 1) n += 2 * over(x, y, q.w, 28, o.x, o.y + 14, o.w, o.h);
        return n;
      });
      const at = cost.indexOf(Math.min(...cost)); if (at !== was.at) { was.at = at; was.k = REDUCED ? 1 : .3; } // pops up in the new spot; sliding there would cross a face
      was.k += (1 - was.k) * .22; labels.set(q.pid, was); q.x += spots[at][0]; q.y += spots[at][1]; q.k = was.k;
    }
    placed.push({ x: q.x, y: q.y, w: q.w });
    g.save(); g.translate(q.x, q.y + 14); g.scale(q.k || 1, q.k || 1); g.translate(-q.x, -q.y - 14);
    g.fillStyle = 'rgba(20,12,44,.82)'; roundRect(q.x - q.w / 2, q.y, q.w, 28, 14); g.fill();
    g.font = '800 20px Nunito, system-ui'; g.textAlign = 'center'; g.fillStyle = q.c; g.fillText(q.text, q.x, q.y + 20.5, q.w - 14); g.restore();
    if (q.lead && !art('crown')) { g.fillStyle = '#ffc21a'; g.font = '400 30px system-ui'; g.fillText('♛', q.side ? q.x + q.w / 2 + 20 : q.x, q.side ? q.y + 24 : q.y - 5); }
  }
}
function draw(t) {
  const gm = cur(), view = typeof gm.view === 'function' ? gm.view(api) : gm.view, R = gm.eggR || EGG_R;
  const lobbyOpen = phase === 'lobby' && !el.lobby.classList.contains('away');
  const narrow = W <= 760;
  const vw = lobbyOpen && !narrow ? W - el.lobby.getBoundingClientRect().width : W;
  const vh = solo ? H - 100 : lobbyOpen && narrow ? H - el.lobby.offsetHeight : H;
  const top = phase === 'lobby' ? 0 : topEl.offsetHeight + 18; // room for the score chips and the game's own counter
  // Portrait solo uses the same course and physics, projected toward the top.
  const vertical = solo && gm.id === 'chef' && vh - top > vw;
  const bounds = vertical ? { w:330, h:760 } : view;
  const scale = Math.min(vw / (bounds.w * 2), Math.max(1,vh - top) / (bounds.h * 2));
  const want = { x: vw / 2, y: (vh + top) / 2 + (vertical ? 110 * scale : 0), s:scale };
  const ease = t - lastDraw > 400 ? 1 : 0.08; lastDraw = t; // coming back from a hidden tab: jump straight there
  cam.x += (want.x - cam.x) * ease; cam.y += (want.y - cam.y) * ease; cam.s += (want.s - cam.s) * ease;

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H); // the page background shows through until the table has loaded
  const sh = shake > 0.3 ? [(Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake] : [0, 0];
  if (gm.table) backdrop(g, gm.table, W, H, sh[0] * .4, sh[1] * .4);
  g.translate(cam.x + sh[0], cam.y + sh[1]); g.scale(cam.s, cam.s);

  const splat = f => { const k = Math.min(1, f.t / .22), s = .8 * (REDUCED ? 1 : k * (1 + .5 * Math.sin(k * Math.PI))); g.save(); g.translate(f.x, f.y); g.rotate(f.a); g.fillStyle = 'rgba(8,3,26,.3)'; g.beginPath(); g.ellipse(3, 5, 58 * s, 50 * s, 0, 0, 7); g.fill(); prop(g, 'fried', 0, 0, s); g.restore(); };
  // Whatever went over the edge is below the pan, so it is drawn first and the pan hides its share.
  const below = p => p.fall > .1 && !p.burn && !!gm.drop;
  for (const f of fried) if (f.off) splat(f);
  for (const p of players.values()) if (below(p)) { g.globalAlpha = Math.max(0, 1 - Math.max(0, p.fall - .5) * 3); drawEgg(g, p.x, p.y, R * 1.1 * Math.max(.4, 1 - p.fall * .75), colorOf(p), { mood: 'out', cracked: p.cracked ? 1 : 0, lean: p.fall * 5 * (p.x < 0 ? -1 : 1) }); g.globalAlpha = 1; }
  gm.draw(api, g, t, vertical);
  if (vertical) { g.save(); g.rotate(-Math.PI/2); }

  for (const f of fried) if (!f.off) splat(f);
  if (extras.revenge && phase === 'play') drawUnder(g, t);
  for (const q of parts) { // oil bubbles & sparks
    const k = q.t / q.t0;
    if (q.c === 'oil') { g.strokeStyle = `rgba(255,235,190,${0.35 * k})`; g.lineWidth = 1.5; g.beginPath(); g.arc(q.x, q.y, q.r * (1.6 - k), 0, 7); g.stroke(); }
    else if (q.shard) { // bits of shell: they tumble, and show their white inside
      g.save(); g.translate(q.x, q.y); g.rotate(q.shard + q.t * 9); g.scale(1, Math.cos(q.shard + q.t * 13)); g.globalAlpha = Math.min(1, k * 2.5); g.fillStyle = Math.cos(q.shard + q.t * 13) > 0 ? q.c : '#fff6e6';
      g.beginPath(); g.moveTo(-q.r, q.r * .5); g.lineTo(-q.r * .3, -q.r * .8); g.lineTo(q.r * .4, -q.r * .3); g.lineTo(q.r, q.r * .2); g.lineTo(q.r * .1, q.r * .8); g.fill(); g.restore();
    }
    else { g.fillStyle = q.c; g.globalAlpha = k; g.beginPath(); g.arc(q.x, q.y, q.r * k + 1, 0, 7); g.fill(); g.globalAlpha = 1; }
  }

  if (vertical) g.restore();

  // eggs, back to front
  const list = [...players.values()].filter(p => (p.alive || p.fall >= 0) && !below(p)).sort((a, b) => a.y - b.y);
  const big = gm.controls === 'roll' && gm.physics !== false ? 1.1 : 1; // drawn a touch larger than they collide, for the sofa
  const leader = phase !== 'lobby' ? rank()[0] : null, tags = [];
  for (const p of list) {
    const c = colorOf(p);
    let r = R, alpha = 1, mood = 'calm';
    if (p.fall >= 0 && p.burn) { alpha = Math.max(0, 1 - Math.max(0, p.fall - .5) * 8); mood = 'out'; r = R * (1 - .1 * Math.sin(p.fall * 40) * Math.max(0, 1 - p.fall)); } // it dances on the hot metal, then it is breakfast
    else if (p.fall >= 0) { r = R * Math.max(0.2, 1 - p.fall * 0.7); alpha = Math.max(0, 1 - p.fall * 1.1); mood = 'out'; }
    else if (phase === 'matchEnd' || phase === 'roundEnd') mood = lastWinners.some(w => w.pid === p.pid) ? 'win' : 'calm';
    else if (p.dashT > 0 || p.hitT > 0) mood = 'dash';
    else mood = gm.mood?.(api, p) || 'calm';
    if (!p.connected && !p.bot) alpha *= 0.45;
    g.globalAlpha = alpha;
    const sp = Math.hypot(p.vx, p.vy);
    const x = vertical ? p.y : p.x, y = vertical ? -p.x : p.y;
    drawEgg(g, x, y - r * (big - 1), r * big, c, { mood, look: vertical ? [p.look[1],-p.look[0]] : p.look, blink: p.blink > 0, squash: Math.min(0.12, sp / 5000) + (p.hitT > 0 ? 0.1 : 0), cracked: p.cracked ? 1 : 0, lean: gm.controls === 'roll' && !vertical ? p.lean || 0 : 0 });
    if (leader === p && p.score > 0 && p.fall < 0) prop(g, 'crown', x + (p.lean || 0) * r * 1.6, y - r * 1.16, r / 118); // the leader wears it
    g.globalAlpha = 1;
    if (p.fall < 0) {
      g.font = '800 20px Nunito, system-ui'; g.textAlign = 'center';
      const label = (!p.connected && !p.bot ? '⚠ ' : '') + (phase !== 'lobby' && gm.labelText?.(api, p) || p.name);
      const w = Math.min(vertical ? 135 : gm.labelMax?.(api, p) || 240, g.measureText(label).width + 18);
      const side = gm.labelSide && !vertical;
      const lx = side ? x + (x > 300 ? -1 : 1) * (r + 16 + w / 2) : x;
      const ly = side ? y - 12 : gm.labelUnder?.(api, p) ? y + r + 10 : y - r - 52; // a game can hang the name under an egg that sits at the top edge
      tags.push({ pid: p.pid, ex: x, ey: y, r, x: lx, y: ly, w, text: label, side, fixed: side || !!gm.labelUnder?.(api, p), lead: leader === p && p.score > 0, c: (phase !== 'lobby' && gm.labelColor?.(api, p)) || bright(c) }); // the darkest shells lend their name a lighter shade
      const wait = p.bot ? BOT_DASH_CD : DASH_CD;
      if (p.cd > 0 && p.cd < wait * .97 && phase === 'play') { g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.arc(p.x, p.y, r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - p.cd / wait)); g.stroke(); }
    }
  }
  nameTags(tags); // after every egg, so no name is ever half hidden
  gm.drawTop?.(api, g, t, vertical);
  if (food.length && phase === 'play') drawOver(g, view, roundRect);
  if (confetti.length) { // match won: it rains
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i]; c.vy += 0.12; c.x += c.vx + Math.sin(t / 300 + c.s) * 1.2; c.y += c.vy; c.a += c.va;
      if (c.y > H + 30) { confetti.splice(i, 1); continue; }
      g.save(); g.translate(c.x, c.y); g.rotate(c.a); g.fillStyle = c.c; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h * Math.abs(Math.cos(c.a * 1.3))); g.restore();
    }
  }
}
// The band follows the match: it builds through the countdown, drops on Go, and heats up to the finish.
function music() {
  if (document.hidden || !$('#gate').hidden) return conduct({});
  const live = phase === 'play', stopped = !!waitingT || menu.open;
  const song = phase === 'lobby' ? 'lobby' : phase === 'tour' || phase === 'board' || phase === 'secrets' ? 'board' : phase === 'matchEnd' ? 'podium' : game.id;
  conduct({
    song, hush: stopped || phase === 'roundEnd',
    heat: live ? game.heat?.(api) ?? playT / 60 : phase === 'board' && round === run.length - 1 ? .7 : 0,
    build: phase === 'countdown' && !stopped ? Math.min(1, phaseT / (introT + (game.ownStart ? .1 : 3))) : null,
    freeze: live && !stopped && !!game.hush?.(api),
    chant: live && !stopped ? game.chant?.(api) : null,
  });
}
function roundRect(x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }

let last = performance.now(), acc = 0, lastHud = 0, previousHud;
function frame(t) {
  music();
  if (document.hidden) { last = t; requestAnimationFrame(frame); return; }
  acc += Math.min(0.1, (t - last) / 1000); last = t; // a background tab can't make physics explode
  while (acc >= STEP) { step(STEP); acc -= STEP; }
  if (phase === 'play' && t - lastHud >= 100) { renderHud(); lastHud = t; }
  draw(t);
  requestAnimationFrame(frame);
}

document.addEventListener?.('visibilitychange', () => {
  last = performance.now(); acc = 0;
  for (const p of players.values()) p.in = ZERO;
  if (document.hidden) { sizzle(0); music(); }
  broadcastState();
});

/* ---------- ui ---------- */
function renderLobby() {
  const ps = roster(), open = MAX_PLAYERS - ps.length;
  if (ps.length !== previousSize) inviteOpen = !ps.length;
  previousSize = ps.length;
  updateInvite();
  el.list.classList.toggle('crowd', ps.length > 8); el.score.classList.toggle('crowd', ps.length > 8);
  el.list.innerHTML = ps.map((p, i) => `<li><span class="tag">P${i + 1}</span><span class="dot" style="background:${COLORS[p.ci].c}"></span><span class="name">${esc(p.name)}</span>
    ${p.bot ? `<button data-kick="${esc(p.pid)}" aria-label="Remove ${esc(p.name)}">✕</button>` : `<span class="st ${!p.connected ? 'off' : p.ready ? 'ok' : ''}">${!p.connected ? 'Lost' : p.ready ? 'Ready' : 'Joined'}</span>${p.connected ? '' : `<button data-kick="${esc(p.pid)}" aria-label="Remove ${esc(p.name)}">✕</button>`}`}</li>`).join('')
    + (open && ps.length < 7 ? `<li class="open">${ps.length ? `Room for ${open} more` : 'Scan the code with a phone to join'}</li>` : '');
  el.count.textContent = `${ps.length}/${MAX_PLAYERS}`;
  if (phase === 'lobby') suitTarget();
  el.target.textContent = picked === 'party' ? `${partyLen} games` : `First to ${target}`;
  if (!el.games.firstChild) el.games.innerHTML = GAME_LIST.map(([id, name]) => `<button data-g="${id}" class="${MIXES[id] ? 'mix' : ''}"><i>${sprite(id)}</i>${esc(name)}</button>`).join('');
  for (const button of document.querySelectorAll('#games button')) {
    const selected = button.dataset.g === picked;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  el.blurb.textContent = picked === 'party' ? `${partyLen} different games. Every place scores points, and the last game counts double.` : picked === 'shuffle' ? 'Play all eight games in random order before any repeats.' : GAMES[picked].blurb;
  const n = active().length;
  el.start.disabled = n < 2;
  el.bot.disabled = players.size >= MAX_PLAYERS;
  el.hint.textContent = n === 1 ? 'One more player needed. Invite a friend or add a bot.' : '';
}
function renderScore() {
  el.score.hidden = ['lobby', 'matchEnd', 'tour', 'board', 'secrets'].includes(phase);
  el.score.innerHTML = [...players.values()].filter(p => !p.temp && (!p.spectator || p.score)).map(p => `<div class="chip ${p.alive && p.fall < 0 ? '' : 'out'}" style="--c:${colorOf(p)}"><i></i>${esc(p.name)}${run ? `<strong>${p.score}</strong>` : `<span class="pips">${Array.from({ length: target }, (_, i) => `<b class="${i < p.score ? 'on' : ''}"></b>`).join('')}</span>`}</div>`).join('');
}
function renderHud() {
  const h = phase === 'play' ? game.hud?.(api) : null;
  el.hud.hidden = !h;
  if (h && h !== previousHud) el.hud.innerHTML = h; // game modules only put numbers and fixed text here
  previousHud = h;
  practice?.update(api);
}
function banner(big, small = '') {
  el.banner.hidden = false;
  el.banner.innerHTML = `${esc(big)}${small ? `<small>${esc(small)}</small>` : ''}`;
  el.banner.classList.remove('intro');
  el.banner.classList.toggle('long', String(big).length > 12);
  el.banner.style.animation = 'none'; void el.banner.offsetWidth; el.banner.style.animation = '';
}
// The title card before a new game: its cover, its name and how to win.
function intro() {
  banner(game.name, practice?.intro || (run && game.quick) || game.blurb);
  el.banner.classList.add('intro');
  const last = run && round === run.length;
  el.banner.insertAdjacentHTML('afterbegin', `<div class="art">${cover(game.id)}</div>${run ? `<em${last ? ' class="final"' : ''}>${last ? 'Last game: double points' : `Game ${round} of ${run.length}`}</em>` : ''}`);
  if ([...players.values()].some(p => !p.bot && missionOf(p))) el.banner.insertAdjacentHTML('beforeend', '<em class="hush">Your phone has a secret mission</em>');
}
let noteTimer;
function note(text) { // a short message during a match
  toast(text); el.toast.classList.add('live'); clearTimeout(noteTimer);
  noteTimer = setTimeout(() => { el.toast.classList.remove('live'); hideToast(); }, 3200);
}
const hideBanner = () => { el.banner.hidden = true; };
function toast(s) { el.toast.textContent = s; el.toast.hidden = false; }
const hideToast = () => { el.toast.hidden = true; };

el.bot.onclick = () => { if (addBot()) { sfx.join(); renderLobby(); broadcastState(); maybeAutoStart(); } };
el.list.onclick = e => { const id = e.target.dataset?.kick; if (id) { players.delete(id); renderLobby(); broadcastState(); } };
el.games.onclick = e => { const id = e.target.closest('[data-g]')?.dataset.g; if (id) setPicked(id); };
el.target.onclick = () => {
  if (picked === 'party') { partyLen = LENGTHS[(LENGTHS.indexOf(partyLen) + 1) % LENGTHS.length]; renderLobby(); return; }
  targetAuto = false; target = target === 1 ? 2 : target === 2 ? 3 : target === 3 ? 5 : 1; el.target.textContent = `First to ${target}`; broadcastState(); };
el.start.onclick = () => canStart() && startMatch();
const muteIcon = () => { el.mute.innerHTML = icon(isMuted() ? 'muted' : 'volume'); el.mute.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Mute sound'); };
el.mute.onclick = () => { setMuted(!isMuted()); muteIcon(); };
muteIcon();
const musicIcon = () => { $('#music').innerHTML = icon(musicOn() ? 'music' : 'nomusic'); $('#music').setAttribute('aria-label', musicOn() ? 'Turn music off' : 'Turn music on'); };
$('#music').onclick = () => { setMusic(!musicOn()); musicIcon(); };
musicIcon();
// Party extras: off until someone turns them on, and off again whenever the page is opened.
const extraBox = $('#extras');
function renderExtras() {
  const n = extras.missions + extras.revenge, b = $('#extraBtn');
  b.textContent = n ? `Extras: ${n}` : 'Extras'; b.classList.toggle('on', n > 0);
  for (const s of extraBox.querySelectorAll('[role=switch]')) s.setAttribute('aria-checked', String(extras[s.dataset.x]));
}
$('#extraBtn').onclick = () => { paintExtras(extraBox); renderExtras(); extraBox.showModal(); };
$('#extraDone').onclick = () => extraBox.close();
extraBox.onclick = e => {
  if (e.target === extraBox) return extraBox.close(); // a click beside the box
  const s = e.target.closest('[role=switch]'); if (!s || phase !== 'lobby') return;
  extras[s.dataset.x] = !extras[s.dataset.x]; if (extras[s.dataset.x]) sfx.join(); else sfx.pick();
  renderExtras();
};
// Leaving a match: pause first, then ask.
function openMenu() {
  if (menu.open || $('#quit').hidden) return;
  sizzle(0); menu.showModal(); broadcastState();
}
$('#quit').onclick = openMenu;
$('#resume').onclick = () => menu.close();
menu.onclose = () => { last = performance.now(); acc = 0; broadcastState(); };
$('#toRoom').onclick = () => { menu.close(); toLobby(); };
$('#fs').hidden = !document.fullscreenEnabled || (solo && innerWidth <= 760); // useless where it can't work, and in the way on a phone
$('#fs').onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch {} };
addEventListener('keydown', e => { if (extraBox.open) return; if (e.key === 'Escape' && !menu.open) { openMenu(); if (menu.open) e.preventDefault(); } if (e.key === 'n') $('#music').click(); if (e.key === 'm') el.mute.click(); if (e.key === 'f') $('#fs').click(); });
addEventListener('pointerdown', unlockAudio);
addEventListener('keydown', unlockAudio);

function dismissGate() {
  $('#gate').hidden = true;
  updateInvite();
  el.lobby.inert = false;
  $('#tools').inert = false;
  $('#games .on')?.focus?.({ preventScroll: true });
}
$('#open').onclick = () => { unlockAudio(); keepAwake(); dismissGate(); };

paintIcons();
paintSprites();
if (solo) {
  picked = ORDER.includes(params.get('game')) ? params.get('game') : 'chef';
  target = 1; targetAuto = false;
  net = { send() {} };
  const player = newPlayer('solo', 'You', false, 3);
  players.set('solo', player);
  addBot();
  if (!['tennis','butter','curling'].includes(picked)) addBot();
  practice = soloControls(GAMES[picked], player, hard => {
    if (phase !== 'play' || document.hidden) return;
    if (!player.alive || player.fall >= 0) { startMatch(); return; }
    if (game.controls === 'roll') tryDash(player);
    else game.onSwing?.(api, player, hard ? .92 : .5, false);
    renderHud();
  }, unlockAudio);
  dismissGate();
  startMatch();
} else {
  openRoom();
  previewPick();
  renderLobby();
  if (params.has('play') || params.has('nogate')) {
    // A fresh document may need a gesture before the TV can play audio.
    if (!isMuted()) {
      const prompt = $('#enableAudio');
      prompt.hidden = false;
      const dismiss = () => {
        prompt.hidden = true;
        removeEventListener('click', dismiss);
        removeEventListener('keydown', dismiss);
      };
      addEventListener('click', dismiss);
      addEventListener('keydown', dismiss);
      prompt.onclick = () => { unlockAudio(); sfx.join(); };
    }
    dismissGate();
    keepAwake();
  } else {
    $('#marquee').innerHTML = marquee();
    $('#lineup').innerHTML = ORDER.map(id => `<li><i>${sprite(id)}</i>${esc(GAMES[id].name)}</li>`).join('');
    $('#open').focus();
  }
}
requestAnimationFrame(frame);
loadArt(['shells', 'pan', 'bg-stove']); // the lobby's own art first
// for automated tests
window.__game = { explained, players, api, GAMES, get phase() { return phase; }, get game() { return game; }, get G() { return G; }, setPicked, startMatch, toLobby, addBot, get partyRun() { return run; }, get round() { return round; }, get fried() { return fried.length; }, artLeft, extras, food, slicks, missionOf,
  run(sec) { for (let i = 0; i < sec * 60; i++) step(STEP); } };
