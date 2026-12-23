import { shuffled } from '../shared.js';
import { rr, seek, clock, dress } from './pan.js';
import { art, stage, prop, turnFrame } from '../art3d.js';

const HW = 540, HH = 310, GOAL = 135, BR = 28, WIN = 2, TIME = 60;
const TEAMS = [{ name: 'Red team', c: '#ff5a4e' }, { name: 'Blue team', c: '#3b8cff' }];

function place(list) {
  for (const t of [0, 1]) {
    const m = list.filter(p => p.team === t);
    m.forEach((p, j) => { p.x = (t ? 1 : -1) * HW * (m.length > 2 && j % 2 ? 0.68 : 0.45); p.y = (j - (m.length - 1) / 2) * Math.min(120, (HH * 2 - 100) / m.length); p.vx = p.vy = 0; });
  }
}

function goal(c, team) {
  const G = c.G, b = G.ball;
  G.score[team]++;
  if (b.by?.team === team) c.did('goal', b.by);
  c.sfx.win(); c.shake(10);
  for (let i = 0; i < 30; i++) c.puff(b.x, b.y, i % 2 ? '#ffe27a' : TEAMS[team].c, 420);
  if (G.score[team] >= WIN || G.time <= 0) G.done = team;
  else { c.flash('GOAL!', `${TEAMS[team].name} scores`, 1400); G.freeze = 1.5; }
  c.sync();
}

export default {
  id: 'butter', name: 'Butter Ball', controls: 'roll',
  teams: TEAMS.map(t => t.name), // the host pauses while either side has nobody who can play
  blurb: 'Two teams. Knock the slippery butter into the other team\'s goal. First to 2 goals wins. If overtime ends level, push the butter into their half to win.',
  tip: 'Push the butter into their goal',
  table: 'bg-table',
  view: { w: HW + 120, h: HH + 80 },
  fill: n => n % 2, // a bot evens out the teams
  setup(c, list) {
    const mix = c.solo ? [...list] : shuffled(list);
    mix.forEach((p, i) => { p.team = i % 2; p.keeper = p.bot && i >= 2 && i % 4 < 2; }); // a second bot on a team hangs back in goal
    dress(mix);
    place(list);
    return { ball: { x: 0, y: 0, vx: 0, vy: 0, rot: 0 }, score: [0, 0], time: TIME, freeze: 0, done: null, stuck: 0 };
  },
  step(c, dt, eggs) {
    const G = c.G, b = G.ball;
    const f = Math.exp(-0.4 * dt); b.vx *= f; b.vy *= f;
    b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vx * dt * 0.006;
    if (G.freeze > 0) { // celebrating a goal, then kick off again
      G.freeze -= dt; b.vx *= 0.9; b.vy *= 0.9;
      if (G.freeze <= 0) { place(eggs); Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0 }); }
      return;
    }
    G.time -= dt;
    if (G.time <= 0 && G.score[0] !== G.score[1]) { G.done = G.score[0] > G.score[1] ? 0 : 1; return; }
    if (G.time < -20) { G.done = b.x === 0 ? -1 : b.x > 0 ? 0 : 1; G.tie = true; return; } // still level after extra time: the side that has pushed the butter into the other half takes it
    let touched = false;
    for (const p of eggs) {
      let nx = b.x - p.x, ny = b.y - p.y; const d = Math.hypot(nx, ny), min = c.EGG_R + BR;
      if (d >= min || d === 0) continue;
      nx /= d; ny /= d; touched = true; b.by = p;
      const mp = p.dashT > 0 ? 2.2 : 1, mb = 0.32, inv = 1 / mp + 1 / mb, over = min - d;
      p.x -= nx * over / mp / inv; p.y -= ny * over / mp / inv; b.x += nx * over / mb / inv; b.y += ny * over / mb / inv;
      const rel = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
      if (rel >= 0) continue;
      const j = -1.9 * rel / inv;
      p.vx -= j / mp * nx; p.vy -= j / mp * ny; b.vx += j / mb * nx; b.vy += j / mb * ny;
      if (-rel > 160) c.sfx.bonk(Math.min(1, -rel / 800));
    }
    // Butter squashed against a wall by a scrum squirts back out into the middle.
    const pinned = touched && Math.hypot(b.vx, b.vy) < 160 && (Math.abs(b.y) > HH - BR - 10 || Math.abs(b.x) > HW - BR - 10);
    G.stuck = pinned ? G.stuck + dt : Math.max(0, G.stuck - dt * 2);
    if (G.stuck > 1) {
      G.stuck = 0;
      const a = Math.atan2(-b.y, -b.x) + (Math.random() - 0.5) * 1.6;
      b.vx = Math.cos(a) * 780; b.vy = Math.sin(a) * 780;
      c.sfx.dash(); for (let i = 0; i < 12; i++) c.puff(b.x, b.y, '#ffe27a', 260);
    }
    const sp = Math.hypot(b.vx, b.vy); if (sp > 1100) { b.vx *= 1100 / sp; b.vy *= 1100 / sp; }
    if (b.y < -HH + BR) { b.y = -HH + BR; b.vy = Math.abs(b.vy) * 0.85; }
    if (b.y > HH - BR) { b.y = HH - BR; b.vy = -Math.abs(b.vy) * 0.85; }
    const mouth = Math.abs(b.y) < GOAL - BR * 0.4;
    if (mouth && b.x < -HW - 4) return goal(c, 1);
    if (mouth && b.x > HW + 4) return goal(c, 0);
    if (!mouth) {
      if (b.x < -HW + BR) { b.x = -HW + BR; b.vx = Math.abs(b.vx) * 0.85; }
      if (b.x > HW - BR) { b.x = HW - BR; b.vx = -Math.abs(b.vx) * 0.85; }
    }
    if (Math.abs(b.x) > HW - BR - 6 && Math.abs(b.y) > HH - BR - 6) { b.vx -= Math.sign(b.x) * 300 * dt; b.vy -= Math.sign(b.y) * 300 * dt; } // never stuck in a corner
  },
  contain(c, eggs) { c.wallRect(eggs, HW, HH); },
  over(c) { return c.G.done == null ? null : c.eggs().filter(p => p.team === c.G.done); },
  heat: c => c.G.time < 10 ? 1 : (TIME - c.G.time) / 80,
  winLabel(c) { const G = c.G; return G.done === -1 ? null : G.tie ? `${TEAMS[G.done].name} (butter in ${TEAMS[1 - G.done].name.split(' ')[0]}'s half)` : TEAMS[G.done]?.name; },
  nobody: 'It\'s a draw!',
  hud(c) {
    const G = c.G;
    return `<b style="color:${TEAMS[0].c}">${G.score[0]}</b> – <b style="color:${TEAMS[1].c}">${G.score[1]}</b><small>${G.time > 0 ? clock(G.time) : `Next goal or territory · ${Math.max(0, Math.ceil(20 + G.time))}`}</small>`;
  },
  labelColor(c, p) { return TEAMS[p.team]?.c; },
  status(c, p) { const G = c.G; return { status: `${TEAMS[p.team]?.name || ''} · ${G.score[0]}–${G.score[1]}`, big: 'Tap to dash' }; },
  draw(c, g, t) {
    const G = c.G, b = G.ball;
    if (!stage(g, 'butter')) {
    g.fillStyle = '#1d1917'; rr(g, -HW - 34, -HH - 34, HW * 2 + 68, HH * 2 + 68, 46); g.fill();
    for (const s of [-1, 1]) { // goal pockets
      g.fillStyle = TEAMS[s < 0 ? 0 : 1].c; rr(g, s < 0 ? -HW - 58 : HW + 4, -GOAL, 54, GOAL * 2, 16); g.fill();
      g.fillStyle = 'rgba(0,0,0,.45)'; rr(g, s < 0 ? -HW - 48 : HW + 4, -GOAL + 10, 44, GOAL * 2 - 20, 10); g.fill();
    }
    const floor = g.createRadialGradient(-150, -120, 30, 0, 0, HW);
    floor.addColorStop(0, '#4a423d'); floor.addColorStop(0.7, '#2c2623'); floor.addColorStop(1, '#221d1b');
    g.fillStyle = floor; rr(g, -HW, -HH, HW * 2, HH * 2, 22); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, -HH); g.lineTo(0, HH); g.moveTo(90, 0); g.arc(0, 0, 90, 0, 7); g.stroke();
    for (const s of [-1, 1]) { g.strokeStyle = TEAMS[s < 0 ? 0 : 1].c; g.globalAlpha = 0.5; g.lineWidth = 6; g.beginPath(); g.moveTo(s * HW, -GOAL); g.lineTo(s * HW, GOAL); g.stroke(); g.globalAlpha = 1; }
    }
    for (const p of c.eggs()) { // team ring under each egg
      g.strokeStyle = TEAMS[p.team]?.c || '#fff'; g.lineWidth = 7; g.globalAlpha = 0.85;
      g.beginPath(); g.ellipse(p.x, p.y + c.EGG_R * 0.75, c.EGG_R * 1.15, c.EGG_R * 0.5, 0, 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(b.x + 4, b.y + BR * 0.8, BR, BR * 0.35, 0, 0, 7); g.fill();
    if (prop(g, 'butterpat', b.x, b.y, 1, turnFrame('butterpat', b.rot))) return;
    g.save(); g.translate(b.x, b.y); g.rotate(b.rot);
    g.fillStyle = '#ffe27a'; g.strokeStyle = '#c99a1a'; g.lineWidth = 4; rr(g, -BR, -BR * 0.85, BR * 2, BR * 1.7, 9); g.fill(); g.stroke();
    g.fillStyle = '#fff8d0'; rr(g, -BR * 0.7, -BR * 0.6, BR * 0.8, BR * 0.3, 4); g.fill();
    g.restore();
  },
  bot(c, p) {
    const b = c.G.ball, gx = p.team === 0 ? HW : -HW;
    const far = Math.hypot(b.x - p.x, b.y - p.y);
    if (p.keeper && far > 230) return seek(p, -gx * 0.82, Math.max(-GOAL, Math.min(GOAL, b.y)), 0.9);
    // Only the nearest teammate chases; the rest hang back in support so the game isn't one big scrum.
    const closer = c.eggs().filter(q => q.team === p.team && q !== p && !q.keeper && Math.hypot(b.x - q.x, b.y - q.y) < far).length;
    if (closer > 0 && far > 130) return seek(p, b.x - Math.sign(gx) * 190 * closer, b.y + (p.wing = p.wing || (Math.random() < 0.5 ? -1 : 1)) * 170, 0.8);
    let ux = gx - b.x, uy = -b.y; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
    const behind = (b.x - p.x) * ux + (b.y - p.y) * uy, side = Math.abs((b.x - p.x) * -uy + (b.y - p.y) * ux);
    if (behind > 10 && side < 55) { // lined up: drive through the butter
      if (behind < 150 && p.cd <= 0 && Math.random() < 0.06) setTimeout(() => c.tryDash(p), 0);
      return seek(p, b.x + ux * 60, b.y + uy * 60, 0.9);
    }
    const sgn = ((b.x - p.x) * -uy + (b.y - p.y) * ux) > 0 ? -1 : 1; // go round the butter, not through it
    const wide = behind < 10 ? 80 : 0;
    return seek(p, b.x - ux * 95 - uy * sgn * wide, b.y - uy * 95 + ux * sgn * wide, 0.88);
  },
};
