import { R0, rr, ringPlace, drawPan, seek, nearest, clock } from './pan.js';
import { drawEgg } from '../shared.js';

// Rotten Egg. One egg is secretly rotten, and only its own phone says so. Every fresh egg it bumps turns rotten too
// and joins the hunt. The big screen says when it happens, but never to whom until the end.
// HIDE: everyone stands still and reads their phone. TELL: the pause between a bump and the news, so the bump itself gives nobody away.
const HIDE = 6, TIME = 22, TELL = 0.7, INCUBATE = 1.3, NEWS = 2.2, REVEAL = 3.8, GREEN = '#9bd12e';
const fresh = c => c.eggs().filter(p => !p.rot);

function spoil(c, p) {
  p.rot = true; p.rotT = c.G.slow; p.rotAt = c.playT; p.tell = 0;
  c.send(p, { t: 'fx', text: 'You got spoiled! Pass it on', hold: 2600 });
  // Every phone makes the same sound and buzz, so everyone looks down and nobody is given away. iPhones can't buzz at all.
  for (const q of c.eggs()) c.send(q, { t: 'buzz', p: [90, 50, 90], s: 'check' });
  c.G.pulse = 1; c.G.news = NEWS; c.sfx.check(); c.sync();
}
function finish(c) {
  for (const p of c.eggs()) if (p.tell > 0) spoil(c, p); // bumped at the last moment still counts
  const G = c.G, left = fresh(c);
  G.stage = 'reveal'; G.t = 0;
  G.winners = left.length ? left : [G.zero];
  for (const p of c.eggs()) if (p.rot) p.tint = GREEN; // only now does the screen give it away
  c.sfx.crack(); c.shake(10); c.sync();
}

function say(g, text, y, size, color) {
  g.textAlign = 'center'; g.lineJoin = 'round'; g.font = `400 ${size}px Titan, system-ui`; g.lineWidth = size / 5; g.strokeStyle = '#17120f';
  g.strokeText(text, 0, y); g.fillStyle = color; g.fillText(text, 0, y);
}
// The two jobs, side by side, while everyone reads their phone.
function card(g, x, t, bad) {
  g.save(); g.translate(x, 0);
  g.fillStyle = '#120a29aa'; rr(g, -160, -152, 320, 344, 30); g.fill();
  g.fillStyle = bad ? '#2c3d17' : '#4a3413'; rr(g, -160, -160, 320, 344, 30); g.fill();
  g.strokeStyle = bad ? GREEN : '#ffc21a'; g.lineWidth = 6; g.stroke();
  drawEgg(g, 0, -72 + Math.sin(t / 260 + (bad ? 2 : 0)) * 4, 52, bad ? GREEN : '#ffc21a', { mood: bad ? 'dash' : 'calm', look: [Math.sin(t / 500), 0] });
  if (bad) stink(g, 0, -72, t);
  say(g, bad ? 'Rotten' : 'Fresh', 44, 46, bad ? GREEN : '#ffc21a');
  g.fillStyle = '#fff6e6'; g.textAlign = 'center';
  g.font = '900 32px Nunito, system-ui'; g.fillText(bad ? 'Bump everyone' : 'Don\'t get bumped', 0, 92);
  g.font = '700 23px Nunito, system-ui'; g.fillText(bad ? 'Spoil them all to win' : 'Last until 0:00 to win', 0, 134);
  g.restore();
}
function stink(g, x, y, t) {
  g.strokeStyle = GREEN; g.lineWidth = 4; g.lineCap = 'round';
  for (const s of [-1, 0, 1]) { g.beginPath(); for (let i = 0; i <= 4; i++) { const yy = y - 58 - i * 6 - ((t / 30) % 6), xx = x + s * 20 + Math.sin(i * 1.6 + t / 160 + s) * 6; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); }
}

export default {
  id: 'rotten', name: 'Rotten Egg', controls: 'roll',
  blurb: 'One of you is secretly rotten. Your phone tells you if it\'s you. Fresh: don\'t get bumped. Rotten: bump everyone.',
  tip: 'Your role is coming. Keep it secret', ownStart: true, // the role comes first, then its own 3, 2, 1, Go!
  table: 'bg-alley',
  view: { w: R0 + 90, h: R0 + 74 },
  fill: n => Math.max(0, 3 - n),
  setup(c, list) {
    ringPlace(list);
    for (const p of list) { p.rot = false; p.rotT = p.tell = 0; }
    const zero = list[Math.floor(Math.random() * list.length)];
    if (zero) zero.rot = true; // the lobby preview can run with nobody in the room
    return { stage: 'hide', t: 0, crowd: list.length > 8, time: list.length > 8 ? 35 - list.length : TIME + Math.max(0, list.length - 4) * 2, slow: list.length > 8 ? list.length * .38 : INCUBATE, // the more eggs, the faster it spreads: slow it down in a crowd
      zero, winners: null, done: null, pulse: 0, news: 0, n: 4 };
  },
  step(c, dt, eggs) {
    const G = c.G;
    G.t += dt; G.pulse = Math.max(0, G.pulse - dt * 1.4); G.news = Math.max(0, G.news - dt);
    for (const p of eggs) p.rotT = Math.max(0, (p.rotT || 0) - dt);
    if (G.stage === 'hide') {
      const n = Math.ceil(HIDE - G.t);
      if (n < G.n && n > 0) { G.n = n; c.sfx.beep(false); }
      if (G.t >= HIDE) { G.stage = 'hunt'; G.t = 0; c.sfx.beep(true); c.flash('Go!', 'Fresh: run. Rotten: bump them.', 1300); c.sync(); }
      return;
    }
    if (G.stage === 'reveal') {
      for (const p of eggs) if (p.rot && Math.random() < 0.25) c.puff(p.x + (Math.random() - 0.5) * 50, p.y - 50, GREEN, 60);
      if (G.t >= REVEAL) G.done = G.winners;
      return;
    }
    G.time -= dt;
    for (const p of eggs) if (p.tell > 0 && (p.tell -= dt) <= 0) spoil(c, p);
    if (!fresh(c).length || G.time <= 0) finish(c);
  },
  onBump(c, p, q) {
    const G = c.G;
    if (G.stage !== 'hunt' || p.rot === q.rot) return;
    const from = p.rot ? p : q, to = p.rot ? q : p;
    if (from.rotT <= 0 && !to.tell) { to.tell = TELL; if (G.crowd) from.rotT = G.slow; } // in a crowd one egg can't spoil three in a row, and a freshly spoiled egg needs a moment before it can spread it
  },
  speed(c, p) { return c.phase === 'play' && c.G.stage === 'hide' ? 0 : p.rot ? 0.9 : 1; }, // rotten eggs are a touch slower, too little to spot, enough to give the fresh a chance
  contain(c, eggs) { c.wallCircle(eggs, R0); },
  over(c) { return c.G.done; },
  // Spoiled later ranks higher. The first rotten egg is judged on how much of the room it got.
  rank(c, p) { const G = c.G, n = c.eggs().length; return p === G.zero ? (c.eggs().filter(q => q.rot).length - 1) / Math.max(1, n - 1) * c.playT : p.rot ? p.rotAt : 1e9; },
  heat: c => c.G.stage === 'hide' ? 0 : c.G.time < 6 ? 1 : c.eggs().filter(p => p.rot).length / Math.max(1, c.eggs().length) * .7,
  nobody: 'Everyone went off!',
  hud(c) {
    const G = c.G, eggs = c.eggs(), bad = eggs.filter(p => p.rot).length;
    if (G.stage === 'hide') return `${c.solo ? 'Your role' : 'Check your phone!'}<small>${Math.max(1, Math.ceil(HIDE - G.t))}</small>`;
    return `<b style="color:${GREEN}">${bad} rotten</b> · ${eggs.length - bad} fresh<small>${G.stage === 'reveal' ? 'Time!' : clock(G.time)}</small>`;
  },
  status(c, p) {
    const G = c.G, role = p.rot ? 'rotten' : 'fresh', word = p.rot ? 'You\'re rotten!' : 'You\'re fresh!';
    if (G.stage === 'reveal') return { role, word: G.winners.includes(p) ? 'You did it!' : p.rot ? 'Rotten!' : 'Fresh!', status: p.rot ? 'Rotten' : 'Fresh', big: G.winners.includes(G.zero) ? `${G.zero.name} spoiled everyone!` : `It started with ${G.zero.name}` };
    if (p.rot) return { role, word, status: 'Rotten 🤢', big: G.stage === 'hide' ? 'Keep it secret. Bump everyone!' : G.crowd && p.rotT > 0 ? 'Recharging… act normal' : 'Bump the fresh eggs!' };
    return { role, word, status: 'Fresh', big: G.stage === 'hide' ? 'Someone here is rotten. Don\'t get bumped!' : 'Don\'t get bumped!' };
  },
  draw(c, g, t) {
    const G = c.G;
    drawPan(g, t, R0, false, 'lid');
    if (G.pulse > 0) { g.fillStyle = `rgba(155,209,46,${0.25 * G.pulse})`; g.beginPath(); g.arc(0, 0, R0, 0, 7); g.fill(); } // somebody, somewhere, just got spoiled
  },
  labelText: (c, p) => c.G.stage === 'reveal' && p === c.G.zero ? `${p.name} started it!` : null,
  drawTop(c, g, t) {
    const G = c.G;
    g.textAlign = 'center';
    if (G.stage === 'hide' && c.phase === 'play') {
      g.fillStyle = '#120a29b0'; g.beginPath(); g.arc(0, 0, R0, 0, 7); g.fill(); // the eggs wait in the dark while everyone reads
      const me = c.solo && c.eggs().find(p => !p.bot);
      say(g, me ? (me.rot ? 'You\'re rotten!' : 'You\'re fresh!') : 'Check your phone!', -196, 74, me && !me.rot ? '#ffc21a' : GREEN);
      if (!me || !me.rot) card(g, me ? 0 : -172, t, false);
      if (!me || me.rot) card(g, me ? 0 : 172, t, true);
    }
    if (G.stage === 'hunt' && G.news > 0) {
      const k = Math.min(1, (NEWS - G.news) * 7, G.news * 4);
      g.save(); g.globalAlpha = k; g.translate(0, R0 * .74); g.scale(.8 + .2 * k, .8 + .2 * k);
      say(g, 'Someone turned rotten!', 0, 56, GREEN);
      if (!c.solo) say(g, 'Is it you? Check your phone', 46, 30, '#fff6e6');
      g.restore();
    }
    if (G.stage === 'reveal') {
      for (const p of c.eggs()) if (p.rot) { // stink lines
        g.strokeStyle = GREEN; g.lineWidth = 4; g.lineCap = 'round';
        for (const s of [-1, 0, 1]) { g.beginPath(); for (let i = 0; i <= 4; i++) { const y = p.y - 104 - i * 9 - ((t / 30) % 9), x = p.x + s * 20 + Math.sin(i * 1.6 + t / 160 + s) * 6; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      }
      const n = fresh(c).length;
      say(g, n ? `${n} stayed fresh!` : `${G.zero.name} spoiled everyone!`, R0 * .78, 66, n ? '#ffc21a' : GREEN);
    }
  },
  bot(c, p) {
    const G = c.G, eggs = c.eggs();
    if (G.stage !== 'hunt') return seek(p, 0, 0, 0.2);
    if (p.rot) {
      const [foe, d] = nearest(p, eggs.filter(q => !q.rot));
      if (!foe) return seek(p, 0, 0, 0.3);
      if (d < 180 && p.cd <= 0 && Math.random() < 0.05) setTimeout(() => c.tryDash(p), 0);
      return seek(p, foe.x + foe.vx * 0.25, foe.y + foe.vy * 0.25, 0.8);
    }
    // A fresh bot can't tell who is rotten either, so it drifts to wherever the pan is emptiest.
    let fx = 0, fy = 0;
    for (const q of eggs) if (q !== p) { const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1, w = 1 / Math.max(60, d) ** 2; fx += dx / d * w; fy += dy / d * w; }
    const r = Math.hypot(p.x, p.y) || 1;
    if (r > R0 - 150) { const w = (r - (R0 - 150)) / 150 * 0.00016; fx -= p.x / r * w; fy -= p.y / r * w; } // but not into the rim, where it would be cornered
    const l = Math.hypot(fx, fy);
    return l < 1e-7 ? { x: 0, y: 0 } : { x: fx / l * 0.9, y: fy / l * 0.9 };
  },
};
