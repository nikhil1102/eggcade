import { stage } from '../art3d.js';

// Shared bits for the games: the round frying pan, placement and bot steering.
export const R0 = 430;

export function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }

export function ringPlace(list, d = R0 * 0.58) {
  list.forEach((p, i) => {
    const a = (i / list.length) * Math.PI * 2 - Math.PI / 2;
    p.x = Math.cos(a) * d; p.y = Math.sin(a) * d;
  });
}

// Unit-ish steering vector towards (tx, ty) with a little wobble so bots look alive.
export function seek(p, tx, ty, strength = 0.85) {
  const dx = tx - p.x, dy = ty - p.y, l = Math.hypot(dx, dy) || 1;
  p.botWob = (p.botWob || Math.random() * 6) + 0.05;
  const w = 1 - strength;
  return { x: dx / l * strength + Math.sin(p.botWob) * w, y: dy / l * strength + Math.cos(p.botWob * 1.3) * w };
}

export function nearest(p, list) {
  let best = 1e9, hit = null;
  for (const q of list) { if (q === p) continue; const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < best) { best = d; hit = q; } }
  return [hit, best];
}

export const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// The round arenas share one shape: the pan on the hob, a dustbin lid, a barbecue and a picnic plate.
export function drawPan(g, t, panR = R0, hot = false, name = 'pan') {
  if (name !== 'pan' && stage(g, name)) return;
  if (drawPan3d(g, t, panR, hot)) return;
  for (let i = 0; i < 28; i++) { // burner flames peeking under the pan
    const a = i / 28 * Math.PI * 2, f = 0.6 + 0.4 * Math.sin(t / 90 + i * 1.7);
    g.fillStyle = `rgba(80,140,255,${0.25 * f})`;
    g.beginPath(); g.ellipse(Math.cos(a) * (R0 + 40), Math.sin(a) * (R0 + 40), 14 * f, 26 * f, a + Math.PI / 2, 0, 7); g.fill();
  }
  g.save(); g.rotate(Math.PI * 0.22); // handle
  g.fillStyle = '#26201d'; rr(g, R0 + 20, -34, 330, 68, 30); g.fill();
  g.fillStyle = '#3a312c'; rr(g, R0 + 40, -20, 290, 22, 11); g.fill();
  g.restore();
  const rim = g.createRadialGradient(-120, -160, 60, 0, 0, R0 + 50);
  rim.addColorStop(0, '#5a524d'); rim.addColorStop(1, '#1d1917');
  g.fillStyle = rim; g.beginPath(); g.arc(0, 0, R0 + 40, 0, 7); g.fill();
  if (hot) { // red-hot zone outside the safe circle
    const pulse = 0.6 + 0.4 * Math.sin(t / 120);
    const hg = g.createRadialGradient(0, 0, panR, 0, 0, R0);
    hg.addColorStop(0, `rgba(255,90,30,${0.95 * pulse})`); hg.addColorStop(1, 'rgba(120,20,0,.9)');
    g.fillStyle = hg; g.beginPath(); g.arc(0, 0, R0, 0, 7); g.fill();
  }
  const floor = g.createRadialGradient(-90, -110, 20, 0, 0, panR);
  floor.addColorStop(0, '#4a423d'); floor.addColorStop(0.7, '#2c2623'); floor.addColorStop(1, '#221d1b');
  g.fillStyle = floor; g.beginPath(); g.arc(0, 0, hot ? panR : R0, 0, 7); g.fill();
  if (hot) { g.strokeStyle = '#ffb36b'; g.lineWidth = 5; g.setLineDash([18, 14]); g.lineDashOffset = -t / 30; g.stroke(); g.setLineDash([]); }
  g.fillStyle = 'rgba(255,220,150,.07)'; g.beginPath(); g.ellipse(-120, -140, 200, 120, -0.5, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, R0 + 2, 0, 7); g.stroke();
}

function drawPan3d(g, t, panR, hot) {
  const glow = g.createRadialGradient(0, 14, R0 + 20, 0, 14, R0 + 150); // the burner
  glow.addColorStop(0, 'rgba(90,150,255,.5)'); glow.addColorStop(1, 'rgba(90,150,255,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(0, 14, R0 + 150, 0, 7); g.fill();
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * Math.PI * 2, f = .86 + .14 * Math.sin(t / 70 + i * 2.3) + .06 * Math.sin(t / 31 + i);
    g.save(); g.rotate(a); g.translate(R0 + 4, 4 * Math.cos(a)); // they lick up past the edge you could fall over
    for (const [w, h, c] of [[17, 80, 'rgba(60,110,255,.6)'], [11, 56, 'rgba(110,200,255,.85)'], [5, 34, 'rgba(255,214,150,.95)']]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, -w); g.quadraticCurveTo(h * f * .5, -w, h * f, 0); g.quadraticCurveTo(h * f * .5, w, 0, w); g.fill(); }
    g.restore();
  }
  if (!stage(g, 'pan')) return false;
  if (!hot) return true;
  const k = .75 + .25 * Math.sin(t / 120), hg = g.createRadialGradient(0, 0, Math.max(0, panR - 4), 0, 0, R0 + 8); // the metal glows from the rim in
  hg.addColorStop(0, `rgba(255,190,70,${.95 * k})`); hg.addColorStop(.18, `rgba(255,96,24,${.85 * k})`); hg.addColorStop(1, `rgba(214,24,30,${.8 * k})`);
  g.fillStyle = hg; g.beginPath(); g.arc(0, 0, R0 + 8, 0, Math.PI * 2); g.arc(0, 0, panR, Math.PI * 2, 0, true); g.fill(); // exact full turns, or a slice stays cold
  g.strokeStyle = '#ffe3a0'; g.lineWidth = 5; g.setLineDash([18, 14]); g.lineDashOffset = -t / 30; g.beginPath(); g.arc(0, 0, panR, 0, 7); g.stroke(); g.setLineDash([]);
  return true;
}

// Team games: red side wears warm colours, blue side wears cool ones, so nobody has to read a label to know who is with whom.
export const TEAM_TINTS = [['#ff5a4e', '#ff9f1c', '#ff6fb5', '#c9362b', '#ffd23f', '#ffb59e'], ['#3b8cff', '#33e1ff', '#8b7bff', '#2fc6a8', '#2350c8', '#b3d4ff']];
export function dress(list) { const n = [0, 0]; for (const p of list) if (p.team === 0 || p.team === 1) p.tint = TEAM_TINTS[p.team][n[p.team]++ % 6]; }
