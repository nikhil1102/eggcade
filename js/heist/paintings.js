// The four paintings, painted here stroke by stroke.
import { picture, rnd } from './kit.js';

const TAU = Math.PI * 2;
// Brushwork: short strokes that take their colour from the picture under them.
function brush(g, w, h, n, len, wide, bend) {
  const src = g.getImageData(0, 0, w, h).data;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rnd(0, w), y = rnd(0, h), k = ((y | 0) * w + (x | 0)) * 4, j = rnd(-16, 16), a = bend(x / w, y / h) + rnd(-.3, .3), l = rnd(.5, 1) * len;
    g.strokeStyle = `rgba(${src[k] + j},${src[k + 1] + j},${src[k + 2] + j},.75)`; g.lineWidth = rnd(.5, 1) * wide;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5, y + Math.sin(a) * l * .5, x + Math.cos(a + .3) * l, y + Math.sin(a + .3) * l); g.stroke();
  }
}
function varnish(g, w, h) { const v = g.createRadialGradient(w / 2, h * .45, h * .2, w / 2, h / 2, h * .8); v.addColorStop(0, 'rgba(255,214,140,.08)'); v.addColorStop(1, 'rgba(34,16,4,.5)'); g.fillStyle = v; g.fillRect(0, 0, w, h); }
const oval = (g, x, y, a, b, r, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); };

function duchess(g, w, h) { // a very noble raccoon
  const b = g.createRadialGradient(w * .42, h * .36, 20, w / 2, h / 2, h * .75); b.addColorStop(0, '#7d5a2e'); b.addColorStop(1, '#1d120b'); g.fillStyle = b; g.fillRect(0, 0, w, h);
  g.fillStyle = '#6d1322'; g.beginPath(); g.moveTo(w * .06, h); g.bezierCurveTo(w * .12, h * .68, w * .34, h * .66, w * .5, h * .66); g.bezierCurveTo(w * .66, h * .66, w * .88, h * .68, w * .94, h); g.fill();
  g.fillStyle = '#8f2032'; g.beginPath(); g.moveTo(w * .4, h); g.lineTo(w * .46, h * .68); g.lineTo(w * .54, h * .68); g.lineTo(w * .6, h); g.fill();
  const cx = w * .5, cy = h * .4, r = w * .2;
  for (const s of [-1, 1]) { oval(g, cx + s * r * .86, cy - r * .92, r * .36, r * .42, s * .4, '#4b4540'); oval(g, cx + s * r * .86, cy - r * .86, r * .2, r * .26, s * .4, '#c9b7a4'); }
  oval(g, cx, cy, r * 1.16, r * 1.04, 0, '#8b8178'); // head
  for (const s of [-1, 1]) { oval(g, cx + s * r * .46, cy - r * .42, r * .5, r * .2, s * .3, '#ece2d2'); oval(g, cx + s * r * .56, cy - r * .02, r * .52, r * .3, s * .42, '#241d1b'); oval(g, cx + s * r * .84, cy + r * .42, r * .36, r * .26, -s * .6, '#d9cdbd'); }
  oval(g, cx, cy + r * .5, r * .44, r * .42, 0, '#efe6d8'); oval(g, cx, cy + r * .3, r * .15, r * .11, 0, '#120d0d');
  g.strokeStyle = '#3a2b25'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - r * .2, cy + r * .62); g.quadraticCurveTo(cx + r * .04, cy + r * .74, cx + r * .26, cy + r * .56); g.stroke(); // that smile
  for (const s of [-1, 1]) { oval(g, cx + s * r * .46, cy - r * .03, r * .15, r * .15, 0, '#0b0707'); oval(g, cx + s * r * .46 - 5, cy - r * .09, r * .05, r * .05, 0, '#fff6df'); }
  for (let ring = 2; ring >= 0; ring--) for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, R = r * (1 + ring * .2); oval(g, cx + Math.cos(a) * R * 1.02, h * .665 + Math.sin(a) * R * .32, r * .17, r * .13, a, i % 2 ? '#efe7d6' : '#cfc3ae'); } // ruff
  brush(g, w, h, 5200, 22, 6, (x, y) => Math.atan2(y - .42, x - .5) + 1.5);
  for (let i = 0; i < 13; i++) { const a = Math.PI * (.12 + .76 * i / 12); oval(g, cx + Math.cos(a) * r * 1.0, h * .73 + Math.sin(a) * r * .8, 7, 7, 0, '#f6eccf'); oval(g, cx + Math.cos(a) * r - 2, h * .73 + Math.sin(a) * r * .8 - 2, 2.5, 2.5, 0, '#fff'); }
  oval(g, cx, h * .73 + r * .93, 13, 16, 0, '#1f9a7c'); oval(g, cx - 4, h * .73 + r * .9, 4, 5, 0, '#b9ffe6');
}
function sea(g, w, h) { // moon over a rough sea
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0f1f45'); s.addColorStop(.42, '#3f6a94'); s.addColorStop(.55, '#e7b77c'); s.addColorStop(.56, '#1d4a63'); s.addColorStop(1, '#0a1f33'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  const m = g.createRadialGradient(w * .7, h * .24, 10, w * .7, h * .24, h * .34); m.addColorStop(0, '#fff6d8'); m.addColorStop(.17, '#ffedb8'); m.addColorStop(.2, 'rgba(255,226,160,.45)'); m.addColorStop(1, 'rgba(255,226,160,0)'); g.fillStyle = m; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) oval(g, rnd(0, w), h * rnd(.08, .46), rnd(60, 190), rnd(10, 30), rnd(-.1, .1), `rgba(${rnd(150, 235) | 0},${rnd(150, 200) | 0},${rnd(170, 205) | 0},.4)`);
  brush(g, w, h, 2600, 44, 9, (x, y) => y < .5 ? Math.sin(x * 9 + y * 14) * .5 : 0);
  for (let row = 0; row < 11; row++) { // waves
    const y0 = h * (.56 + row * .042), a = 5 + row * 3.6; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * .017 * (1.6 - row * .08) + row * 2.1) * a + Math.sin(x * .05 + row) * a * .3);
    g.lineTo(w, h); g.fillStyle = `rgb(${16 + row * 3},${62 + row * 5},${84 + row * 4})`; g.fill(); g.strokeStyle = `rgba(226,244,240,${.25 + row * .05})`; g.lineWidth = 2 + row * .5; g.stroke();
  }
  const bx = w * .33, by = h * .6; g.fillStyle = '#2a150d'; g.beginPath(); g.moveTo(bx - 92, by - 20); g.quadraticCurveTo(bx, by + 44, bx + 104, by - 32); g.lineTo(bx + 74, by + 26); g.lineTo(bx - 66, by + 28); g.fill();
  g.strokeStyle = '#2a150d'; g.lineWidth = 6; for (const [x, t] of [[-32, 176], [32, 206]]) { g.beginPath(); g.moveTo(bx + x, by); g.lineTo(bx + x + 6, by - t); g.stroke(); g.fillStyle = '#f0dcb4'; g.beginPath(); g.moveTo(bx + x + 8, by - t + 10); g.quadraticCurveTo(bx + x + 78, by - t * .5, bx + x + 8, by - 26); g.fill(); }
  for (let i = 0; i < 150; i++) oval(g, w * .7 + rnd(-1, 1) * rnd(10, 110), h * rnd(.565, .95), rnd(6, 26), rnd(1, 3), 0, 'rgba(255,236,184,.6)');
}
function shapes(g, w, h) { // something modern
  g.fillStyle = '#eee0c4'; g.fillRect(0, 0, w, h);
  const block = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)); g.fill(); };
  block('#1f4e79', [[0, .56], [.52, .34], [.7, 1], [0, 1]]); block('#d9402b', [[.38, .04], [.97, .2], [.6, .56]]); block('#e8a427', [[.55, .58], [1, .42], [1, .86], [.7, 1]]);
  g.globalCompositeOperation = 'multiply'; oval(g, w * .36, h * .36, w * .24, w * .24, 0, '#efb13a'); oval(g, w * .66, h * .7, w * .19, w * .19, 0, '#2d8a83'); oval(g, w * .24, h * .78, w * .12, w * .12, 0, '#d9402b'); g.globalCompositeOperation = 'source-over';
  g.strokeStyle = '#17130f'; g.lineWidth = 7; for (const [a, b, c, d] of [[.05, .92, .93, .07], [.12, .1, .82, .95], [.02, .3, .98, .5]]) { g.beginPath(); g.moveTo(a * w, b * h); g.lineTo(c * w, d * h); g.stroke(); }
  g.lineWidth = 3; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w * .78, h * .24, 22 + i * 13, .4, 3.6); g.stroke(); }
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((x + y) % 2) { g.fillStyle = '#17130f'; g.fillRect(w * .1 + x * 24, h * .5 + y * 24, 24, 24); }
  brush(g, w, h, 1500, 26, 4, () => .8);
}
function supper(g, w, h) { // still life: fruit, bread and one fish bone
  const b = g.createLinearGradient(0, 0, w, h); b.addColorStop(0, '#4a3a22'); b.addColorStop(1, '#130d0a'); g.fillStyle = b; g.fillRect(0, 0, w, h);
  g.fillStyle = '#5b3118'; g.fillRect(0, h * .7, w, h * .3); g.fillStyle = '#e4d8bd'; g.beginPath(); g.moveTo(w * .12, h * .72); g.lineTo(w * .78, h * .7); g.lineTo(w * .7, h * .95); g.lineTo(w * .55, h * .84); g.lineTo(w * .34, h * .98); g.fill();
  const globe = (x, y, r, a, c) => { const q = g.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); q.addColorStop(0, '#fff3cf'); q.addColorStop(.22, a); q.addColorStop(1, c); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  g.fillStyle = '#23423c'; g.beginPath(); g.moveTo(w * .2, h * .72); g.bezierCurveTo(w * .12, h * .5, w * .22, h * .44, w * .24, h * .24); g.lineTo(w * .32, h * .24); g.bezierCurveTo(w * .34, h * .44, w * .44, h * .5, w * .36, h * .72); g.fill(); oval(g, w * .24, h * .48, 9, 60, .1, 'rgba(210,255,236,.5)');
  globe(w * .47, h * .62, 62, '#e8932c', '#7c3a0c'); globe(w * .6, h * .64, 56, '#c5301f', '#4a0b0a'); globe(w * .72, h * .66, 50, '#d8b13a', '#6a4710'); globe(w * .54, h * .53, 50, '#a8302a', '#3f0a0c');
  for (let i = 0; i < 20; i++) globe(w * (.76 + rnd(0, .14)), h * (.66 + rnd(-.04, .12)), 17, '#6b4a8d', '#1e1030');
  brush(g, w, h, 4200, 20, 6, (x, y) => x * 4 + y * 3);
  g.strokeStyle = '#f3ecd9'; g.lineWidth = 6; g.beginPath(); g.moveTo(w * .28, h * .87); g.lineTo(w * .52, h * .8); g.stroke(); for (let i = 0; i < 7; i++) { const x = w * (.32 + i * .027), y = h * (.859 - i * .0077); g.lineWidth = 4; g.beginPath(); g.moveTo(x - 6, y - 20 + i); g.lineTo(x + 4, y); g.lineTo(x + 8, y + 20 - i); g.stroke(); } oval(g, w * .265, h * .875, 20, 14, -.2, '#f3ecd9');
}
export const PAINTINGS = [
  { name: 'The Duchess', w: 1.75, h: 2.25, paint: duchess }, { name: 'Moon Over Water', w: 2.35, h: 1.7, paint: sea },
  { name: 'Untitled No. 7', w: 1.95, h: 1.95, paint: shapes }, { name: 'A Late Supper', w: 2.3, h: 1.7, paint: supper },
].map(p => ({ ...p, make: () => picture(Math.round(p.w * 340), Math.round(p.h * 340), (g, w, h) => { p.paint(g, w, h); varnish(g, w, h); }) }));
