// Party extras. Both start off, and with both off nothing in this file touches the game.
// SECRET MISSIONS (Party Mode): each phone gets a private job for the next game. The big screen only tells afterwards.
// REVENGE (games where you get knocked out): whoever is out can throw food at whoever is left.
import { portrait } from './illustrations.js';
import { art, prop } from './art3d.js';
import { drawEgg } from './shared.js';
import { R0 } from './games/pan.js';

export const extras = { missions: false, revenge: false };
export const BONUS = 3;
const pick = l => l[Math.floor(Math.random() * l.length)];

/* ---------- secret missions ---------- */
// One job per egg. "in" lists the games where the job can really be done and really be checked.
// "aim" finds the eggs it could be about (none: the job is not dealt), "ok" judges it when the game is over.
const ahead = (x, p, q) => x.place(p) < x.place(q);
const JOBS = {
  off: { in: ['rumble'], aim: x => x.foes, say: n => `Knock ${n} off the pan`, ok: (x, p, q) => x.count('off', p, q) > 0 },
  outlast: { in: ['rumble', 'pepper'], aim: x => x.foes, say: n => `Stay in longer than ${n}`, ok: ahead },
  stay: { in: ['rumble'], say: () => 'Stay on the pan for 30 seconds', ok: (x, p) => p.outAt === undefined || p.outAt >= 30 },
  pass: { in: ['pepper'], aim: x => x.foes, say: n => `Pass a hot pepper to ${n}`, ok: (x, p, q) => x.count('pass', p, q) > 0 },
  ahead: { in: ['crumbs', 'chef', 'curling'], aim: x => x.foes, say: n => `Finish ahead of ${n}`, ok: ahead },
  three: { in: ['rumble', 'rotten'], aim: x => x.foes.length > 2 ? [null] : [], say: () => 'Bump three different eggs', ok: (x, p) => x.foes(p).filter(q => x.count('bump', p, q)).length > 2 },
  hunt: { in: ['crumbs'], aim: x => x.foes, say: n => `Bump ${n} five times`, ok: (x, p, q) => x.count('bump', p, q) > 4 },
  pester: { in: ['rumble', 'butter', 'rotten'], aim: x => x.foes, say: n => `Bump ${n} twice`, ok: (x, p, q) => x.count('bump', p, q) > 1 },
  gold: { in: ['crumbs'], say: () => 'Grab two golden crumbs', ok: (x, p) => x.count('gold', p) > 1 },
  clean: { in: ['chef'], say: () => 'Pass halfway without ever being caught', ok: (x, p) => p.x > 0 && !x.count('caught', p) },
  goal: { in: ['butter'], say: () => 'Score a goal yourself', ok: (x, p) => x.count('goal', p) > 0 },
  shot: { in: ['tennis'], say: () => 'Win a point with your own shot', ok: (x, p) => x.count('shot', p) > 0 },
  hits: { in: ['tennis'], say: () => 'Hit the tomato four times', ok: (x, p) => x.count('hit', p) > 3 },
  beat: { in: ['tennis', 'butter'], aim: x => x.foes, say: n => `Beat ${n}’s team`, ok: ahead },
  shove: { in: ['curling'], aim: x => x.foes.filter(q => x.G.order.indexOf(q) < x.G.order.indexOf(x.me)), say: n => `Hit ${n}’s egg with yours`, ok: (x, p, q) => x.count('knock', p, q) > 0 },
  stop: { in: ['rumble', 'pepper', 'crumbs', 'chef', 'curling'], aim: x => x.foes.length > 1 && x.foes.length < 6 && x.leader ? x.foes.filter(q => q === x.leader) : [], say: n => `Don’t let ${n} win`, ok: (x, p, q) => x.place(q) !== 1 },
};
let jobs = new Map(), tally = new Map(), lastHit = new Map(), lastJob = new Map();
const key = (what, a, b) => `${what} ${a.pid}${b ? ` ${b.pid}` : ''}`;

export function dealMissions(game, c, list) {
  jobs = new Map(); tally = new Map(); lastHit = new Map();
  if (!extras.missions) return;
  const real = list.filter(p => !p.temp), top = Math.max(...real.map(p => p.score)), used = {};
  const leaders = real.filter(p => p.score === top && top > 0);
  for (const me of real) {
    const foes = real.filter(q => q !== me && (!game.teams || q.team !== me.team)), x = { me, foes, G: c.G, leader: leaders.length === 1 && leaders[0] };
    const open = Object.entries(JOBS).flatMap(([id, j]) => {
      if (!j.in.includes(game.id)) return [];
      const at = j.aim ? j.aim(x) : [null];
      return at.length ? [{ id, at }] : [];
    });
    if (!open.length) continue;
    // a mix across the room, and never the same job twice running for one egg
    const cost = o => (used[o.id] || 0) + (lastJob.get(me.pid) === o.id ? 2 : 0) + Math.random();
    const { id, at } = open.sort((a, b) => cost(a) - cost(b))[0];
    const people = at.filter(q => q && !q.bot), q = people.length && Math.random() < .6 ? pick(people) : pick(at); // friends are more fun to chase than bots
    used[id] = (used[id] || 0) + 1; lastJob.set(me.pid, id);
    jobs.set(me.pid, { id, me, target: q, text: JOBS[id].say(q?.name) });
  }
}
export const missionOf = p => jobs.get(p.pid);
export const clearMissions = () => jobs.clear();
// The games report what happened; nobody is told.
export function did(what, a, b) { if (extras.missions && a) { const k = key(what, a, b); tally.set(k, (tally.get(k) || 0) + 1); } }
// Two eggs hit hard. Whoever was moving into the other one did the bumping; it can be both.
export function bumped(p, q, nx, ny, now) {
  if (!extras.missions) return;
  for (const [a, b, into] of [[p, q, p.vx * nx + p.vy * ny], [q, p, -(q.vx * nx + q.vy * ny)]]) {
    if (into < 60) continue;
    blame(a, b, now);
    const k = key('last', a, b); if (now - (tally.get(k) ?? -9) < .4) continue; // one bump, not every step of it
    tally.set(k, now); did('bump', a, b);
  }
}
const blame = (a, b, now) => lastHit.set(b.pid, { by: a, now });
export function fell(p, now) { const h = lastHit.get(p.pid); if (h && now - h.now < 3 && h.by !== p) did('off', h.by, p); }

// Call once the places are known. Returns pid -> { text, ok }.
export function judgeMissions(entrants, placeOf) {
  const out = new Map(), x = { place: p => placeOf(p) ?? 99, count: (w, a, b) => tally.get(key(w, a, b)) || 0, foes: me => entrants.filter(q => q !== me) };
  for (const p of entrants) { const j = jobs.get(p.pid); if (j) out.set(p.pid, { ...j, ok: !!JOBS[j.id].ok(x, p, j.target) }); }
  return out;
}

/* the reveal: one row at a time, so every secret gets its moment */
const rowAt = i => .9 + i * .55;
export const SECRETS = n => rowAt(n - 1) + 2.8; // seconds
export const revealAt = i => rowAt(i) + .35;
export function showSecrets(el, rows) { // rows: [{ name, color, text, ok }]
  el.className = 'scores secrets'; el.hidden = false;
  el.innerHTML = `<h1>Secret missions</h1><p>Here’s what everyone was really up to</p><div class="split"><ul class="rows" style="--n:${rows.length}"></ul></div>`;
  const list = el.querySelector('ul');
  rows.forEach((r, i) => {
    const li = document.createElement('li');
    li.style.setProperty('--i', i); li.className = r.ok ? 'yes' : 'no';
    li.innerHTML = `<b></b><span></span><i>${r.ok ? '✓' : '✕'}</i><em>${r.ok ? `+${BONUS}` : '0'}</em>`;
    li.prepend(portrait(r.color));
    li.querySelector('b').textContent = r.name; li.querySelector('span').textContent = r.text; // names are typed by players: never as HTML
    list.append(li);
  });
  return { rows: [...list.children], oks: rows.map(r => r.ok) };
}
export function secretsAt(state, t, sfx) {
  state.rows.forEach((li, i) => {
    if (t >= rowAt(i) && !li.classList.contains('in')) { li.classList.add('in'); sfx.flip(i); }
    if (t >= revealAt(i) && !li.classList.contains('told')) { li.classList.add('told'); sfx.secret(state.oks[i]); }
  });
}

/* ---------- revenge ---------- */
export const REVENGE = ['rumble', 'pepper'];
const FLY = 1.05, REST = 5, OUT_WAIT = 1, SPLASH = 105, SHOVE = 300, SLICK_R = 82, SLICK_T = 4.5;
export const food = [], slicks = [], splats = [];
export function clearFood() { food.length = slicks.length = splats.length = 0; }
// Can this egg throw at all right now? null, or how long it still has to wait.
export function revengeOf(p, c, game) {
  if (!extras.revenge || c.solo || c.phase !== 'play' || !REVENGE.includes(game.id) || p.spectator || p.outAt === undefined || c.playT - p.outAt < OUT_WAIT - .15) return null;
  return { left: Math.max(0, (p.throwAt || 0) - c.playT), cd: p.throwCd || REST };
}
export function throwFood(p, m, c, game, view, name, color) {
  const r = revengeOf(p, c, game), { x, y } = m;
  if (!r || r.left > 0 || c.paused || !['tomato', 'butter'].includes(m.k) || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (c.eggs().length < 2) return false;
  const l = Math.hypot(x, y), k = R0 * (l > .97 ? .97 / l : 1), a = Math.atan2(p.y, p.x), out = Math.max(view.w, view.h) + 30;
  // The more eggs are out, the longer each one waits, so the last two always have room to play.
  const gone = [...c.players.values()].filter(q => q.outAt !== undefined && !q.spectator).length;
  p.throwCd = Math.max(REST, gone * 1.7); p.throwAt = c.playT + p.throwCd;
  food.push({ kind: m.k, by: p, name, color, t: 0, x: x * k, y: y * k, sx: Math.cos(a) * out, sy: Math.sin(a) * out, spin: Math.random() * 6 });
  c.sfx.whoosh();
  return true;
}
export function stepFood(dt, c) {
  for (let i = slicks.length - 1; i >= 0; i--) if ((slicks[i].t += dt) > SLICK_T) slicks.splice(i, 1);
  for (let i = splats.length - 1; i >= 0; i--) if ((splats[i].t += dt) > 2.2) splats.splice(i, 1);
  for (let i = food.length - 1; i >= 0; i--) {
    const f = food[i]; if ((f.t += dt) < FLY) continue;
    food.splice(i, 1);
    let hits = 0;
    const small = Math.max(.6, Math.min(1, (c.G.panR ?? R0) / R0)); // a gentler shove on a small pan
    for (const p of c.eggs()) {
      let dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy); if (d > SPLASH) continue;
      hits++;
      if (f.kind === 'butter') continue;
      if (d < 12) { dx = f.x - f.sx; dy = f.y - f.sy; d = Math.hypot(dx, dy) || 1; } // dead centre: it goes the way the tomato was flying
      const power = SHOVE * small * (1 - .45 * Math.min(1, Math.hypot(p.x - f.x, p.y - f.y) / SPLASH));
      p.vx += dx / d * power; p.vy += dy / d * power; p.hitT = .3; if (extras.missions) blame(f.by, p, c.playT);
      c.send(p, { t: 'hit', k: .7 });
    }
    if (f.kind === 'butter') { slicks.push({ x: f.x, y: f.y, t: 0, seed: f.spin }); if (slicks.length > 3) slicks.shift(); for (let k = 0; k < 10; k++) c.puff(f.x, f.y, '#ffe27a', 190); }
    else { splats.push({ x: f.x, y: f.y, t: 0, seed: f.spin }); for (let k = 0; k < 22; k++) c.puff(f.x, f.y, k % 3 ? '#ff4a3a' : '#ffd0a0', 330); c.shake(hits ? 9 : 4); }
    c.sfx.splat(); if (hits && f.kind === 'tomato') c.sfx.bonk(.6);
    c.send(f.by, { t: 'landed', k: f.kind, n: hits });
  }
}
// Bots that are out throw too, a little later and a little worse than a person would.
export function botThrow(p, c, game, view, name, color) {
  const r = revengeOf(p, c, game); if (!r) return;
  if (r.left > 0) { p.botThrowAt = 0; return; }
  p.botThrowAt ||= c.playT + .6 + Math.random() * 2.6;
  if (c.playT < p.botThrowAt) return;
  p.botThrowAt = 0;
  const q = pick(c.eggs()); if (!q) return;
  const miss = () => (Math.random() - .5) * 150;
  throwFood(p, { k: Math.random() < .65 ? 'tomato' : 'butter', x: (q.x + q.vx * .5 + miss()) / R0, y: (q.y + q.vy * .5 + miss()) / R0 }, c, game, view, name, color);
}
// How much grip an egg has. On butter you barely steer and hardly slow down.
export function gripOf(p) {
  for (const s of slicks) if (Math.hypot(p.x - s.x, p.y - s.y) < SLICK_R + 8 && s.t < SLICK_T - .3) return .28;
  return 1;
}
// A bot that sees the circle steps out of it, most of the time.
export function dodge(p, want) {
  for (const f of food) {
    if (FLY - f.t > .7) continue;
    f.seen ||= new Map(); if (!f.seen.has(p.pid)) f.seen.set(p.pid, Math.random() < .55);
    const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1;
    if (f.seen.get(p.pid) && d < SPLASH) { const back = Math.hypot(p.x, p.y) > R0 * .45 ? -.8 : 0, r = Math.hypot(p.x, p.y) || 1; return { x: dx / d + p.x / r * back, y: dy / d + p.y / r * back }; }
  }
  return want;
}

/* pictures. Under the eggs: butter, splashes, and the circle where the next throw lands. Over them: the food in the air. */
function blob(g, x, y, r, seed, sx = 1.18) {
  g.beginPath();
  for (let i = 0; i <= 44; i++) { const a = i / 44 * Math.PI * 2, q = r * (1 + .11 * Math.sin(a * 3 + seed) + .07 * Math.sin(a * 5 + seed * 2)); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q * sx, y + Math.sin(a) * q); }
  g.closePath(); g.fill();
}
export function drawButter(g, s) {
  const k = Math.min(1, s.t / .18), left = Math.min(1, (SLICK_T - s.t) / .8), r = SLICK_R * .88 * (.55 + .45 * k) * (.75 + .25 * left);
  g.save(); g.globalAlpha *= Math.max(0, left);
  g.fillStyle = 'rgba(70,38,0,.4)'; blob(g, s.x + 2, s.y + 7, r * 1.02, s.seed);
  const f = g.createRadialGradient(s.x - r * .4, s.y - r * .4, 4, s.x, s.y, r * 1.35);
  f.addColorStop(0, '#fff6bf'); f.addColorStop(.5, '#ffde62'); f.addColorStop(1, '#efae25'); g.fillStyle = f; blob(g, s.x, s.y, r, s.seed);
  g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(s.x - r * .48, s.y - r * .42, r * .3, r * .1, -.35, 0, 7); g.fill();
  g.beginPath(); g.ellipse(s.x + r * .5, s.y + r * .28, r * .13, r * .05, -.35, 0, 7); g.fill();
  if (left > .6) prop(g, 'butterpat', s.x + 4, s.y - 4, .62 * (.4 + .6 * left), 5);
  g.restore();
}
export function drawUnder(g, t) {
  for (const s of splats) {
    const a = Math.min(1, (2.2 - s.t) / .9), k = Math.min(1, s.t / .12), r = 62 * (.5 + .5 * k);
    g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(60,0,0,.35)'; blob(g, s.x + 2, s.y + 6, r, s.seed, 1.1); g.fillStyle = '#e2301f'; blob(g, s.x, s.y, r, s.seed, 1.1); g.fillStyle = '#ff6a4a'; blob(g, s.x - 6, s.y - 6, r * .62, s.seed + 1, 1.1);
    for (let i = 0; i < 7; i++) { const q = s.seed + i * .9, d = r * (1.25 + .22 * Math.sin(i * 5 + s.seed)); g.fillStyle = '#e2301f'; g.beginPath(); g.arc(s.x + Math.cos(q) * d * 1.1, s.y + Math.sin(q) * d, 5 + 3 * Math.sin(i * 3 + 1), 0, 7); g.fill(); g.fillStyle = '#ffe2a8'; g.beginPath(); g.ellipse(s.x + Math.cos(q + .4) * r * .5, s.y + Math.sin(q + .4) * r * .45, 5, 3, q, 0, 7); g.fill(); }
    g.restore();
  }
  for (const s of slicks) drawButter(g, s);
  for (const f of food) {
    const u = f.t / FLY, r = 58 + 46 * (1 - u), c = f.kind === 'butter' ? '#ffd84a' : '#ff5a4e';
    g.save(); g.globalAlpha = Math.min(1, f.t * 8); g.translate(f.x, f.y + 26);
    g.fillStyle = `rgba(10,4,20,${.15 + .3 * u})`; g.beginPath(); g.ellipse(0, 0, 20 + 26 * u, 10 + 13 * u, 0, 0, 7); g.fill(); // its shadow
    g.lineWidth = 10; g.strokeStyle = 'rgba(15,6,30,.5)'; g.beginPath(); g.ellipse(0, 0, r, r * .6, 0, 0, 7); g.stroke();
    g.lineWidth = 6; g.strokeStyle = c; g.setLineDash([18, 12]); g.lineDashOffset = -t / 14; g.beginPath(); g.ellipse(0, 0, r, r * .6, 0, 0, 7); g.stroke();
    g.restore();
  }
}
const flight = (f, u) => { const top = Math.min(f.sy, f.y) - 170, v = 1 - u; return [v * v * f.sx + 2 * v * u * (f.sx + f.x) / 2 + u * u * f.x, v * v * f.sy + 2 * v * u * top + u * u * f.y]; };
export function drawOver(g, view, roundRect) {
  for (const f of food) {
    const u = f.t / FLY;
    for (let k = 1; k < 9; k++) { const v = u - k * .055; if (v < 0) break; const [x, y] = flight(f, v); g.fillStyle = `rgba(255,248,233,${.5 * (1 - k / 9)})`; g.beginPath(); g.arc(x, y, 9 - k * .8, 0, 7); g.fill(); }
    const [x, y] = flight(f, u), s = 1.5 - .3 * u;
    g.save(); g.translate(x, y);
    if (f.kind === 'butter') { if (!prop(g, 'butterpat', 0, 0, s * .95, f.t * 40)) { g.fillStyle = '#ffde62'; g.fillRect(-22, -15, 44, 30); } }
    else if (!prop(g, 'tomato', 0, 0, s, f.spin + f.t * 16)) { g.fillStyle = '#ff3b2e'; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill(); }
    g.restore();
    if (f.t < 1) { // whose throw it is, at the edge it came from
      const text = `${f.name}’s revenge!`; g.save(); g.font = '900 24px Nunito, system-ui'; g.textAlign = 'center';
      const w = g.measureText(text).width + 30, X = Math.max(-view.w + w / 2 + 8, Math.min(view.w - w / 2 - 8, f.sx)), Y = Math.max(-view.h + 14, Math.min(view.h - 54, f.sy + 58));
      g.globalAlpha = Math.min(1, f.t * 9, (1 - f.t) * 6); g.fillStyle = 'rgba(20,12,44,.92)'; roundRect(X - w / 2, Y, w, 40, 14); g.fill(); g.fillStyle = f.color; g.fillText(text, X, Y + 28); g.restore();
    }
  }
}

/* ---------- the two switches in the lobby ---------- */
export function paintExtras(root) { // little pictures: an egg in a mask, and a tomato on its way
  const [a, b] = root.querySelectorAll('canvas'); a.width = a.height = b.width = b.height = 160;
  const g = a.getContext('2d'), h = b.getContext('2d');
  drawEgg(g, 80, 84, 62, '#a96bff', { mood: 'calm' });
  g.fillStyle = '#17102e'; g.beginPath(); g.moveTo(14, 66); g.quadraticCurveTo(80, 52, 146, 66); g.quadraticCurveTo(140, 104, 108, 102); g.quadraticCurveTo(88, 100, 80, 88); g.quadraticCurveTo(72, 100, 52, 102); g.quadraticCurveTo(20, 104, 14, 66); g.fill();
  for (const x of [54, 106]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 80, 15, 10, x < 80 ? .12 : -.12, 0, 7); g.fill(); g.fillStyle = '#17102e'; g.beginPath(); g.arc(x + 5, 80, 6.5, 0, 7); g.fill(); }
  h.strokeStyle = '#fff8e9'; h.lineCap = 'round'; h.lineWidth = 7; for (const [x, y, l] of [[18, 116, 28], [30, 138, 24], [14, 92, 20]]) { h.globalAlpha = .55; h.beginPath(); h.moveTo(x, y); h.lineTo(x + l, y - l * .7); h.stroke(); } h.globalAlpha = 1;
  if (art('tomato')) prop(h, 'tomato', 94, 70, 2, 2); else { h.fillStyle = '#ff4a3a'; h.beginPath(); h.arc(94, 70, 48, 0, 7); h.fill(); }
}
