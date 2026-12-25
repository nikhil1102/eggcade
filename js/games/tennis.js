import { shuffled } from '../shared.js';
import { rr, dress } from './pan.js';
import { art, stage, prop, turnFrame } from '../art3d.js';

// Tomato Tennis. Two teams rally a cherry tomato over the net. Eggs run to the ball by themselves;
// the player's only job is to swing at the right moment. Each side hits in rotation, so 2 to 12 can play.
const HW = 540, HH = 290, WIN = 5, RUN = 430, WINDOW = 0.34, BOUNCE = 0.66, R = 34;
const TEAMS = [{ name: 'Red team', c: '#ff5a4e' }, { name: 'Blue team', c: '#3b8cff' }];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2; // roughly a bell curve, spread 1
const side = team => team ? 1 : -1; // red plays on the left, blue on the right
const usable = p => (p.bot || p.connected) && p.alive;

function nextUp(G, team) { // next hitter in the rotation, skipping anyone who has dropped out
  const list = G.teams[team];
  for (let i = 0; i < list.length; i++) { const p = list[G.rot[team]++ % list.length]; if (usable(p)) return p; }
  return list[0];
}
const say = (G, x, y, text, color, size = 30) => G.fx.push({ x, y, text, color, size, t: 0 });
const tell = (c, p, text, buzz) => c.send(p, { t: 'fx', text, buzz });

function ballAt(b) {
  const u = b.t / b.T, x = b.from.x + (b.to.x - b.from.x) * u, y = b.from.y + (b.to.y - b.from.y) * u;
  let h;
  if (b.kind === 'net') h = 60 * Math.sin(Math.PI * Math.min(u, 1) * 0.9) + 20 * (1 - u);
  else if (u < BOUNCE) { const v = u / BOUNCE; h = (150 - 70 * b.power) * 4 * v * (1 - v) + 30 * (1 - v); }
  else h = 60 * Math.sin(Math.PI * Math.min((u - BOUNCE) / (1 - BOUNCE), 1.25) * 0.8);
  return { x, y, h: Math.max(0, h), u };
}

// The one timing rule. How far off the perfect moment a swing arriving now would be judged
// (negative = early). A motion swing is felt a moment after it starts, and each player's steady
// lag (TV delay, Wi-Fi) is learned and taken out. The cue and the hit check both use this.
const MOTION_LAG = 0.06, CUE = 0.8; // the cue starts a little inside the early edge, so a swing sent the moment it shows still counts
function offBy(G, p, motion) {
  const raw = G.ball.t - (motion ? MOTION_LAG : 0) - G.ball.T;
  return { raw, d: p.bot ? raw : raw - 0.7 * (p.tOff || 0) };
}
// The kinds of swing this player might send. Bots tap. A phone can both tap and swing, so for a
// person the cue only shows while either kind, sent right then, would count.
const kinds = p => p.bot ? [false] : [false, true];

// Notify the receiver at both edges of the actionable window. The regular
// 400ms phone refresh can otherwise miss nearly the entire cue.
function ready(G) {
  if (G.phase === 'serve') return G.t > 0.35;
  const p = G.hitter;
  if (!p || G.phase !== 'fly' || G.ball?.kind !== 'in' || p !== G.ball.recv || p.lock > 0) return false;
  return kinds(p).every(m => { const { d } = offBy(G, p, m); return d >= -G.window * CUE && d <= G.window; });
}

function startServe(c) {
  const G = c.G;
  G.phase = 'serve'; G.t = 0; G.rally = 0; G.ball = null;
  G.hitter = nextUp(G, G.serveTeam);
  G.botAt = 0.9 + Math.random() * 0.8;
  c.send(G.hitter, { t: 'buzz', p: [20, 40, 20], s: 'turn' });
  c.sync();
}

// q is how well the swing was timed (1 = perfect). Timing alone decides whether the ball goes in; power decides how fast.
function launch(c, p, q, power, serve, early) {
  const G = c.G, other = 1 - p.team, so = side(other), recv = nextUp(G, other), old = G.ball;
  let kind = 'in';
  if (!serve && q < 0.2) kind = power > 0.55 ? 'out' : 'net'; // only a badly timed swing goes wrong: hard ones fly out, soft ones find the net
  let T = clamp((1.9 - 0.7 * power) * Math.pow(0.975, G.rally), 0.75, 1.9); // every hit of the rally is a little faster
  const from = old ? { x: old.to.x, y: old.to.y } : { x: p.x - side(p.team) * 30, y: p.y };
  let to, stretch = 0;
  if (kind === 'in') {
    const away = Math.abs(recv.y) < 40 ? (Math.random() < 0.5 ? -1 : 1) : -Math.sign(recv.y); // aim for the open court
    to = { x: so * (300 + Math.random() * 130), y: clamp(recv.y + away * q * 300 * (0.6 + 0.4 * power), -HH + 50, HH - 50) };
    const slack = T - Math.hypot(to.x - recv.x, to.y - recv.y) / RUN; // can the receiver get there comfortably?
    stretch = clamp(1 - slack / 0.3, 0, 1);
  } else if (kind === 'out') {
    to = Math.random() < 0.5 ? { x: so * (HW + 80 + Math.random() * 50), y: (Math.random() - 0.5) * HH * 1.6 }
      : { x: so * (240 + Math.random() * 220), y: (Math.random() < 0.5 ? -1 : 1) * (HH + 75) };
  } else { to = { x: side(p.team) * 12, y: from.y * 0.5 }; T *= 0.5; }
  const fire = kind === 'in' && !serve && q > 0.85 && power > 0.78;
  G.ball = { from, to, T, t: 0, kind, power, recv, by: p, fire, bounced: false, trail: [], why: early ? 'swung too early' : 'swung too late' };
  G.window = WINDOW * (1 - 0.4 * stretch); G.stretch = stretch;
  G.phase = 'fly'; G.rally++; G.hitter = kind === 'in' ? recv : null;
  if (recv.bot) { G.botAt = T + gauss() * (0.125 + 0.12 * stretch + 0.016 * G.rally); G.botPow = 0.45 + Math.random() * 0.45; }
  p.swingT = 0.28;
  c.did('hit', p);
  if (kind === 'in') c.send(recv, { t: 'buzz', p: 20 }); // a nudge in the hand: this one is yours
  c.sfx.pop(power, G.rally);
  if (fire) { G.slow = 0.1; c.shake(12); c.sfx.dash(); }
  c.sync();
}

function point(c, team, text, x, y, why) {
  const G = c.G;
  G.score[team]++;
  G.phase = 'dead'; G.t = 0; G.ball = null; G.hitter = null;
  G.call = { text, why, c: TEAMS[team].c, t: 0 };
  if (x != null) { G.splats.push({ x, y, r: 26 + Math.random() * 14, seed: Math.random() * 6 }); if (G.splats.length > 14) G.splats.shift(); c.sfx.splat(); }
  c.sfx.point();
  if (G.rally >= 6) c.sfx.cheer();
  for (let i = 0; i < 18; i++) c.puff(x ?? 0, y ?? 0, i % 2 ? '#e8281c' : TEAMS[team].c, 320);
  G.serveTeam = 1 - G.serveTeam;
  c.sync();
}

function swing(c, p, power, motion) {
  const G = c.G, b = G.ball;
  p.swingT = 0.28; // everyone's pan swings when they swing, turn or not
  if (G.phase === 'serve' && p === G.hitter && G.t > 0.35) return launch(c, p, 0.75, clamp(power, 0.35, 1), true);
  if (G.phase !== 'fly' || !b || b.kind !== 'in' || p !== b.recv || p.lock > 0) return;
  const { raw, d } = offBy(G, p, motion);
  if (d < -G.window) { // far too early: a whiff, and a short wait before the next try, so flailing doesn't pay
    p.lock = 0.7; b.whiff = true; c.sfx.whoosh(); say(G, p.x, p.y - 112, 'Too early!', '#fff6e6', 20); tell(c, p, 'Too early!');
    return;
  }
  if (d > G.window) return; // too late; the miss is called when the ball has gone past
  if (!p.bot) p.tOff = clamp((p.tOff || 0) + (raw - (p.tOff || 0)) * 0.2, -0.06, 0.2);
  const q = 1 - Math.abs(d) / G.window;
  const word = q > 0.8 ? 'PERFECT!' : q > 0.45 ? 'Good' : d < 0 ? 'Early' : 'Late';
  say(G, b.to.x, b.to.y - 112, word, q > 0.8 ? '#ffc21a' : '#fff6e6', q > 0.8 ? 32 : 22);
  tell(c, p, word, q > 0.8 ? [30, 30, 60] : 25);
  launch(c, p, q, power, false, d < 0);
}

function drawPan(g, x, y, ang, rim) { // every egg carries a little frying pan as a racket
  g.save(); g.translate(x, y); g.rotate(ang);
  g.strokeStyle = '#26201d'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 26); g.stroke();
  if (prop(g, 'racket', 0, 0)) { g.beginPath(); g.arc(0, -16, 22, 0, 7); g.strokeStyle = rim; g.lineWidth = 3.5; g.stroke(); g.restore(); return; }
  g.fillStyle = '#3a312c'; g.beginPath(); g.arc(0, -16, 21, 0, 7); g.fill();
  g.strokeStyle = rim; g.lineWidth = 4; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.ellipse(-6, -22, 8, 5, -0.5, 0, 7); g.fill();
  g.restore();
}
function drawTomato(g, x, y, r, spin) {
  if (prop(g, 'tomato', x, y, r / 17, turnFrame('tomato', spin))) return;
  const grd = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  grd.addColorStop(0, '#ff8a72'); grd.addColorStop(0.5, '#e8281c'); grd.addColorStop(1, '#9c120a');
  g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.save(); g.translate(x, y - r * 0.55); g.rotate(spin); g.fillStyle = '#2fc66a';
  for (let i = 0; i < 5; i++) { g.rotate(Math.PI * 2 / 5); g.beginPath(); g.ellipse(0, -r * 0.3, r * 0.14, r * 0.38, 0, 0, 7); g.fill(); }
  g.restore();
}

export default {
  id: 'tennis', name: 'Tomato Tennis', controls: 'swing', physics: false, eggR: R,
  teams: TEAMS.map(t => t.name), // the host pauses while either side has nobody who can play
  blurb: 'Two teams, one tomato. Your egg runs to the ball by itself. When it says SWING!, swing your phone or tap. First team to 5 points.',
  quick: 'Two teams, one tomato. Your egg runs to the ball by itself. When it says SWING!, swing your phone or tap. First team to 3 points.',
  tip: 'Swing when it says SWING! · or tap',
  table: 'bg-table',
  view: { w: HW + 110, h: HH + 90 },
  fill: n => n % 2, // a bot evens out the teams
  setup(c, list) {
    const mix = c.solo ? [...list] : shuffled(list), teams = [[], []];
    mix.forEach((p, i) => { p.team = i % 2; teams[p.team].push(p); });
    dress(mix);
    for (const t of [0, 1]) teams[t].forEach((p, j) => {
      const m = teams[t].length;
      p.hx = side(t) * (330 + (j % 2) * 90); p.hy = (j - (m - 1) / 2) * Math.min(170, (HH * 2 - 120) / m);
      p.x = p.hx; p.y = p.hy; p.swingT = 0; p.lock = 0;
    });
    const G = { teams, rot: [0, 0], score: [0, 0], phase: 'serve', t: 0, win: c.solo || c.quick ? 3 : WIN, serveTeam: c.solo || Math.random() < 0.5 ? 0 : 1, hitter: null, ball: null,
      rally: 0, splats: [], fx: [], call: null, slow: 0, done: null, window: WINDOW, stretch: 0, botAt: 1.2, botPow: 0.6 };
    G.hitter = nextUp(G, G.serveTeam);
    return G;
  },
  onSwing: swing,
  step(c, dt, eggs) {
    const G = c.G, b = G.ball;
    for (const f of G.fx) f.t += dt; G.fx = G.fx.filter(f => f.t < 1);
    if (G.call) G.call.t += dt;
    for (const p of eggs) { // eggs run on their own: the receiver to the ball, everyone else back to their spot
      const mine = G.phase === 'fly' && b.kind === 'in' && p === b.recv;
      let tx = mine ? b.to.x + side(p.team) * 26 : p.hx, ty = mine ? b.to.y : p.hy;
      if (!mine && G.phase === 'fly' && b.kind === 'in' && p.team === b.recv.team) { // teammates step out of the hitter's way
        const ax = p.hx - b.to.x, ay = p.hy - b.to.y, ad = Math.hypot(ax, ay);
        if (ad < 130) { const ux = ad > 1 ? ax / ad : 0, uy = ad > 1 ? ay / ad : 1; tx = b.to.x + ux * 130; ty = clamp(b.to.y + uy * 130, -HH + 40, HH - 40); }
      }
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), sp = Math.min(mine ? RUN : RUN * 0.55, d * 8);
      p.vx = d > 1 ? dx / d * sp : 0; p.vy = d > 1 ? dy / d * sp : 0;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const bp = b ? ballAt(b) : { x: 0, y: 0 }, lx = bp.x - p.x, ly = bp.y - p.y, ll = Math.hypot(lx, ly) || 1;
      p.look = [lx / ll, ly / ll];
      p.swingT = Math.max(0, (p.swingT || 0) - dt); p.lock = Math.max(0, (p.lock || 0) - dt);
    }
    const wasReady = ready(G);
    if (G.phase === 'serve') {
      G.t += dt;
      const h = G.hitter, gone = !usable(h) || (!h.bot && !h.connected);
      if (h.bot ? G.t > G.botAt : G.t > (gone ? 1.5 : 6)) launch(c, h, 0.75, h.bot ? 0.5 + Math.random() * 0.4 : 0.55, true); // nobody can stall a serve
    } else if (G.phase === 'fly') {
      const k = G.slow > 0 ? 0.2 : 1; G.slow -= dt; // a beat of slow motion on a smash
      b.t += dt * k;
      const pos = ballAt(b);
      b.trail.push([pos.x, pos.y - pos.h]); if (b.trail.length > 10) b.trail.shift();
      if (!b.bounced && b.kind !== 'net' && pos.u >= BOUNCE) { b.bounced = true; c.sfx.bounce(); for (let i = 0; i < 4; i++) c.puff(pos.x, pos.y, '#fff6e6', 60); }
      if (b.kind === 'in') {
        if (b.recv.bot && G.botAt != null && b.t >= G.botAt) { G.botAt = null; swing(c, b.recv, G.botPow, false); }
        else if (b.t > b.T + G.window + 0.12) { tell(c, b.recv, 'Missed!', [80, 40, 80]); c.did('shot', b.by); point(c, b.by.team, G.stretch > 0.6 ? 'Winner!' : 'Missed!', pos.x, pos.y, G.stretch > 0.6 ? `Too fast for ${b.recv.name}` : `${b.recv.name} ${b.whiff ? 'swung too early' : 'swung too late'}`); }
      } else if (pos.u >= 1) point(c, 1 - b.by.team, b.kind === 'out' ? 'OUT!' : 'NET!', b.to.x, b.to.y, `${b.by.name} ${b.why}`);
    } else { // a point was just scored
      G.t += dt;
      if (G.t > 1.5) { const w = G.score[0] >= G.win ? 0 : G.score[1] >= G.win ? 1 : null; if (w != null) G.done = w; else startServe(c); }
    }
    if (wasReady !== ready(G) && G.hitter && !G.hitter.bot) c.sync();
  },
  contain(c, eggs) { c.wallRect(eggs, HW, HH); },
  over(c) { return c.G.done == null ? null : c.eggs().filter(p => p.team === c.G.done); },
  heat: c => Math.max(c.G.rally / 9, Math.max(...c.G.score) / c.G.win * .7),
  winLabel(c) { return TEAMS[c.G.done]?.name; },
  labelColor(c, p) { return TEAMS[p.team]?.c; },
  mood(c, p) { const G = c.G; return G.phase === 'fly' && G.hitter === p ? 'dash' : G.phase === 'dead' && p.team === 1 - G.serveTeam ? null : null; },
  hud(c) {
    const G = c.G, mp = Math.max(...G.score) === G.win - 1 && G.score[0] !== G.score[1];
    return `<b style="color:${TEAMS[0].c}">${G.score[0]}</b> – <b style="color:${TEAMS[1].c}">${G.score[1]}</b><small>${G.rally >= 4 ? `Rally ${G.rally}` : mp ? 'Match point!' : `First to ${G.win}`}</small>`;
  },
  status(c, p) {
    const G = c.G, status = `${TEAMS[p.team]?.name || ''} · ${G.score[0]}–${G.score[1]}`;
    if (G.hitter === p) {
      if (!ready(G)) return { status, big: G.phase === 'serve' ? 'Your serve. Get ready…' : 'Your ball. Get ready…' };
      return { status, big: G.phase === 'serve' ? 'Swing to serve!' : 'Swing now!', hot:true };
    }
    if (G.phase === 'dead' && G.call) return { status, big: G.call.text };
    return { status, big: G.hitter ? `${G.hitter.name}'s ball` : 'Get ready…' };
  },
  draw(c, g, t) {
    const G = c.G, b = G.ball;
    // the court is a big wooden cutting board
    const real = stage(g, 'tennis');
    if (!real) {
    const wood = g.createLinearGradient(0, -HH, 0, HH); wood.addColorStop(0, '#c08a4e'); wood.addColorStop(1, '#8f5f2e');
    g.fillStyle = '#5b3a1a'; rr(g, -HW - 44, -HH - 44, HW * 2 + 88, HH * 2 + 88, 40); g.fill();
    g.fillStyle = wood; rr(g, -HW - 30, -HH - 30, HW * 2 + 60, HH * 2 + 60, 30); g.fill();
    g.strokeStyle = 'rgba(70,40,10,.18)'; g.lineWidth = 3;
    for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(-HW - 20, i * 66 + 12); g.bezierCurveTo(-200, i * 66 - 10, 200, i * 66 + 30, HW + 20, i * 66); g.stroke(); }
    for (const s of [-1, 1]) { g.fillStyle = TEAMS[s < 0 ? 0 : 1].c; g.globalAlpha = 0.13; g.fillRect(s < 0 ? -HW : 0, -HH, HW, HH * 2); g.globalAlpha = 1; }
    g.strokeStyle = 'rgba(255,246,230,.85)'; g.lineWidth = 5;
    g.strokeRect(-HW, -HH, HW * 2, HH * 2);
    g.beginPath(); for (const s of [-1, 1]) { g.moveTo(s * 250, -HH); g.lineTo(s * 250, HH); } g.moveTo(-250, 0); g.lineTo(250, 0); g.stroke();
    }
    for (const s of G.splats) { // where tomatoes have met their end
      if (Math.abs(s.x) > HW + 20 || Math.abs(s.y) > HH + 20) continue; // off the board: nothing there to splat on
      g.fillStyle = 'rgba(200,30,20,.75)'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 7); g.fill();
      for (let i = 0; i < 7; i++) { const a = s.seed + i * 0.9, d = s.r * (0.9 + (i % 3) * 0.35); g.beginPath(); g.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, s.r * 0.28, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,220,150,.8)'; for (let i = 0; i < 4; i++) { const a = s.seed * 2 + i * 1.7; g.beginPath(); g.ellipse(s.x + Math.cos(a) * s.r * 0.4, s.y + Math.sin(a) * s.r * 0.4, 3, 5, a, 0, 7); g.fill(); }
    }
    // the net
    if (!real) {
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 14; g.beginPath(); g.moveTo(8, -HH - 16); g.lineTo(8, HH + 16); g.stroke();
    g.strokeStyle = '#fff6e6'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, -HH - 18); g.lineTo(0, HH + 18); g.stroke();
    g.strokeStyle = 'rgba(40,25,10,.35)'; g.lineWidth = 2; g.beginPath(); for (let y = -HH; y <= HH; y += 22) { g.moveTo(-4, y); g.lineTo(4, y); } g.stroke();
    g.fillStyle = '#26201d'; for (const s of [-1, 1]) { g.beginPath(); g.arc(0, s * (HH + 20), 12, 0, 7); g.fill(); }
    }
    // a pool of light on the floor under whoever has to hit next
    if (G.hitter && G.phase !== 'dead') {
      const p = G.hitter, lamp = g.createRadialGradient(p.x, p.y + 10, 10, p.x, p.y + 10, 150);
      lamp.addColorStop(0, 'rgba(255,236,150,.5)'); lamp.addColorStop(1, 'rgba(255,236,150,0)');
      g.fillStyle = lamp; g.beginPath(); g.arc(p.x, p.y + 10, 150, 0, 7); g.fill();
    }
    // the timing ring: it shrinks onto the target, and the target lights up while a swing will count
    if (G.phase === 'fly' && b.kind === 'in') {
      const left = b.T - b.t, col = TEAMS[b.recv.team].c, now = ready(G);
      g.fillStyle = now ? 'rgba(255,194,26,.4)' : 'rgba(255,246,230,.12)'; g.beginPath(); g.arc(b.to.x, b.to.y, 52, 0, 7); g.fill();
      g.strokeStyle = now ? '#ffc21a' : '#fff6e6'; g.lineWidth = now ? 10 : 6; g.stroke();
      if (left > 0 && left < 1.1) { g.globalAlpha = Math.min(1, (1.1 - left) * 2.5); g.strokeStyle = col; g.lineWidth = 9; g.beginPath(); g.arc(b.to.x, b.to.y, 52 + left * 190, 0, 7); g.stroke(); g.globalAlpha = 1; }
    }
    for (const p of c.eggs()) { // team ring under each egg
      g.strokeStyle = TEAMS[p.team]?.c || '#fff'; g.lineWidth = 6; g.globalAlpha = 0.8;
      g.beginPath(); g.ellipse(p.x, p.y + R * 0.75, R * 1.15, R * 0.5, 0, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    if (b) { const pos = ballAt(b); g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(pos.x, pos.y + 14, 15, 7, 0, 0, 7); g.fill(); }
  },
  drawTop(c, g, t) {
    const G = c.G, b = G.ball;
    for (const p of c.eggs()) {
      const dir = -side(p.team), k = p.swingT > 0 ? 1 - p.swingT / 0.28 : 1; // pan sits on the net side and whips round on a swing
      drawPan(g, p.x + dir * (R + 8), p.y - 2, dir * (p.swingT > 0 ? -1.9 + k * 3.1 : 0.5), TEAMS[p.team]?.c || '#fff');
    }
    if (G.hitter && G.phase !== 'dead' && !c.paused) { // one word over the hitter's head says what to do right now (nothing while the game waits for players)
      const p = G.hitter, go = ready(G);
      const word = !go ? 'Wait…' : G.phase === 'serve' ? 'SERVE!' : 'SWING!', y = p.y - R - 66 - (go ? Math.abs(Math.sin(t / 90)) * 10 : 0);
      g.textAlign = 'center'; g.font = `800 ${go ? 44 : 24}px Titan, system-ui`; g.lineWidth = go ? 9 : 6; g.strokeStyle = '#17120f';
      g.strokeText(word, p.x, y); g.fillStyle = go ? '#ffc21a' : '#fff6e6'; g.fillText(word, p.x, y);
    }
    if (G.phase === 'serve' && G.hitter) { const p = G.hitter; drawTomato(g, p.x - side(p.team) * (R + 44), p.y - 26 - Math.abs(Math.sin(t / 170)) * 26, 15, t / 300); }
    if (b) {
      const pos = ballAt(b), r = 15 * (1 + pos.h / 320);
      b.trail.forEach(([x, y], i) => { // a comet tail; a smash sets it on fire
        g.globalAlpha = (i / b.trail.length) * (b.fire ? 0.7 : 0.25);
        g.fillStyle = b.fire ? (i % 2 ? '#ffc21a' : '#ff5a2a') : '#fff6e6';
        g.beginPath(); g.arc(x, y, r * (0.4 + 0.6 * i / b.trail.length) * (b.fire ? 1.3 : 0.8), 0, 7); g.fill();
      });
      g.globalAlpha = 1;
      drawTomato(g, pos.x, pos.y - pos.h, r, b.t * 9);
    }
    g.textAlign = 'center';
    for (const f of G.fx) {
      g.globalAlpha = 1 - f.t; g.font = `800 ${f.size}px Titan, system-ui`;
      g.lineWidth = 6; g.strokeStyle = '#17120f'; g.strokeText(f.text, f.x, f.y - f.t * 50); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y - f.t * 50);
    }
    g.globalAlpha = 1;
    if (G.phase === 'dead' && G.call && c.phase === 'play') { // the winner's banner needs this spot
      const s = Math.min(1, G.call.t * 6);
      g.font = `800 ${Math.round(92 * (0.6 + 0.4 * s))}px Titan, system-ui`;
      g.lineWidth = 12; g.strokeStyle = '#17120f'; g.strokeText(G.call.text, 0, 30); g.fillStyle = G.call.c; g.fillText(G.call.text, 0, 30);
      if (G.call.why) { g.font = '700 34px Nunito, system-ui'; g.lineWidth = 8; g.strokeText(G.call.why, 0, 88); g.fillStyle = '#fff6e6'; g.fillText(G.call.why, 0, 88); }
    }
  },
};
