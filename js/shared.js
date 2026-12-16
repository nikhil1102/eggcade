export const COLORS = [
  { name: 'Tomato', c: '#ff5a4e' }, { name: 'Blueberry', c: '#3b8cff' },
  { name: 'Basil', c: '#2fc66a' }, { name: 'Honey', c: '#ffc21a' },
  { name: 'Grape', c: '#a96bff' }, { name: 'Bubblegum', c: '#ff74c4' },
  { name: 'Mint', c: '#22d1c4' }, { name: 'Mango', c: '#ff8a2a' },
];
export const MAX_PLAYERS = 8;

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

// Draws a cartoon egg seen from above-ish. mood: calm | dash | scared | out | win
export function drawEgg(g, x, y, r, color, { mood = 'calm', look = [0, 0], blink = false, squash = 0, cracked = 0 } = {}) {
  g.save();
  g.translate(x, y);
  const sx = 1 + squash, sy = 1 - squash * 0.6;
  // shadow
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath(); g.ellipse(r * 0.12, r * 0.95, r * 0.9 * sx, r * 0.28, 0, 0, 7); g.fill();
  g.scale(sx, sy);
  // shell: egg shape (narrower top)
  const grd = g.createRadialGradient(-r * 0.35, -r * 0.55, r * 0.1, 0, 0, r * 1.35);
  grd.addColorStop(0, shade(color, 0.24)); grd.addColorStop(0.64, color);
  grd.addColorStop(0.65, shade(color, -0.16)); grd.addColorStop(1, shade(color, -0.23));
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(0, -r * 1.12);
  g.bezierCurveTo(r * 0.72, -r * 1.12, r * 0.98, -r * 0.1, r * 0.95, r * 0.25);
  g.bezierCurveTo(r * 0.9, r * 0.82, r * 0.5, r * 0.98, 0, r * 0.98);
  g.bezierCurveTo(-r * 0.5, r * 0.98, -r * 0.9, r * 0.82, -r * 0.95, r * 0.25);
  g.bezierCurveTo(-r * 0.98, -r * 0.1, -r * 0.72, -r * 1.12, 0, -r * 1.12);
  g.fill();
  g.lineWidth = Math.max(1.5, r * 0.085); g.strokeStyle = '#17102e'; g.stroke();
  // shine
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.beginPath(); g.ellipse(-r * 0.26, -r * 0.79, r * 0.085, r * 0.24, 0.69, 0, 7); g.fill();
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
