import { R0, ringPlace, drawPan, seek, nearest } from './pan.js';

const PAN_MIN = 170, PAN_END = 40, SHRINK_AFTER = 20, SHRINK_RATE = 14, SUDDEN = 50;

export default {
  id: 'rumble', name: 'Pan Rumble', controls: 'roll',
  blurb: 'Bump the other eggs off the hot pan. Last egg standing wins.',
  tip: 'Tilt to roll · tap to dash',
  table: 'bg-stove', fry: true,
  // The camera moves in as the pan shrinks, so the last eggs standing are the biggest.
  view(c) { const r = c.phase === 'lobby' || c.phase === 'countdown' ? R0 : Math.max(210, c.G.panR); return { w: r + 90, h: r + 82 }; },
  setup(c, list) { ringPlace(list); return { panR: R0 }; },
  step(c, dt, eggs) {
    const G = c.G;
    // The pan shrinks, holds for a while, then closes right in, so a round can never stall.
    if (c.playT > SHRINK_AFTER) G.panR = Math.max(c.playT > SUDDEN ? PAN_END : PAN_MIN, G.panR - SHRINK_RATE * dt);
    for (const p of eggs) if (Math.hypot(p.x, p.y) > G.panR) c.knockOut(p);
    if (Math.random() < 0.3) c.bubble(G.panR);
  },
  contain(c, eggs, playing) { if (!playing) c.wallCircle(eggs, R0); }, // lobby and countdown: the rim is a wall
  over(c) {
    const a = c.eggs();
    if (a.length <= 1) return a;
    // Two motionless eggs can touch exactly on the final rim. Award a draw.
    return c.playT >= 65 ? [] : null;
  },
  draw(c, g, t) { drawPan(g, t, c.G.panR, c.phase === 'play' && c.G.panR < R0); },
  rank: (c, p) => p.outAt ?? 1e9,
  heat: c => Math.max((R0 - c.G.panR) / 300, c.playT / 60),
  mood(c, p) { return c.phase === 'play' && Math.hypot(p.x, p.y) > c.G.panR - 70 ? 'scared' : null; },
  bot(c, p) {
    const panR = c.G.panR, d = Math.hypot(p.x, p.y);
    const [foe, best] = nearest(p, c.eggs());
    let tx = 0, ty = 0;
    if (foe) { // aim past the foe, away from the centre, so bumps push it toward the edge
      const fd = Math.hypot(foe.x, foe.y) || 1;
      tx = foe.x + foe.x / fd * 70; ty = foe.y + foe.y / fd * 70;
    }
    const outward = (p.vx * p.x + p.vy * p.y) > 0;
    if (!foe || (d > panR - 95 && outward)) { tx = 0; ty = 0; }
    if (foe && best < 210 && p.cd <= 0 && d < panR - 70 && Math.random() < 0.07 && c.phase === 'play') setTimeout(() => c.tryDash(p), 0);
    return seek(p, tx, ty, 0.8);
  },
};
