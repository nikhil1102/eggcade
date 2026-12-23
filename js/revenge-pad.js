// The phone screen of an egg that is out: a small live pan to aim at, and two things to throw.
// The big screen decides what really happens; this only draws and asks.
import { load, art, prop } from './art3d.js';
import { drawEgg } from './shared.js';
import { R0 } from './games/pan.js';
import { drawButter } from './extras.js';

const FLY = 1.05;
export function setupRevenge(root, { send, sfx, buzz }) {
  const cv = root.querySelector('#map'), g = cv.getContext('2d'), title = root.querySelector('#revengeTitle'), text = root.querySelector('#revengeText');
  const ammo = [...root.querySelectorAll('[data-k]')];
  let on = false, kind = 'tomato', pan = 'pan', readyAt = 0, cd = 5, live = { r: 1, e: [], b: [] }, seen = new Map(), shot = null, wordUntil = 0, warmed = false;
  const K = 640 / 2 / (R0 + 24); // world units to canvas pixels: the whole rim fits

  function warm() {
    if (warmed) return; warmed = true;
    for (const n of ['pan', 'grill', 'tomato', 'butterpat']) load(n).then(paintAmmo);
  }
  function paintAmmo() {
    for (const b of ammo) {
      const c = b.querySelector('canvas').getContext('2d'); c.clearRect(0, 0, 128, 128);
      if (b.dataset.k === 'tomato') { if (!prop(c, 'tomato', 64, 66, 2.1, 2)) { c.fillStyle = '#ff3b2e'; c.beginPath(); c.arc(64, 66, 46, 0, 7); c.fill(); } }
      else if (!prop(c, 'butterpat', 64, 62, 1.6, 5)) { c.fillStyle = '#ffde62'; c.fillRect(20, 38, 88, 56); }
    }
  }
  for (const b of ammo) b.onclick = () => { kind = b.dataset.k; for (const q of ammo) q.setAttribute('aria-pressed', String(q === b)); sfx.pick(); buzz(10); };

  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    const now = performance.now(), r = cv.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width * 640 - 320) / K / R0, y = ((e.clientY - r.top) / r.height * 640 - 320) / K / R0;
    const l = Math.hypot(x, y); if (l > .97) { x *= .97 / l; y *= .97 / l; } // a tap on the rim lands on the rim
    if (now < readyAt) { buzz(8); return; }
    send({ t: 'throw', k: kind, x: +x.toFixed(3), y: +y.toFixed(3) });
    shot = { x, y, at: now, kind }; readyAt = now + cd * 1000; // until the big screen says exactly how long
    sfx.whoosh(); buzz(20);
  });

  function say(big, small, ms) { title.textContent = big; text.textContent = small; wordUntil = performance.now() + ms; }
  function draw(now) {
    if (!on) return;
    requestAnimationFrame(draw);
    const left = Math.max(0, readyAt - now), wait = Math.ceil(left / 1000);
    if (now > wordUntil) { title.textContent = 'Get revenge!'; const s = left ? `Next throw in ${wait}` : 'Tap the pan to throw'; if (text.textContent !== s) text.textContent = s; }
    root.classList.toggle('wait', left > 0);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 640, 640);
    g.save(); g.beginPath(); g.arc(320, 320, 318, 0, 7); g.clip(); g.fillStyle = '#2a2320'; g.fillRect(0, 0, 640, 640);
    g.translate(320, 320); g.scale(K, K);
    if (art(pan)) prop(g, pan, 0, 0);
    if (live.r < .995) { g.fillStyle = 'rgba(255,84,30,.82)'; g.beginPath(); g.arc(0, 0, R0 + 30, 0, Math.PI * 2); g.arc(0, 0, live.r * R0, Math.PI * 2, 0, true); g.fill(); g.strokeStyle = '#ffe3a0'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, live.r * R0, 0, 7); g.stroke(); }
    for (const [x, y] of live.b) drawButter(g, { x: x * R0, y: y * R0, t: 1, seed: x * 9 });
    if (shot) { // where it will land, closing in
      const u = (now - shot.at) / 1000 / FLY; if (u > 1) shot = null; else {
        const x = shot.x * R0, y = shot.y * R0, r = 62 + 60 * (1 - u); g.lineWidth = 12; g.strokeStyle = '#fff8e9'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
        const s = 2.6 - 1.2 * u; prop(g, shot.kind === 'tomato' ? 'tomato' : 'butterpat', x, y + (1 - u) * 420, s, u * 14); }
    }
    for (const [c, tx, ty] of [...live.e].sort((a, b) => a[2] - b[2])) { // ten updates a second, drawn smoothly
      const p = seen.get(c) || { x: tx, y: ty }; p.x += (tx - p.x) * .25; p.y += (ty - p.y) * .25; seen.set(c, p);
      drawEgg(g, p.x * R0, p.y * R0, 54, c, { mood: 'calm' });
    }
    g.restore();
    if (left) { // how long until the next one
      g.fillStyle = 'rgba(23,16,46,.2)'; g.beginPath(); g.arc(320, 320, 318, 0, 7); g.fill();
      g.lineCap = 'round'; g.lineWidth = 18; g.strokeStyle = 'rgba(23,16,46,.6)'; g.beginPath(); g.arc(320, 320, 308, 0, 7); g.stroke();
      g.strokeStyle = '#ffcf32'; g.beginPath(); g.arc(320, 320, 308, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left / 1000 / cd)); g.stroke();
    }
  }
  return {
    warm,
    show(r) { // r: { left, cd, pan }, or nothing
      if (!r) { on = false; root.hidden = true; shot = null; return; }
      cd = r.cd; pan = r.pan; readyAt = performance.now() + r.left * 1000;
      if (on) return;
      on = true; root.hidden = false; live = { r: 1, e: [], b: [] }; seen = new Map(); wordUntil = 0; warm(); paintAmmo(); requestAnimationFrame(draw);
    },
    map(m) { if (Array.isArray(m.e)) live = { r: +m.r || 1, e: m.e, b: m.b || [] }; },
    landed(m) {
      if (!on) return;
      if (m.k === 'butter') say(m.n ? 'Right under them!' : 'Butter’s down!', 'Now watch them slide', 1500);
      else say(m.n > 1 ? `Hit ${m.n} at once!` : m.n ? 'Direct hit!' : 'Missed!', m.n ? 'They felt that one' : 'Aim where they’re going', 1500);
    },
  };
}
