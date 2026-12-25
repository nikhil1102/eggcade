import { shuffled } from '../shared.js';
import { rr } from './pan.js';
import { art, stage, prop, turnFrame } from '../art3d.js';

// Egg Curling. One at a time, each player slides their egg down the counter toward a plate.
// Two swings: the first locks the aim, the second locks the power. Eggs knock each other about. Closest to the middle wins.
const HW = 600, HH = 210, R = 34, OX = -HW + 90, PX = HW - 190, AIM = 0.2, DRAG = 260, V0 = 420, V1 = 440;
const waits = G => G.order.length > 8 ? [5, 4] : [7, 5]; // seconds to aim and to pick the power. A long queue keeps moving
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;
const aimAt = t => AIM * Math.sin(t * 2.4);
const powAt = t => 0.5 - 0.5 * Math.cos(t * 3);
const dist = p => Math.hypot(p.x - PX, p.y);
const say = (G, x, y, text, color = '#fff6e6') => G.fx.push({ x, y, text, color, t: 0 });

function bench(G) { G.order.slice(G.stage === 'bench' ? 0 : G.idx + 1).forEach((p, i) => { p.x = -HW + 75 + i * Math.min(148, (HW * 2 - 150) / Math.max(1, G.order.length - 1)); p.y = -HH - 78; p.vx = p.vy = 0; }); }
function next(c) {
  const G = c.G;
  G.idx++;
  while (G.idx < G.order.length && !(G.order[G.idx].bot || G.order[G.idx].connected)) G.idx++; // skip anyone whose phone has dropped
  if (G.idx >= G.order.length) return score(c);
  const p = G.order[G.idx];
  G.stage = 'aim'; G.t = 0; G.aim = 0; G.power = 0.5; G.cur = p;
  p.x = OX; p.y = 0; p.vx = p.vy = 0; bench(G);
  if (p.bot) { // bots usually draw to the plate; if someone is sitting on it, they try to knock them off
    const best = G.live.slice().sort((a, b) => dist(a) - dist(b))[0], hit = best && dist(best) < 70 && Math.random() < 0.6;
    G.bot = { at: 0.8 + Math.random() * 0.9, aim: (hit ? Math.atan2(best.y, best.x - OX) : 0) + gauss() * 0.045, power: clamp((hit ? 0.8 : 0.62) + gauss() * 0.09, 0, 1) };
  }
  c.send(p, { t: 'buzz', p: [20, 40, 20], s: 'turn' }); c.sfx.pick(); c.sync();
}
function lockAim(c) { const G = c.G; G.stage = 'power'; G.t = 0; c.sfx.pick(); c.sync(); }
function launch(c) {
  const G = c.G, p = G.cur, v = V0 + V1 * G.power;
  p.vx = Math.cos(G.aim) * v; p.vy = Math.sin(G.aim) * v;
  G.live.push(p); G.stage = 'slide'; G.t = 0; G.rest = 0;
  c.sfx.whoosh(); c.sfx.pop(G.power, 0); c.sync();
}
function score(c) {
  const G = c.G;
  G.stage = 'score'; G.t = 0; G.cur = null;
  G.best = G.live.slice().sort((a, b) => dist(a) - dist(b))[0] || null;
  if (G.best) { c.sfx.point(); c.sfx.cheer(); for (let i = 0; i < 24; i++) c.puff(G.best.x, G.best.y, i % 2 ? '#ffc21a' : '#fff6e6', 320); }
  c.sync();
}

export default {
  id: 'curling', name: 'Egg Curling', controls: 'swing', zones: false, physics: false, eggR: R,
  blurb: 'Take turns sliding your egg down the counter. Swing once to lock your aim, swing again to lock your power. Closest to the middle of the plate wins.',
  tip: 'Swing to aim, swing again for power · or tap',
  table: 'bg-table',
  view: { w: HW + 70, h: HH + 150 },
  setup(c, list) {
    const order = c.solo ? [...list] : shuffled(list);
    const G = { order, idx: -1, stage: 'bench', t: 0, aim: 0, power: 0.5, cur: null, live: [], fx: [], best: null, done: null, rest: 0, bot: null };
    bench(G);
    return G;
  },
  onSwing(c, p) {
    const G = c.G;
    if (p !== G.cur) return;
    if (G.stage === 'aim' && G.t > 0.4) { G.aim = aimAt(G.t); lockAim(c); }
    else if (G.stage === 'power' && G.t > 0.35) { G.power = powAt(G.t); launch(c); }
  },
  step(c, dt) {
    const G = c.G;
    for (const f of G.fx) f.t += dt; G.fx = G.fx.filter(f => f.t < 1.4);
    G.t += dt;
    if (G.stage === 'bench') { if (G.t > 0.6) next(c); return; }
    if (G.stage === 'aim') {
      const p = G.cur, gone = !p.bot && !p.connected;
      if (p.bot ? G.t > G.bot.at : G.t > (gone ? 1 : waits(G)[0])) { G.aim = p.bot ? clamp(G.bot.aim, -AIM, AIM) : aimAt(G.t); lockAim(c); }
    } else if (G.stage === 'power') {
      const p = G.cur, gone = !p.bot && !p.connected;
      if (p.bot ? G.t > 0.9 : G.t > (gone ? 1 : waits(G)[1])) { G.power = p.bot ? G.bot.power : 0.45 + Math.random() * 0.3; launch(c); }
    } else if (G.stage === 'slide') {
      let moving = false;
      for (const p of G.live) { // sliding on a smooth counter: a steady drag until it stops
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 0) { const ns = Math.max(0, sp - DRAG * dt); p.vx *= ns / sp; p.vy *= ns / sp; p.x += p.vx * dt; p.y += p.vy * dt; if (ns > 4) moving = true; }
      }
      for (let a = 0; a < G.live.length; a++) for (let b = a + 1; b < G.live.length; b++) { // egg knocks egg
        const p = G.live[a], q = G.live[b];
        let nx = q.x - p.x, ny = q.y - p.y; const d = Math.hypot(nx, ny);
        if (d >= R * 2 || d === 0) continue;
        nx /= d; ny /= d;
        const over = R * 2 - d; p.x -= nx * over / 2; p.y -= ny * over / 2; q.x += nx * over / 2; q.y += ny * over / 2;
        const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
        if (rel >= 0) continue;
        if (p === G.cur || q === G.cur) c.did('knock', G.cur, p === G.cur ? q : p);
        const j = -0.95 * rel; p.vx -= j * nx; p.vy -= j * ny; q.vx += j * nx; q.vy += j * ny;
        c.sfx.bonk(Math.min(1, -rel / 600)); c.shake(Math.min(12, -rel / 50));
        for (let i = 0; i < 8; i++) c.puff(p.x + nx * R, p.y + ny * R, '#ffe27a', 200);
      }
      for (const p of [...G.live]) if (Math.abs(p.y) > HH + 6 || p.x > HW + 6 || p.x < -HW - 6) { // over the edge of the counter
        G.live.splice(G.live.indexOf(p), 1); say(G, clamp(p.x, -HW + 90, HW - 90), clamp(p.y, -HH + 40, HH - 20), `${p.name} fell off!`, '#ff5a4e');
        c.send(p, { t: 'fx', text: 'Off the edge!', buzz: [120, 60, 120], s: 'caught' }); c.knockOut(p);
      }
      G.rest = moving ? 0 : G.rest + dt;
      if (G.rest > 0.5) next(c);
    } else if (G.stage === 'score' && G.t > 2.6) G.done = G.best ? [G.best] : [];
  },
  contain(c, eggs) { if (c.phase === 'lobby') c.wallRect(eggs, HW, HH); }, // in the lobby eggs roll about on the counter
  over(c) { return c.G.done; },
  rank: (c, p) => c.G.live.includes(p) ? -dist(p) : -1e4,
  heat: c => Math.max(0, c.G.idx) / c.G.order.length * .8,
  labelMax: (c, p) => p.y < -HH - 40 && c.G.order.length > 8 ? (HW * 2 - 150) / (c.G.order.length - 1) - 6 : 0,
  labelUnder(c, p) { return p.y < -HH - 40; }, // eggs waiting on the shelf: keep their names clear of the scoreboard
  nobody: 'Nobody stayed on the counter!',
  hud(c) {
    const G = c.G;
    if (G.stage === 'score') return 'Egg Curling<small>Measuring…</small>';
    const upcoming = G.order.slice(G.idx + 1).filter(p => p.connected);
    const aiming = G.stage === 'aim', choosing = aiming || G.stage === 'power';
    const turn = choosing ? (aiming ? 'Aim' : 'Power') + ' · ' + Math.max(0, Math.ceil(waits(G)[aiming ? 0 : 1] - G.t)) + 's' : 'Egg Curling';
    const next = upcoming[0]?.name.replace(/[<&]/g, '');
    return `${G.cur?.bot && choosing ? 'Bot throwing' : turn}<small>${upcoming.length + Number(choosing)} to throw${next ? ' · Next ' + next : ''}</small>`;
  },
  status(c, p) {
    const G = c.G;
    if (!p.alive || p.fall >= 0) return { big: 'Off the edge! Cheer them on' };
    if (G.stage === 'score') return { big: G.best ? `${G.best.name} is closest!` : 'Nobody stayed on!' };
    if (G.cur === p && G.stage === 'aim') return { big: 'Swing to lock your AIM', hot: true, status: 'Your throw' };
    if (G.cur === p && G.stage === 'power') return { big: 'Swing again for POWER', hot: true, status: 'Your throw' };
    const mine = G.order.indexOf(p) - G.idx;
    return { big: G.cur ? `${G.cur.name} is throwing` : 'Get ready…', status: mine > 0 ? (mine === 1 ? 'You\'re next' : `In ${mine} throws`) : G.live.includes(p) ? `${Math.round(dist(p) / 10)} from the middle` : '' };
  },
  mood(c, p) { const G = c.G; return G.stage === 'score' && p === G.best ? 'win' : G.cur === p && G.stage !== 'slide' ? 'dash' : null; },
  draw(c, g, t) {
    const G = c.G;
    if (!stage(g, 'curling')) {
    g.fillStyle = '#3d3157'; rr(g, -HW - 30, -HH - 150, HW * 2 + 60, HH * 2 + 180, 36); g.fill();           // cabinet
    const top = g.createLinearGradient(0, -HH, 0, HH); top.addColorStop(0, '#dfeaf2'); top.addColorStop(1, '#b9cbdb');
    g.fillStyle = top; rr(g, -HW, -HH, HW * 2, HH * 2, 20); g.fill();                                       // marble counter
    g.save(); rr(g, -HW, -HH, HW * 2, HH * 2, 20); g.clip();
    g.strokeStyle = 'rgba(120,140,170,.22)'; g.lineWidth = 3;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(-HW + i * 210 - 60, -HH); g.bezierCurveTo(-HW + i * 210 + 60, -60, -HW + i * 210 - 120, 80, -HW + i * 210 + 30, HH); g.stroke(); }
    for (const [r, col] of [[160, '#fff'], [158, '#3b8cff'], [112, '#fff'], [70, '#ff5a4e'], [26, '#fff']]) { g.fillStyle = col; g.beginPath(); g.arc(PX, 0, r, 0, 7); g.fill(); } // the plate
    g.strokeStyle = 'rgba(21,17,43,.25)'; g.lineWidth = 3; g.beginPath(); g.arc(PX, 0, 160, 0, 7); g.stroke();
    g.fillStyle = '#15112b'; g.beginPath(); g.arc(PX, 0, 5, 0, 7); g.fill();
    g.restore();
    g.strokeStyle = '#7f95ad'; g.lineWidth = 8; rr(g, -HW, -HH, HW * 2, HH * 2, 20); g.stroke();
    g.fillStyle = 'rgba(21,17,43,.35)'; rr(g, -HW, -HH - 120, HW * 2, 84, 16); g.fill();                    // the shelf where eggs wait
    }
    if (G.cur && (G.stage === 'aim' || G.stage === 'power')) {
      const a = G.stage === 'aim' ? aimAt(G.t) : G.aim, locked = G.stage === 'power';
      g.save(); g.translate(OX, 0); g.rotate(a);                                                            // the aim line sweeps until it is locked
      g.strokeStyle = locked ? '#ffc21a' : 'rgba(21,17,43,.7)'; g.lineWidth = locked ? 9 : 7; g.setLineDash(locked ? [] : [22, 16]); g.lineDashOffset = -t / 20;
      g.beginPath(); g.moveTo(R + 14, 0); g.lineTo(820, 0); g.stroke(); g.setLineDash([]);
      g.fillStyle = locked ? '#ffc21a' : '#15112b'; g.beginPath(); g.moveTo(860, 0); g.lineTo(816, -20); g.lineTo(816, 20); g.closePath(); g.fill();
      g.restore();
    }
    if (G.stage === 'score' && G.best) { // the measuring tape
      g.strokeStyle = '#ffc21a'; g.lineWidth = 6; g.setLineDash([12, 8]); g.beginPath(); g.moveTo(PX, 0); g.lineTo(G.best.x, G.best.y); g.stroke(); g.setLineDash([]);
    }
  },
  drawTop(c, g, t) {
    const G = c.G, p = G.cur;
    g.textAlign = 'center';
    if (p && (G.stage === 'aim' || G.stage === 'power')) {
      const word = p.bot ? 'Lining up…' : G.stage === 'aim' ? 'Lock aim' : 'Lock power', y = p.y - R - 70;
      g.font = '800 30px Titan, system-ui'; g.lineWidth = 8; g.strokeStyle = '#17120f'; g.strokeText(word, p.x + 40, y); g.fillStyle = '#ffc21a'; g.fillText(word, p.x + 40, y);
      if (G.stage === 'power') { // power bar: the green band is the plate, the red end sends you off the far edge
        const w = 300, x = OX - 40, yb = HH - 44, v = powAt(G.t);
        g.fillStyle = '#15112b'; rr(g, x - 6, yb - 6, w + 12, 40, 14); g.fill();
        g.fillStyle = '#4a4270'; rr(g, x, yb, w, 28, 9); g.fill();
        g.fillStyle = '#3df2a0'; g.fillRect(x + w * 0.52, yb, w * 0.2, 28);
        g.fillStyle = '#ff5a4e'; g.fillRect(x + w * 0.78, yb, w * 0.22, 28);
        g.fillStyle = '#fff6e6'; g.fillRect(x + w * v - 5, yb - 8, 10, 44);
      }
    }
    for (const f of G.fx) {
      g.globalAlpha = Math.max(0, 1 - f.t / 1.4); g.font = '800 26px Titan, system-ui';
      g.lineWidth = 6; g.strokeStyle = '#17120f'; g.strokeText(f.text, f.x, f.y - f.t * 40); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y - f.t * 40);
    }
    g.globalAlpha = 1;
    if (G.stage === 'score' && c.phase !== 'matchEnd') {
      const text = G.best ? `${G.best.name} is closest!` : 'Nobody stayed on!';
      g.font = '800 64px Titan, system-ui'; g.lineWidth = 12; g.strokeStyle = '#17120f'; g.strokeText(text, 0, -HH + 90); g.fillStyle = '#ffc21a'; g.fillText(text, 0, -HH + 90);
    }
  },
};
