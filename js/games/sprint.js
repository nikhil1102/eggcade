import { rr } from './pan.js';

const START = -470, FIN = 470, LANE = 84, VMAX = 125, LIMIT = 40;

export default {
  id: 'sprint', name: 'Shake Sprint', controls: 'shake', physics: false, eggR: 32, labelSide: true,
  blurb: 'A race across the stove. Shake your phone as fast as you can to run. First egg over the line wins.',
  tip: 'Shake your phone to run!',
  view(c) { return { w: 610, h: Math.max(300, (c.G.n || 4) * LANE / 2 + 80) }; },
  setup(c, list) {
    list.forEach((p, i) => { p.lane = i; p.x = START; p.y = p.laneY = (i - (list.length - 1) / 2) * LANE; p.ran = 0; p.botS = 0.4 + Math.random() * 0.22; });
    return { n: list.length, done: null };
  },
  step(c, dt, eggs) {
    const G = c.G, home = [];
    for (const p of eggs) {
      const s = p.bot ? Math.max(0, p.botS + 0.14 * Math.sin(c.playT * 2.3 + p.lane * 2)) : c.shakeOf(p);
      p.vx += (s * VMAX - p.vx) * Math.min(1, 5 * dt); p.vy = 0;
      p.x += p.vx * dt; p.ran += p.vx * dt;
      p.y = p.laneY - Math.abs(Math.sin(p.ran * 0.09)) * 9 * Math.min(1, p.vx / 50); // little hops as it runs
      p.look = [1, 0];
      if (p.vx > 70 && Math.random() < 0.3) c.puff(p.x - 30, p.laneY + 22, '#fff6e6', 40);
      if (p.x >= FIN) home.push(p);
    }
    if (home.length) G.done = home;
    else if (c.playT > LIMIT) { const far = Math.max(...eggs.map(p => p.x)); G.done = eggs.filter(p => p.x === far); }
  },
  over(c) { return c.G.done; },
  hud() { return 'SHAKE!'; },
  status() { return { big: 'SHAKE!', status: 'Shake Sprint' }; },
  draw(c, g) {
    const n = c.G.n, top = -n * LANE / 2;
    g.fillStyle = '#1d1917'; rr(g, START - 90, top - 22, FIN - START + 180, n * LANE + 44, 26); g.fill();
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? '#2c2623' : '#38302c'; rr(g, START - 70, top + i * LANE + 4, FIN - START + 140, LANE - 8, 12); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(START + 36, top + 4, 5, n * LANE - 8);
    const sq = 14;
    for (let y = 0; y < (n * LANE - 8) / sq; y++) for (let x = 0; x < 3; x++) {
      g.fillStyle = (x + y) % 2 ? '#1b120c' : '#fff6e6';
      g.fillRect(FIN + 34 + x * sq, top + 4 + y * sq, sq, Math.min(sq, n * LANE - 8 - y * sq));
    }
  },
  drawTop(c, g) {
    g.strokeStyle = 'rgba(255,246,230,.55)'; g.lineWidth = 4; g.lineCap = 'round';
    for (const p of c.eggs()) {
      const k = Math.min(1, p.vx / VMAX); if (k < 0.45) continue;
      for (const dy of [-12, 2, 16]) { g.beginPath(); g.moveTo(p.x - 44, p.laneY + dy); g.lineTo(p.x - 44 - 40 * k, p.laneY + dy); g.stroke(); }
    }
  },
};
