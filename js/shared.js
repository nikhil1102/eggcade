export const COLORS = [
  { name: 'Tomato', c: '#ff5a4e' }, { name: 'Blueberry', c: '#3b8cff' },
  { name: 'Basil', c: '#2fc66a' }, { name: 'Honey', c: '#ffc21a' },
  { name: 'Grape', c: '#a96bff' }, { name: 'Bubblegum', c: '#ff74c4' },
  { name: 'Mint', c: '#22d1c4' }, { name: 'Mango', c: '#ff8a2a' },
  { name: 'Coconut', c: '#f7f1e3' }, { name: 'Cocoa', c: '#9c5a35' },
  { name: 'Slushie', c: '#a8dcff' }, { name: 'Cherry', c: '#b0144f' },
];
export const MAX_PLAYERS = 12;

// The same colour, but light enough to read: names on a dark tag, dark words on a phone.
const lit = new Map();
export function bright(c) {
  if (!lit.has(c)) {
    let v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); const light = () => v[0] * .3 + v[1] * .59 + v[2] * .11;
    while (light() < 125) v = v.map(k => k + (255 - k) * .12);
    lit.set(c, `rgb(${v.map(Math.round)})`);
  }
  return lit.get(c);
}

// Fisher–Yates on a copy so seating order stays stable.
export function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i],copy[j]] = [copy[j],copy[i]];
  }
  return copy;
}

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

// Half the egg's outline, top to bottom, in units of its radius. The 3D shell is turned from the same curve,
// so rendered and painted eggs line up exactly under the same face.
export function eggProfile(n = 48) {
  const cut = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; }, out = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push([cut(0, .72, .98, .95, t), cut(-1.12, -1.12, -.1, .25, t)]); }
  for (let i = 1; i <= n; i++) { const t = i / n; out.push([cut(.95, .9, .5, 0, t), cut(.25, .82, .98, .98, t)]); }
  return out;
}
let shellArt = new Map(); // rendered shells by colour, once js/art3d.js has made them
export const setShells = m => { shellArt = m; };

// The painted shell, for phones and for screens without 3D: key light, deep side, bounce light, gloss.
function paintShell(g, r, color) {
  const path = () => {
    g.beginPath();
    g.moveTo(0, -r * 1.12);
    g.bezierCurveTo(r * 0.72, -r * 1.12, r * 0.98, -r * 0.1, r * 0.95, r * 0.25);
    g.bezierCurveTo(r * 0.9, r * 0.82, r * 0.5, r * 0.98, 0, r * 0.98);
    g.bezierCurveTo(-r * 0.5, r * 0.98, -r * 0.9, r * 0.82, -r * 0.95, r * 0.25);
    g.bezierCurveTo(-r * 0.98, -r * 0.1, -r * 0.72, -r * 1.12, 0, -r * 1.12);
  };
  const body = g.createRadialGradient(-r * .32, -r * .5, r * .05, -r * .05, -r * .05, r * 1.3);
  body.addColorStop(0, shade(color, .42)); body.addColorStop(.3, shade(color, .12)); body.addColorStop(.58, color); body.addColorStop(.84, shade(color, -.26)); body.addColorStop(1, shade(color, -.42));
  g.fillStyle = body; path(); g.fill();
  g.save(); path(); g.clip();
  const bounce = g.createRadialGradient(r * .3, r * 1.25, r * .1, r * .3, r * 1.1, r * .8); // light coming back up off the floor
  bounce.addColorStop(0, 'rgba(255,225,200,.42)'); bounce.addColorStop(1, 'rgba(255,225,200,0)'); g.fillStyle = bounce; g.fillRect(-r, 0, r * 2, r);
  const gloss = g.createLinearGradient(0, -r, 0, -r * .3); gloss.addColorStop(0, 'rgba(255,255,255,.85)'); gloss.addColorStop(1, 'rgba(255,255,255,.08)');
  g.fillStyle = gloss; g.beginPath(); g.ellipse(-r * .3, -r * .62, r * .15, r * .31, .62, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(-r * .54, -r * .2, r * .05, 0, 7); g.fill();
  g.restore();
  g.lineWidth = Math.max(1, r * .035); g.strokeStyle = shade(color, -.55); path(); g.stroke();
}

// Draws a cartoon egg seen from above-ish. mood: calm | dash | scared | out | win
export function drawEgg(g, x, y, r, color, { mood = 'calm', look = [0, 0], blink = false, squash = 0, cracked = 0, lean = 0 } = {}) {
  g.save();
  g.translate(x, y);
  const sx = 1 + squash, sy = 1 - squash * 0.6;
  // shadow
  g.fillStyle = 'rgba(8,3,26,.2)'; g.beginPath(); g.ellipse(r * 0.24, r * 0.99, r * 1.04 * sx, r * 0.33, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(8,3,26,.42)'; g.beginPath(); g.ellipse(r * 0.08, r * 0.93, r * 0.68 * sx, r * 0.18, 0, 0, 7); g.fill(); // darkest where it touches
  if (lean) { g.translate(0, r * .9); g.rotate(lean); g.translate(0, -r * .9); } // tips from where it stands
  g.scale(sx, sy);
  // shell: egg shape (narrower top)
  const shell = shellArt.get(color);
  if (shell) g.drawImage(shell.cv, shell.x * r, shell.y * r, shell.w * r, shell.h * r);
  else paintShell(g, r, color);
  // cracks
  if (cracked > 0) {
    g.strokeStyle = '#17102e'; g.lineWidth = r * 0.07; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-r * 0.8, -r * 0.2);
    [[-0.5, 0.05], [-0.3, -0.25], [-0.05, 0.05], [0.2, -0.22], [0.45, 0.06], [0.8, -0.15]].forEach(([a, b]) => g.lineTo(r * a, r * b));
    g.stroke();
  }
  // face
  const [lx, ly] = look;
  const ex = r * 0.3, ey = r * 0.02, er = r * (mood === 'scared' ? 0.2 : 0.16);
  for (const s of [-1, 1]) {
    if (mood === 'out') {
      g.strokeStyle = '#17102e'; g.lineWidth = r * 0.08;
      g.beginPath(); g.moveTo(s * ex - er, ey - er); g.lineTo(s * ex + er, ey + er); g.moveTo(s * ex + er, ey - er); g.lineTo(s * ex - er, ey + er); g.stroke();
    } else if (blink || mood === 'win') {
      g.strokeStyle = '#17102e'; g.lineWidth = r * 0.08; g.lineCap = 'round';
      g.beginPath();
      if (mood === 'win') g.arc(s * ex, ey + er * 0.4, er * 0.9, Math.PI * 1.1, Math.PI * 1.9);
      else { g.moveTo(s * ex - er, ey); g.lineTo(s * ex + er, ey); }
      g.stroke();
    } else {
      const px = s * ex + lx * er * 0.45, py = ey + ly * er * 0.45;
      if (mood === 'scared') { g.fillStyle = '#fff'; g.beginPath(); g.arc(s * ex, ey, er * 1.25, 0, 7); g.fill(); }
      g.fillStyle = '#17102e'; g.beginPath(); g.ellipse(px,py,er*.75,er*1.18,0,0,7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(px-er*.23,py-er*.39,er*.26,0,7); g.fill();
      if (mood === 'dash') { // angry brows
        g.strokeStyle = '#17102e'; g.lineWidth = r * 0.08; g.lineCap = 'round';
        g.beginPath(); g.moveTo(s * ex - er * 1.3 * s, ey - er * 1.9); g.lineTo(s * ex + er * 1.1 * s, ey - er * 1.3); g.stroke();
      }
    }
  }
  g.fillStyle = '#17102e'; g.strokeStyle = '#17102e'; g.lineWidth = r * 0.07; g.lineCap = 'round';
  g.beginPath();
  if (mood === 'scared') { g.ellipse(0, r * 0.38, r * 0.12, r * 0.16, 0, 0, 7); g.fill(); }
  else if (mood === 'out') { g.moveTo(-r * 0.16, r * 0.42); g.quadraticCurveTo(0, r * 0.3, r * 0.16, r * 0.42); g.stroke(); }
  else if (mood === 'dash') { g.moveTo(-r * 0.18, r * 0.36); g.lineTo(r * 0.18, r * 0.36); g.stroke(); }
  else if (mood === 'win') {
    g.moveTo(-r*.26,r*.27); g.quadraticCurveTo(0,r*.32,r*.26,r*.27);
    g.bezierCurveTo(r*.24,r*.75,-r*.24,r*.75,-r*.26,r*.27); g.fill();
    g.fillStyle='#ff6491'; g.beginPath(); g.ellipse(0,r*.51,r*.13,r*.055,0,0,7); g.fill();
  }
  else { g.arc(0, r * 0.26, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  // blush
  g.fillStyle = 'rgba(255,85,112,.7)';
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * r * 0.58, r * 0.26, r * 0.13, r * 0.08, 0, 0, 7); g.fill(); }
  g.restore();
}
