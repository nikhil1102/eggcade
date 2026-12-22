import { R0, ringPlace, drawPan, seek, nearest, clock } from './pan.js';

// Rotten Egg. One egg is secretly rotten, and only its own phone says so. Every fresh egg it bumps turns rotten too,
// quietly, and joins the hunt. The big screen never shows who is who until the end.
const HIDE = 4, TIME = 22, INCUBATE = 2, REVEAL = 3.2, GREEN = '#9bd12e';
const fresh = c => c.eggs().filter(p => !p.rot);

function spoil(c, p) {
  p.rot = true; p.rotT = INCUBATE; p.rotAt = c.playT; // and no phone sound: it would give them away
  c.send(p, { t: 'fx', text: 'You got spoiled! Pass it on', buzz: [90, 50, 90] });
  c.G.pulse = 1; c.sfx.fall(); c.sync();
}
function finish(c) {
  const G = c.G, left = fresh(c);
  G.stage = 'reveal'; G.t = 0;
  G.winners = left.length ? left : [G.zero];
  for (const p of c.eggs()) if (p.rot) p.tint = GREEN; // only now does the screen give it away
  c.sfx.crack(); c.shake(10); c.sync();
}

export default {
  id: 'rotten', name: 'Rotten Egg', controls: 'roll',
  blurb: 'One of you is secretly rotten: check your phone. The rotten egg spoils everyone it bumps, and they join in. Stay fresh until the clock runs out.',
  tip: 'Look at your phone · trust nobody',
  view: { w: R0 + 90, h: R0 + 90 },
  fill: n => Math.max(0, 3 - n),
  setup(c, list) {
    ringPlace(list);
    for (const p of list) { p.rot = false; p.rotT = 0; }
    const zero = list[Math.floor(Math.random() * list.length)];
    if (zero) zero.rot = true; // the lobby preview can run with nobody in the room
    return { stage: 'hide', t: 0, time: TIME + Math.max(0, list.length - 4) * 2, zero, winners: null, done: null, pulse: 0 };
  },
  step(c, dt, eggs) {
    const G = c.G;
    G.t += dt; G.pulse = Math.max(0, G.pulse - dt * 2);
    for (const p of eggs) p.rotT = Math.max(0, (p.rotT || 0) - dt);
    if (G.stage === 'hide') { if (G.t >= HIDE) { G.stage = 'hunt'; G.t = 0; c.sfx.beep(true); c.sync(); } return; }
    if (G.stage === 'reveal') {
      for (const p of eggs) if (p.rot && Math.random() < 0.25) c.puff(p.x + (Math.random() - 0.5) * 50, p.y - 50, GREEN, 60);
      if (G.t >= REVEAL) G.done = G.winners;
      return;
    }
    G.time -= dt;
    if (!fresh(c).length || G.time <= 0) finish(c);
  },
  onBump(c, p, q) {
    const G = c.G;
    if (G.stage !== 'hunt' || p.rot === q.rot) return;
    const from = p.rot ? p : q, to = p.rot ? q : p;
    if (from.rotT <= 0) spoil(c, to); // a freshly spoiled egg needs a moment before it can spread it
  },
  speed(c, p) { return p.rot ? 0.9 : 1; }, // rotten eggs are a touch slower, too little to spot, enough to give the fresh a chance
  contain(c, eggs) { c.wallCircle(eggs, R0); },
  over(c) { return c.G.done; },
  // Spoiled later ranks higher. The first rotten egg is judged on how much of the room it got.
  rank(c, p) { const G = c.G, n = c.eggs().length; return p === G.zero ? (c.eggs().filter(q => q.rot).length - 1) / Math.max(1, n - 1) * c.playT : p.rot ? p.rotAt : 1e9; },
  heat: c => c.G.stage === 'hide' ? 0 : c.G.time < 6 ? 1 : c.eggs().filter(p => p.rot).length / Math.max(1, c.eggs().length) * .7,
  nobody: 'Everyone went off!',
  hud(c) {
    const G = c.G, eggs = c.eggs(), bad = eggs.filter(p => p.rot).length;
    if (G.stage === 'hide') return `${c.solo ? 'Your role' : 'Check your phone!'}<small>${Math.ceil(HIDE - G.t)}</small>`;
    return `<b style="color:${GREEN}">${bad} rotten</b> · ${eggs.length - bad} fresh<small>${G.stage === 'reveal' ? 'Time!' : clock(G.time)}</small>`;
  },
  status(c, p) {
    const G = c.G;
    if (G.stage === 'reveal') return { status: p.rot ? 'Rotten' : 'Fresh', big: G.winners.includes(G.zero) ? `${G.zero.name} spoiled everyone!` : `It started with ${G.zero.name}` };
    if (p.rot) return { status: 'Rotten 🤢', big: p === G.zero && G.stage === 'hide' ? 'YOU are the rotten egg. Keep it secret!' : 'You\'re rotten. Bump the fresh eggs!' };
    return { status: 'Fresh', big: G.stage === 'hide' ? 'You\'re fresh. Someone here is rotten…' : 'Stay fresh! Don\'t get bumped' };
  },
  draw(c, g, t) {
    const G = c.G;
    drawPan(g, t);
    if (G.pulse > 0) { g.fillStyle = `rgba(155,209,46,${0.25 * G.pulse})`; g.beginPath(); g.arc(0, 0, R0, 0, 7); g.fill(); } // somebody, somewhere, just got spoiled
  },
  drawTop(c, g, t) {
    const G = c.G;
    g.textAlign = 'center';
    if (!c.solo && G.stage === 'hide' && c.phase === 'play') {
      g.font = '800 64px Titan, system-ui'; g.lineWidth = 12; g.strokeStyle = '#17120f';
      g.strokeText('Look at your phone', 0, -10); g.fillStyle = GREEN; g.fillText('Look at your phone', 0, -10);
      g.font = '700 30px Nunito, system-ui'; g.lineWidth = 7; g.strokeText('One of you is rotten. Don\'t show anyone.', 0, 40); g.fillStyle = '#fff6e6'; g.fillText('One of you is rotten. Don\'t show anyone.', 0, 40);
    }
    if (G.stage === 'reveal') {
      for (const p of c.eggs()) if (p.rot) { // stink lines
        g.strokeStyle = GREEN; g.lineWidth = 4; g.lineCap = 'round';
        for (const s of [-1, 0, 1]) { g.beginPath(); for (let i = 0; i <= 4; i++) { const y = p.y - 104 - i * 9 - ((t / 30) % 9), x = p.x + s * 20 + Math.sin(i * 1.6 + t / 160 + s) * 6; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      }
      const z = G.zero;
      g.font = '800 24px Titan, system-ui'; g.lineWidth = 6; g.strokeStyle = '#17120f';
      g.strokeText('IT STARTED HERE', z.x, z.y + 76); g.fillStyle = GREEN; g.fillText('IT STARTED HERE', z.x, z.y + 76);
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
