import { R0, ringPlace, drawPan, seek, nearest } from './pan.js';

const PAN_MIN = 170, PAN_END = 40, SHRINK_AFTER = 20, SHRINK_RATE = 14, SUDDEN = 50;

const brink = (c, p) => { const d = Math.hypot(p.x, p.y), r = c.phase === 'lobby' ? R0 : c.G.panR; return Math.max(0, Math.min(1, (d - r + 85) / 70)); }; // 0 safe, 1 about to go

export default {
  id: 'rumble', name: 'Pan Rumble', controls: 'roll',
  blurb: 'Bump the other eggs off the hot pan. Last egg standing wins.',
  tip: 'Tilt to roll · tap to dash',
  table: 'bg-stove', fry: true,
  drop: (c, p) => Math.hypot(p.x, p.y) > R0 - 12, // past the metal you fall off it; on the red-hot part you fry where you stand
  // The camera moves in as the pan shrinks, so the last eggs standing are the biggest.
  view(c) { const r = c.phase === 'lobby' || c.phase === 'countdown' ? R0 : Math.max(210, c.G.panR); return { w: r + 90, h: r + 82 }; },
  setup(c, list) { ringPlace(list, list.length > 8 ? R0 * .5 : undefined); return { panR: R0, crowd: list.length > 8 }; },
  punch: c => c.G.crowd ? Math.min(1, .35 + c.playT / 40) : 1, // in a big crowd the first hits are softer, or half the room is out before it has begun
  step(c, dt, eggs) {
    const G = c.G;
    // The pan shrinks, holds for a while, then closes right in, so a round can never stall.
    if (c.playT > SHRINK_AFTER) G.panR = Math.max(c.playT > SUDDEN ? PAN_END : PAN_MIN, G.panR - SHRINK_RATE * dt);
    for (const p of eggs) if (Math.hypot(p.x, p.y) > G.panR) c.knockOut(p);
    if (Math.random() < 0.3) c.bubble(G.panR);
  },
  // The pan has no wall, so nothing ever stops you at the edge. In the lobby you fall too, and pop straight back.
  contain(c, eggs) { if (c.phase === 'lobby') for (const p of eggs) if (Math.hypot(p.x, p.y) > R0) c.tumble(p); },
  teeter: (c, p) => c.phase === 'play' || c.phase === 'lobby' ? brink(c, p) : 0,
  status(c, p) { return p.alive && p.fall < 0 && brink(c, p) > .35 ? { big: 'Careful! The edge!', hot: true } : {}; },
  over(c) {
    const a = c.eggs();
    if (a.length <= 1) return a;
    // Two motionless eggs can touch exactly on the final rim. Award a draw.
    return c.playT >= 65 ? [] : null;
  },
  draw(c, g, t) { drawPan(g, t, c.G.panR, c.phase === 'play' && c.G.panR < R0); },
  rank: (c, p) => p.outAt ?? 1e9,
  heat: c => Math.max((R0 - c.G.panR) / 300, c.playT / 60),
  mood(c, p) { return (c.phase === 'play' || c.phase === 'lobby') && brink(c, p) > .1 ? 'scared' : null; },
  drawTop(c, g, t) { // sweat flies off an egg that is about to go
    if (c.phase !== 'play' && c.phase !== 'lobby') return;
    for (const p of c.eggs()) { const k = brink(c, p); if (k < .3) continue;
      for (const [i, s] of [[0, -1], [1, 1], [2, -1]]) { const u = (t / 420 + i / 3) % 1, x = p.x + s * (34 + u * 26), y = p.y - 34 - Math.sin(u * 2.6) * 26; g.globalAlpha = k * (1 - u); g.fillStyle = '#8fe4ff'; g.beginPath(); g.moveTo(x - s * 7, y - 9); g.quadraticCurveTo(x + 7, y + 1, x, y + 6); g.quadraticCurveTo(x - 7, y + 3, x - s * 7, y - 9); g.fill(); }
      g.globalAlpha = 1; }
  },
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
    const aim = p.lastIn || { x: 0, y: 0 }, al = Math.hypot(aim.x, aim.y) || 1, land = Math.hypot(p.x + (p.vx + aim.x / al * 680) * .36, p.y + (p.vy + aim.y / al * 680) * .36); // where a dash would carry it
    if (foe && best < 210 && p.cd <= 0 && land < panR - 40 && Math.random() < 0.07 && c.phase === 'play') setTimeout(() => c.tryDash(p), 0);
    return seek(p, tx, ty, 0.8);
  },
};
