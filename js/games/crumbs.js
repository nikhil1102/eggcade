import { R0, ringPlace, drawPan, seek, clock } from './pan.js';
import { art, stage, prop, turnFrame } from '../art3d.js';

const TIME = 45, MAX_CRUMBS = 45;

function drop(G, x, y, v, vx = 0, vy = 0, wait = 0) { G.crumbs.push({ x, y, v, vx, vy, wait, seed: Math.random() * 6 }); }
function scatter(G) { const a = Math.random() * 7, d = Math.sqrt(Math.random()) * (R0 - 50); return [Math.cos(a) * d, Math.sin(a) * d]; }

export default {
  id: 'crumbs', name: 'Crumb Grab', controls: 'roll',
  blurb: 'Grab the most crumbs in 45 seconds. Bump the others to make them spill. Golden crumbs are worth 5.',
  tip: 'Roll over crumbs · bump to make them spill',
  table: 'bg-picnic',
  view: { w: R0 + 110, h: R0 + 78 },
  setup(c, list) {
    ringPlace(list); list.forEach(p => { p.crumbs = 0; });
    const G = { crumbs: [], spawn: 0, every: 0.28 * Math.min(1, 8 / list.length), gold: 7, time: TIME };
    for (let i = 0; i < Math.max(14, list.length * 2); i++) drop(G, ...scatter(G), 1);
    return G;
  },
  step(c, dt, eggs) {
    const G = c.G, was = G.time;
    G.time -= dt;
    if (G.time < 5 && Math.ceil(was) !== Math.ceil(G.time) && G.time > 0) c.sfx.beep(false);
    G.spawn -= dt; G.gold -= dt;
    if (G.spawn <= 0 && G.crumbs.length < MAX_CRUMBS) { G.spawn = G.every; drop(G, ...scatter(G), 1); }
    if (G.gold <= 0) { G.gold = 9; drop(G, ...scatter(G), 5); }
    for (let i = G.crumbs.length - 1; i >= 0; i--) {
      const k = G.crumbs[i];
      k.wait -= dt; k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= 0.9; k.vy *= 0.9;
      const d = Math.hypot(k.x, k.y); if (d > R0 - 20) { k.x *= (R0 - 20) / d; k.y *= (R0 - 20) / d; }
      if (k.wait > 0) continue;
      for (const p of eggs) {
        if (Math.hypot(p.x - k.x, p.y - k.y) > c.EGG_R + (k.v > 1 ? 20 : 14)) continue;
        p.crumbs += k.v; G.crumbs.splice(i, 1);
        if (k.v > 1) { c.did('gold', p); c.sfx.join(); for (let s = 0; s < 10; s++) c.puff(k.x, k.y, '#ffc21a', 200); } else c.sfx.pick();
        break;
      }
    }
  },
  onBump(c, p, q, k, hard) {
    if (!hard || k < 0.3) return;
    for (const [a, b] of [[p, q], [q, p]]) {
      if (a.dashT > 0 && b.dashT <= 0) continue; // the one who charged keeps theirs
      const n = Math.min(a.crumbs, k > 0.55 ? 3 : 2);
      a.crumbs -= n;
      const dx = a.x - b.x, dy = a.y - b.y, l = Math.hypot(dx, dy) || 1;
      for (let i = 0; i < n; i++) drop(c.G, a.x, a.y, 1, (dx / l + Math.random() - 0.5) * 420, (dy / l + Math.random() - 0.5) * 420, 0.55);
    }
  },
  contain(c, eggs) { c.wallCircle(eggs, R0); },
  over(c) {
    if (c.G.time > 0) return null;
    const eggs = c.eggs(), top = Math.max(0, ...eggs.map(p => p.crumbs));
    return top > 0 ? eggs.filter(p => p.crumbs === top) : [];
  },
  rank: (c, p) => p.crumbs,
  heat: c => c.G.time < 10 ? 1 : (TIME - c.G.time) / 70,
  nobody: 'Nobody grabbed a crumb!',
  hud(c) { return clock(c.G.time); },
  draw(c, g, t) {
    drawPan(g, t, R0, false, 'plate');
    for (const k of c.G.crumbs) {
      const gold = k.v > 1, r = gold ? 18 + Math.sin(t / 150 + k.seed) * 2 : 11; // big enough to spot from the sofa
      g.fillStyle = 'rgba(8,3,26,.32)'; g.beginPath(); g.ellipse(k.x + 2, k.y + r * .7, r, r * .4, 0, 0, 7); g.fill();
      if (gold) { g.fillStyle = 'rgba(255,194,26,.25)'; g.beginPath(); g.arc(k.x, k.y, r + 12, 0, 7); g.fill(); }
      if (prop(g, gold ? 'gold' : 'crumb', k.x, k.y - (gold ? 4 : 0), gold ? r / 13 : 1.6, gold ? t / 90 : k.seed * 1.3)) continue;
      g.fillStyle = gold ? '#ffc21a' : '#e0a85a'; g.strokeStyle = gold ? '#fff6e6' : '#8a5a20'; g.lineWidth = gold ? 3 : 2;
      g.beginPath(); g.ellipse(k.x, k.y, r, r * 0.85, k.seed, 0, 7); g.fill(); g.stroke();
    }
  },
  badge: p => ({ x: p.x + 36, y: p.y - 44, w: 40 }), // name tags keep clear of the count
  drawTop(c, g) {
    g.textAlign = 'center'; g.font = '700 22px Nunito, system-ui';
    for (const p of c.eggs()) {
      g.fillStyle = '#ffc21a'; g.strokeStyle = '#17120f'; g.lineWidth = 3;
      g.beginPath(); g.arc(p.x + 36, p.y - 30, 19, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#17120f'; g.fillText(p.crumbs, p.x + 36, p.y - 22);
    }
  },
  status(c, p) { return { status: `${p.crumbs} crumb${p.crumbs === 1 ? '' : 's'}`, big: 'Grab the crumbs!' }; },
  bot(c, p) {
    let best = 1e9, k = null;
    for (const q of c.G.crumbs) { const d = Math.hypot(q.x - p.x, q.y - p.y) / q.v; if (q.wait <= 0 && d < best) { best = d; k = q; } }
    if (!k) return seek(p, 0, 0, 0.5);
    if (p.cd <= 0 && Math.random() < 0.012) setTimeout(() => c.tryDash(p), 0);
    return seek(p, k.x, k.y, 0.8);
  },
};
