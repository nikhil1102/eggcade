import { R0, ringPlace, drawPan, seek, nearest } from './pan.js';
import { prop } from '../art3d.js';

const fuseFor = n => n >= 4 ? 6 + Math.random() * 3 : 7 + Math.random() * 3;
const pepperCount = n => n >= 4 ? 2 : 1;
const holds = (G, p) => G.peppers.some(k => k.holder === p);

function give(c) {
  const G = c.G, eggs = c.eggs(), want = pepperCount(eggs.length);
  while (G.peppers.length < want) {
    const free = eggs.filter(p => !holds(G, p));
    if (!free.length) break;
    const h = free[Math.floor(Math.random() * free.length)], f = fuseFor(eggs.length);
    G.peppers.push({ holder: h, fuse: f, total: f, from: null, guard: 0, grace: 2.4 });
    c.send(h, { t: 'buzz', p: [60, 40, 60], s: 'hot' });
  }
  c.sfx.beep(true); c.sync();
}

export default {
  id: 'pepper', name: 'Hot Pepper', controls: 'roll',
  blurb: 'Watch for a burning pepper, or two with four or more eggs. Bump someone to pass it on. Holding it when it pops? You\'re out.',
  tip: 'Bump to pass the pepper',
  table: 'bg-deck', fry: true,
  view: { w: R0 + 90, h: R0 + 72 },
  setup(c, list) { ringPlace(list); return { peppers: [], wait: 0.8 }; },
  step(c, dt, eggs) {
    const G = c.G;
    if (eggs.length > 1 && G.peppers.length < (pepperCount(eggs.length))) { G.wait -= dt; if (G.wait <= 0) { give(c); G.wait = 1.2; } }
    for (const k of [...G.peppers]) {
      k.guard -= dt;
      const was = k.fuse; k.fuse -= dt;
      if (k.fuse < 3 && Math.floor(was * 3) !== Math.floor(k.fuse * 3)) c.sfx.beep(false);
      if (Math.random() < 0.5) c.puff(k.holder.x + 22, k.holder.y - 60, Math.random() < 0.5 ? '#ff8a2a' : '#ffc21a', 70);
      if (k.fuse <= 0) {
        for (let i = 0; i < 26; i++) c.puff(k.holder.x, k.holder.y, i % 2 ? '#ff5a2a' : '#ffc21a', 420);
        c.sfx.crack(); c.shake(14);
        c.knockOut(k.holder);
        G.peppers.splice(G.peppers.indexOf(k), 1); G.wait = 1.2;
      }
    }
  },
  onBump(c, p, q) {
    const G = c.G;
    for (const k of G.peppers) {
      if (k.holder !== p && k.holder !== q) continue;
      const to = k.holder === p ? q : p;
      if (holds(G, to) || (k.guard > 0 && k.from === to)) continue;
      k.from = k.holder; k.holder = to; k.guard = 0.6;
      // Give late catches a chance, with a fixed budget for the entire fuse.
      const extra = Math.min(k.grace, Math.max(0, 1.2 - k.fuse));
      k.fuse += extra; k.grace -= extra;
      c.did('pass', k.from, to);
      c.sfx.dash(); c.send(to, { t: 'buzz', p: [60, 40, 60], s: 'hot' }); c.sync();
      break;
    }
  },
  speed(c, p) { return holds(c.G, p) ? 1.08 : 1; },
  contain(c, eggs) { c.wallCircle(eggs, R0); },
  over(c) { const a = c.eggs(); return a.length <= 1 ? a : null; },
  nobody: 'Everyone got burned!',
  draw(c, g, t) {
    drawPan(g, t, R0, false, 'grill');
    const k = .1 + .05 * Math.sin(t / 420) + .03 * Math.sin(t / 137), f = g.createRadialGradient(0, 0, 40, 0, 0, R0); // the coals breathe
    f.addColorStop(0, `rgba(255,150,40,${k})`); f.addColorStop(1, 'rgba(255,60,10,0)'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, R0, 0, 7); g.fill();
  },
  badge: (p, c) => holds(c.G, p) ? { x: p.x, y: p.y - 150, w: 44, h: 84 } : null, // names keep clear of the pepper
  drawTop(c, g, t) {
    for (const k of c.G.peppers) {
      const h = k.holder, left = Math.max(0, k.fuse / k.total), fast = k.fuse < 3 ? 60 : 160;
      g.globalAlpha = 0.6 + 0.4 * Math.sin(t / fast);
      g.strokeStyle = '#ff5a2a'; g.lineWidth = 8; g.lineCap = 'round';
      g.beginPath(); g.arc(h.x, h.y, c.EGG_R + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); g.stroke();
      g.globalAlpha = 1;
      g.save(); g.translate(h.x, h.y - c.EGG_R - 88); g.rotate(-0.5 + Math.sin(t / 110) * 0.12);
      const f = 0.8 + 0.2 * Math.sin(t / 60);
      const real = prop(g, 'chilli', 0, 4, .56);
      if (real) { for (const [w, h, col] of [[11, 30, '#ff6a1a'], [7, 20, '#ffc21a'], [3.5, 11, '#fff3c4']]) { g.fillStyle = col; g.beginPath(); g.moveTo(5 - w, -40); g.quadraticCurveTo(5 - w, -40 - h * .5, 5 + Math.sin(t / 70) * 4, -40 - h * f); g.quadraticCurveTo(5 + w, -40 - h * .5, 5 + w, -40); g.arc(5, -40, w, 0, Math.PI); g.fill(); } g.restore(); continue; }
      g.fillStyle = '#ffc21a'; g.beginPath(); g.ellipse(0, -26 * f, 8 * f, 16 * f, 0, 0, 7); g.fill();
      g.fillStyle = '#e8281c'; g.strokeStyle = '#7a0e08'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(-10, -12); g.bezierCurveTo(-16, 6, -6, 22, 10, 30); g.bezierCurveTo(8, 12, 14, 0, 8, -12); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#2fc66a'; g.lineWidth = 5; g.beginPath(); g.moveTo(-1, -12); g.quadraticCurveTo(-2, -20, 5, -22); g.stroke();
      g.restore();
    }
  },
  hud(c) {
    const left = c.eggs().length, live = c.G.peppers.length; // no countdown: not knowing when it pops is the game
    return `${left} left<small>${live > 1 ? `${live} peppers burning` : live ? 'Pepper burning' : 'Get ready'}</small>`;
  },
  rank: (c, p) => p.outAt ?? 1e9,
  heat(c) { const n = Math.max(2, c.players.size); return (n - c.eggs().length) / (n - 1) + c.playT / 120; }, // never the fuse: that stays a secret
  mood(c, p) { return holds(c.G, p) ? 'scared' : null; },
  status(c, p) {
    if (!p.alive || p.fall >= 0) return { big: 'Burned! Cheer them on' };
    return holds(c.G, p) ? { big: 'YOU HAVE THE PEPPER! Bump someone!', status: 'HOT!' } : { big: 'Run from the pepper!' };
  },
  bot(c, p) {
    const G = c.G, eggs = c.eggs();
    const mine = G.peppers.find(k => k.holder === p);
    if (mine) {
      const [foe, d] = nearest(p, eggs.filter(q => !holds(G, q) && !(mine.guard > 0 && mine.from === q)));
      if (!foe) return seek(p, 0, 0);
      if (d < 190 && p.cd <= 0 && Math.random() < 0.06) setTimeout(() => c.tryDash(p), 0);
      return seek(p, foe.x + foe.vx * 0.25, foe.y + foe.vy * 0.25, 0.9);
    }
    const [hot, d] = nearest(p, G.peppers.map(k => k.holder));
    if (!hot) return seek(p, 0, 0, 0.3);
    const ax = (p.x - hot.x) / (d || 1), ay = (p.y - hot.y) / (d || 1); // run away, but hug the middle so we don't get cornered
    const pull = (Math.hypot(p.x, p.y) / R0) ** 2 * 1.6;
    if (d < 130 && p.cd <= 0 && Math.random() < 0.04) setTimeout(() => c.tryDash(p), 0);
    return seek(p, p.x + ax * 200 - p.x * pull, p.y + ay * 200 - p.y * pull, 0.85);
  },
};
