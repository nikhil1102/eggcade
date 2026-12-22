// The 3D arenas, eggs and props. They are modelled in tools/art/studio.js and shipped as finished pictures in
// art/, so the slowest TV gets the same lighting as the fastest. Until a picture has arrived, or if it never
// does, the games fall back to their painted art: art(name) simply stays empty.
import LIST from './art-list.js';
import { setShells } from './shared.js';

const ready = new Map();
let left = 0;
export const art = name => ready.get(name);
// Draw an arena in its own world coordinates. Returns false if it isn't ready.
export function stage(g, name) { return prop(g, name, 0, 0); }
// Draw a prop centred on x,y. frame picks a view for props that turn. size scales it.
export function prop(g, name, x, y, size = 1, frame = 0) {
  const a = ready.get(name); if (!a) return false;
  const f = a[((Math.round(frame) % a.length) + a.length) % a.length];
  g.drawImage(f.cv, x + f.x * size, y + f.y * size, f.w * size, f.h * size); return true;
}
// The table an arena stands on. It fills the screen whatever its shape, and drifts a little against the arena for depth.
const table = { cv: null, key: '' }; // scaled once per screen size, so each frame is a plain copy
export function backdrop(g, name, W, H, dx = 0, dy = 0) {
  const a = ready.get(name); if (!a) return;
  const m = 12, d = g.getTransform().a, key = `${name} ${W} ${H} ${d}`;
  if (table.key !== key) {
    const { cv } = a[0], t = table.cv ||= document.createElement('canvas'), w = (W + m * 2) * d, h = (H + m * 2) * d, k = Math.max(w / cv.width, h / cv.height);
    t.width = w; t.height = h; t.getContext('2d').drawImage(cv, (w - cv.width * k) / 2, (h - cv.height * k) / 2, cv.width * k, cv.height * k); table.key = key;
  }
  g.drawImage(table.cv, dx - m, dy - m, W + m * 2, H + m * 2);
}
export const turnFrame = (name, angle) => angle / (Math.PI * 2) * (art(name)?.length || 1);

export async function load(name) {
  const { n, x, y, w, h, colors } = LIST[name], img = new Image();
  try {
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = new URL(`../art/${name}.webp`, import.meta.url).href; }); // decode() would wait for a hidden tab to be shown
    const fw = img.naturalWidth / n, frames = [];
    for (let i = 0; i < n; i++) { // cut the strip up once, so drawing never has to
      const cv = document.createElement('canvas'); cv.width = fw; cv.height = img.naturalHeight;
      cv.getContext('2d').drawImage(img, i * fw, 0, fw, cv.height, 0, 0, fw, cv.height); frames.push({ cv, x, y, w, h });
    }
    ready.set(name, frames);
    if (colors) { setShells(new Map(colors.map((c, i) => [c, frames[i]]))); dispatchEvent(new Event('shells')); }
  } catch (e) { console.info(`No 3D art for ${name}, using painted art`); }
  left--;
}
// What the screen needs first comes first; the rest follows one at a time.
export async function loadArt(first) {
  const rest = Object.keys(LIST).filter(n => !first.includes(n)); left = first.length + rest.length;
  await Promise.all(first.map(load)); for (const n of rest) await load(n);
}
export const artLeft = () => left;
