import { shuffled } from '../shared.js';
import { rr, clock } from './pan.js';
import { art, stage, prop, turnFrame } from '../art3d.js';
import { musicOn } from '../music.js';

// Chef's Looking. Race across the counter while the chef's back is turned. When the chef turns round,
// any egg still moving is caught and sent back to the start. First egg over the line wins.
const HW = 600, HH = 270, START = -HW + 70, FINISH = HW - 110, TIME = 60, SLOW = 0.38, STILL = 50, GRACE = 0.4, WARN = 0.75;
const say = (G, x, y, text, color = '#fff6e6') => G.fx.push({ x, y, text, color, t: 0 });

// Up to six eggs line up side by side. More than that stand in two rows, zigzag, so nobody starts on top of anybody.
function line(list) {
  const two = list.length > 6, gap = two ? (HH * 2 - 84) / (list.length - 1) : Math.min(150, (HH * 2 - 90) / list.length);
  (two ? shuffled(list) : list).forEach((p, i) => { p.x = START + (two && i % 2 ? 72 : 0); p.y = (i - (list.length - 1) / 2) * gap; p.vx = p.vy = 0; });
}
function turn(c, mode) {
  const G = c.G; G.mode = mode; G.t = 0; if (mode === 'warn') G.sung = G.len;
  if (mode === 'go') { G.len = 1.2 + Math.random() * 1.8; G.turns++; if (!musicOn()) c.sfx.beep(true); } // his song starts again: that is the signal
  else if (mode === 'warn') { G.len = WARN; c.sfx.creak(); for (const p of c.eggs()) { c.send(p, { t: 'buzz', p: [70] }); p.react = Math.random() < 0.16 ? 0.5 + Math.random() * 0.5 : Math.random() * 0.3; } }
  else { G.len = 1.5 + Math.random() * 1.3; c.sfx.stare(); }
  c.sync();
}

function note(g, t, quiet) { // he hums while his back is turned
  if (quiet) return;
  const u = (t / 1300) % 1;
  g.fillStyle = '#fff6e6'; g.globalAlpha = Math.sin(u * Math.PI); g.font = '700 38px system-ui'; g.textAlign = 'center'; g.fillText('♪', -92 + Math.sin(t / 200) * 8, -60 - u * 70); g.globalAlpha = 1;
}
function drawChef(g, t, G, vertical) {
  const x = HW + 96, look = G.mode === 'look', warn = G.mode === 'warn';
  const face = look ? 1 : warn ? Math.min(1, G.t / WARN) : 0; // 0 = back turned, 1 = staring at the eggs
  g.save();
  const bob = Math.sin(t / 300) * (look ? 0 : 4);
  if (vertical) {
    g.translate(0, -HW - 110 + bob);
    g.scale(.85,.85);
    g.beginPath(); g.rect(-160,-160,320,125+160); g.clip();
  } else g.translate(x,10+bob);
  if (prop(g, 'chefman', 0, 0, 1, Math.min(12, face * 12))) { note(g, t, look || warn); g.restore(); return; }
  g.fillStyle = '#f3ecd8'; rr(g, -70, 40, 140, 190, 50); g.fill();                   // coat
  g.fillStyle = '#d9d0b8'; for (const y of [90, 130, 170]) { g.beginPath(); g.arc(face > 0.5 ? -20 : 0, y, 6, 0, 7); g.fill(); }
  g.fillStyle = face > 0.5 ? '#f2b98a' : '#8a5a34'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill(); // face, or the back of the head
  if (face > 0.5) {
    const ex = vertical ? 5 : -18 * face;
    g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(ex + s * 22 - 6, -6, 15, 19, 0, 0, 7); g.fill(); }
    g.fillStyle = '#15112b'; for (const s of [-1, 1]) { g.beginPath(); g.arc(ex + s * 22 - 12, -4, 8, 0, 7); g.fill(); }
    g.strokeStyle = '#15112b'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(ex - 44, -34); g.lineTo(ex - 10, -24); g.moveTo(ex + 40, -34); g.lineTo(ex + 6, -24); g.stroke();   // angry brows
    g.beginPath(); g.moveTo(ex - 22, 30); g.quadraticCurveTo(ex - 6, 22, ex + 12, 30); g.stroke();
  }
  g.fillStyle = '#fff'; rr(g, -52, -78, 104, 36, 10); g.fill();                         // hat
  for (const [hx, hr] of [[-36, 34], [0, 42], [36, 34]]) { g.beginPath(); g.arc(hx, -104, hr, 0, 7); g.fill(); }
  note(g, t, look || warn);
  g.restore();
}

export default {
  id: 'chef', labelSide:true, name: 'Chef\'s Looking', controls: 'roll',
  blurb: 'Race across the counter while the chef\'s back is turned. When the chef looks, hold your phone flat and still: anyone moving goes back to the start.',
  tip: 'Tilt to run · freeze when the chef looks',
  table: 'bg-table',
  view: { w: HW + 190, h: HH + 80 },
  setup(c, list) { line(list); return { mode: 'go', t: 0, len: 2.4, time: TIME, turns: 0, fx: [], done: null }; },
  speed() { return SLOW; },
  step(c, dt, eggs) {
    const G = c.G;
    for (const f of G.fx) f.t += dt; G.fx = G.fx.filter(f => f.t < 1.2);
    G.t += dt; G.time -= dt;
    if (G.t >= G.len) turn(c, G.mode === 'go' ? 'warn' : G.mode === 'warn' ? 'look' : 'go');
    if (G.mode === 'look' && G.t > GRACE) for (const p of eggs) {
      if (Math.hypot(p.vx, p.vy) <= STILL || p.x <= START + 20) continue;
      for (let i = 0; i < 14; i++) c.puff(p.x, p.y, i % 2 ? '#ff5a4e' : '#fff6e6', 300);
      say(G, p.x, p.y - 60, eggs.length > 8 ? 'Moved!' : `${p.name} moved!`, '#ff5a4e');
      p.x = START; p.vx = p.vy = 0; c.sfx.fall(); c.shake(8);
      c.did('caught', p);
      c.send(p, { t: 'fx', text: 'Caught! Back to the start', buzz: [120, 60, 120], s: 'caught' });
    }
    const first = eggs.filter(p => p.x >= FINISH).sort((a, b) => b.x - a.x)[0];
    if (first) G.done = [first];
    else if (G.time <= 0) G.done = [...eggs].sort((a, b) => b.x - a.x).slice(0, 1); // out of time: whoever got furthest
  },
  contain(c, eggs) { c.wallRect(eggs, HW, HH); },
  over(c) { return c.G.done; },
  rank: (c, p) => p.x,
  heat: c => Math.max(0, ...c.eggs().map(p => (p.x - START) / (FINISH - START))),
  hush: c => c.G.mode === 'look', // musical statues: the band stops dead when the chef looks
  // He sings while his back is turned, and the long last note is always cut dead by his stare. A short turn is a fast song, and it creeps up in pitch.
  chant(c) { const G = c.G; return G.mode === 'look' ? null : { id: G.turns, up: Math.min(5, G.turns), long: (G.mode === 'go' ? G.len : G.sung) + WARN, at: G.mode === 'go' ? G.t / (G.len + WARN) : (G.sung + G.t) / (G.sung + WARN) }; },
  mood(c, p) { return c.G.mode === 'look' ? 'scared' : null; },
  hud(c) { const G = c.G; return `<b style="color:${G.mode === 'go' ? '#3df2a0' : '#ff5a4e'}">${G.mode === 'go' ? 'GO!' : 'FREEZE!'}</b><small>${clock(G.time)}</small>`; },
  status(c, p) { return c.G.mode === 'go' ? { big: 'GO! Tilt to run' } : { big: 'FREEZE! Hold still', hot: true }; },
  draw(c, g, t, vertical) {
    const G = c.G, stop = G.mode !== 'go';
    g.save();
    if (vertical) g.rotate(-Math.PI/2);
    const real = stage(g, 'chef');
    if (!real) { g.fillStyle = '#3b2a4f'; rr(g, -HW - 26, -HH - 26, HW * 2 + 52, HH * 2 + 52, 34); g.fill(); }
    g.save(); rr(g, -HW, -HH, HW * 2, HH * 2, 18); g.clip();
    if (!real) {
    for (let x = -HW, i = 0; x < HW; x += 90, i++) for (let y = -HH, j = 0; y < HH; y += 90, j++) { g.fillStyle = (i + j) % 2 ? '#efe6cf' : '#d8ccb0'; g.fillRect(x, y, 90, 90); } // kitchen tiles
    g.fillStyle = 'rgba(61,242,160,.22)'; g.fillRect(-HW, -HH, START + 50 + HW, HH * 2);            // start strip
    for (let y = -HH, j = 0; y < HH; y += 30, j++) for (let k = 0; k < 2; k++) { g.fillStyle = (j + k) % 2 ? '#15112b' : '#fff'; g.fillRect(FINISH + k * 30, y, 30, 30); } // finish line
    }
    if (stop) { g.fillStyle = `rgba(255,60,50,${G.mode === 'look' ? 0.2 + 0.06 * Math.sin(t / 90) : 0.1})`; g.fillRect(-HW, -HH, HW * 2, HH * 2); }
    g.restore();
    g.strokeStyle = stop ? '#ff5a4e' : '#3df2a0'; g.lineWidth = 10; rr(g, -HW, -HH, HW * 2, HH * 2, 18); g.stroke();
    g.restore();
    drawChef(g, t, G, vertical);
  },
  drawTop(c, g, t, vertical) {
    if (c.phase !== 'play') return;
    const G = c.G;
    g.textAlign = 'center';
    for (const f of G.fx) {
      g.globalAlpha = Math.max(0, 1 - f.t / 1.2); g.font = '800 26px Titan, system-ui';
      g.lineWidth = 6; g.strokeStyle = '#17120f'; const x = vertical ? f.y+60 : f.x, y = (vertical ? -f.x-60 : f.y) - f.t * 40;
      g.strokeText(f.text, x, y); g.fillStyle = f.color; g.fillText(f.text, x, y);
    }
    g.globalAlpha = 1;
    if (G.mode === 'warn' || (G.mode === 'go' && G.t < 0.6 && c.playT > 0.6)) { // the call, big, the moment it changes
      const stop = G.mode !== 'go';
      g.font = '800 96px Titan, system-ui'; g.lineWidth = 14; g.strokeStyle = '#17120f';
      g.strokeText(stop ? 'FREEZE!' : 'GO!', 0, 30); g.fillStyle = stop ? '#ff5a4e' : '#3df2a0'; g.fillText(stop ? 'FREEZE!' : 'GO!', 0, 30);
    }
  },
  bot(c, p) {
    const G = c.G;
    if (G.mode === 'go') return { x: 1, y: Math.sin((p.botWob = (p.botWob || Math.random() * 6) + 0.04)) * 0.25 };
    if ((G.mode === 'warn' ? G.t : WARN + G.t) < (p.react || 0)) return { x: 1, y: 0 }; // some bots are slow to notice
    return { x: 0, y: 0 };
  },
};
