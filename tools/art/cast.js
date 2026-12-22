// The bigger models: the cast with faces, gloves and hats, and the props on the covers, the home page and the table.
import { eggProfile } from '../../js/shared.js';
import * as T from '../../vendor/three.module.min.js';

export const phys = o => new T.MeshPhysicalMaterial({ roughness: .5, ...o });
const glossy = (color, o) => phys({ color, roughness: .25, clearcoat: 1, clearcoatRoughness: .07, ...o });
const V = (r, z) => new T.Vector2(r, z), INK = '#17102e';
function part(g, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) { const m = new T.Mesh(geo, mat); m.position.set(x, -y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
const ball = new T.SphereGeometry(1, 48, 32);
export const place = (g, x, y, z, s = 1, turn = 0, tip = 0, yaw = 0) => { g.position.set(x, -y, z); g.scale.setScalar(s); g.rotation.set(tip * Math.PI / 180, yaw * Math.PI / 180, -turn * Math.PI / 180); return g; };
function cushion(shape, depth, bevel, mat) { const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 20 }); geo.translate(0, 0, -depth / 2); const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; }
export function block(hw, hh, r, depth, bevel, mat) {
  const s = new T.Shape(), w = hw - bevel, h = hh - bevel, q = Math.max(1, r - bevel);
  s.moveTo(-w + q, -h); s.lineTo(w - q, -h); s.absarc(w - q, -h + q, q, -Math.PI / 2, 0); s.lineTo(w, h - q); s.absarc(w - q, h - q, q, 0, Math.PI / 2); s.lineTo(-w + q, h); s.absarc(-w + q, h - q, q, Math.PI / 2, Math.PI); s.lineTo(-w, -h + q); s.absarc(-w + q, -h + q, q, Math.PI, Math.PI * 1.5);
  return cushion(s, depth, bevel, mat);
}

/* ---------- eggs ---------- */
function face(kind) { // painted once, then laid over the front of the shell
  const cv = document.createElement('canvas'); cv.width = cv.height = 800; const g = cv.getContext('2d'); g.translate(400, 400); g.scale(4, 4); g.lineCap = g.lineJoin = 'round';
  const line = (w, f) => { g.strokeStyle = INK; g.lineWidth = w; g.beginPath(); f(); g.stroke(); };
  const eye = (x, r = 1) => { g.fillStyle = INK; g.beginPath(); g.ellipse(x, 2, 11 * r, 17 * r, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 3.6, -5, 4.4, 0, 7); g.fill(); g.globalAlpha = .55; g.beginPath(); g.arc(x + 3.5, 9, 2.2, 0, 7); g.fill(); g.globalAlpha = 1; };
  const laugh = () => { g.fillStyle = '#4a1230'; g.beginPath(); g.moveTo(-26, 26); g.quadraticCurveTo(0, 32, 26, 26); g.bezierCurveTo(24, 72, -24, 72, -26, 26); g.fill(); g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(-20, 24, 40, 9); g.fillStyle = '#ff6278'; g.beginPath(); g.ellipse(0, 60, 17, 12, 0, 0, 7); g.fill(); g.restore(); };
  g.fillStyle = 'rgba(255,70,100,.55)'; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * 54, 27, 13, 8, 0, 0, 7); g.fill(); }
  if (kind === 'happy') { eye(-31); eye(31); laugh(); }
  if (kind === 'win') { line(9, () => { for (const x of [-31, 31]) { g.moveTo(x - 13, 5); g.quadraticCurveTo(x, -15, x + 13, 5); } }); laugh(); }
  if (kind === 'wink') { eye(-31); line(9, () => { g.moveTo(19, 5); g.quadraticCurveTo(32, -9, 45, 3); }); laugh(); }
  if (kind === 'fierce') { eye(-31); eye(31); line(9, () => { g.moveTo(-51, -22); g.lineTo(-17, -11); g.moveTo(51, -22); g.lineTo(17, -11); g.moveTo(-15, 42); g.quadraticCurveTo(0, 29, 15, 42); }); }
  if (kind === 'shock') { for (const x of [-31, 31]) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, 0, 19, 23, 0, 0, 7); g.fill(); } eye(-30, .8); eye(30, .8); g.fillStyle = '#4a1230'; g.beginPath(); g.ellipse(0, 40, 12, 17, 0, 0, 7); g.fill(); g.fillStyle = '#ff6278'; g.beginPath(); g.ellipse(0, 50, 7, 5, 0, 0, 7); g.fill(); }
  if (kind === 'cool') line(6, () => { g.moveTo(-14, 42); g.quadraticCurveTo(2, 51, 18, 37); });
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
const outline = eggProfile(72).map(([x, y]) => [Math.max(0, x) * 100, -y * 100]).reverse();
const girth = y => { for (let i = 1; i < outline.length; i++) if (outline[i][1] >= y) return outline[i][0]; return 0; }; // half the egg's width at a height
export function egg(color, kind, { band, shades, hat, arms, feet } = {}) {
  const g = new T.Group();
  part(g, new T.LatheGeometry(outline.map(([x, y]) => V(x, y)), 96), glossy(color, { sheen: .35, sheenRoughness: .5, sheenColor: new T.Color(color) })).receiveShadow = !!hat;
  const geo = new T.PlaneGeometry(200, 200, 48, 48), p = geo.attributes.position; // the face wraps round the shell
  for (let i = 0; i < p.count; i++) { const w = girth(p.getY(i)), x = p.getX(i); p.setZ(i, Math.sqrt(Math.max(0, w * w - x * x)) + 1.2); }
  const f = new T.Mesh(geo, new T.MeshBasicMaterial({ map: face(kind), transparent: true, toneMapped: false, alphaTest: .02 })); g.add(f);
  if (band) {
    const red = phys({ color: 0xff2f55, roughness: .55, clearcoat: .3 }), ys = [30, 36, 44, 52, 58];
    const m = part(g, new T.LatheGeometry(ys.map((y, i) => V(girth(y) + [1, 5, 6, 5, 1][i], y)), 96), red); m.rotation.z = -.05; m.material.side = T.DoubleSide;
    part(g, ball, red, 72, -46, 30, 13, 12, 12); for (const [x, y, r] of [[100, -62, .5], [104, -32, -.2]]) { const t = part(g, ball, red, x, y, 22, 28, 10, 5); t.rotation.z = r; }
  }
  if (shades) {
    const lens = phys({ color: 0x150d2e, roughness: .08, clearcoat: 1, envMapIntensity: 2.2 });
    for (const k of [-1, 1]) { const m = block(31, 23, 15, 5, 4, lens); m.position.set(k * 35, 0, 88); m.rotation.y = k * .3; g.add(m); }
    part(g, new T.CapsuleGeometry(4.5, 16, 8, 16), lens, 0, -8, 99).rotation.z = Math.PI / 2;
  }
  if (hat) { const h = chefHat(); h.position.set(-4, 88, 0); h.scale.setScalar(1.05); h.rotation.z = .05; g.add(h); }
  if (arms) for (const [x, y, a, s] of arms) {
    const from = new T.Vector3(Math.sign(x) * 80, -14, 10), to = new T.Vector3(x, -y, 34), mid = from.clone().lerp(to, .5).add(new T.Vector3(Math.sign(x) * 12, -18, 0));
    part(g, new T.TubeGeometry(new T.QuadraticBezierCurve3(from, mid, to), 24, 6.5, 16), glossy(0x2a1c52)); g.add(place(glove(), x, y, 40, s || 1, a));
  }
  if (feet) for (const [x, y, a] of feet) { part(g, new T.TubeGeometry(new T.LineCurve3(new T.Vector3(x * .55, -80, 0), new T.Vector3(x, -y, 10)), 8, 6.5, 16), glossy(0x2a1c52)); part(g, ball, glossy(0xff4b43), x + Math.sign(x) * 5, y + 5, 18, 25, 14, 18).rotation.z = a; }
  return g;
}
export function glove() {
  const g = new T.Group(), m = phys({ color: 0xfffaf0, roughness: .5, clearcoat: .4 });
  part(g, ball, m, 0, 0, 0, 23, 21, 17); for (const [x, y, r] of [[-14, -16, 9.5], [0, -20, 10], [14, -15, 9.5]]) part(g, ball, m, x, y, 5, r, r, r); part(g, ball, m, -20, 3, 9, 9, 12, 9).rotation.z = .5;
  part(g, new T.TorusGeometry(14, 5, 12, 32), m, 0, 18, 0).rotation.x = Math.PI / 2; return g;
}
export function chefHat() {
  const g = new T.Group(), white = phys({ color: 0xfffaf0, roughness: .6 });
  part(g, new T.CylinderGeometry(54, 50, 34, 64), white, 0, 0, 0); part(g, new T.TorusGeometry(51.5, 3.6, 12, 64), glossy(0xff4b43), 0, 12, 0).rotation.x = Math.PI / 2;
  for (const [x, y, z, r] of [[-36, -40, 10, 34], [36, -40, 10, 34], [0, -52, 18, 41], [0, -44, -28, 38], [-26, -44, -20, 32], [26, -44, -20, 32]]) part(g, ball, white, x, y, z, r, r * .94, r); return g;
}
export function crown() {
  const g = new T.Group(), gold = phys({ color: 0xffc62b, metalness: .3, roughness: .2, clearcoat: 1, side: T.DoubleSide, envMapIntensity: 1.3 });
  const n = 160, geo = new T.CylinderGeometry(47, 38, 40, n, 12, true), p = geo.attributes.position; // the top edge rises and falls into five points
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = (p.getY(i) + 20) / 40, z = Math.abs(((a / (Math.PI * 2) * 6) % 1 + 1) % 1 - .5) * 2; p.setY(i, -20 + k * (22 + 34 * z ** 1.2)); } geo.computeVertexNormals();
  part(g, geo, gold); part(g, new T.TorusGeometry(38.5, 4.6, 16, 96), gold, 0, 19, 0).rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; part(g, ball, glossy(0xffe45c), Math.cos(a) * 49, -37, Math.sin(a) * 49, 7); part(g, ball, glossy([0xff3b6b, 0x35c8ff][i % 2], { roughness: .1 }), Math.cos(a + .52) * 42, 6, Math.sin(a + .52) * 42, 6.5); }
  g.rotation.x = .28; const out = new T.Group(); out.add(g); return out;
}

/* ---------- props ---------- */
export function skillet(R = 200) { // lying flat, facing z
  const g = new T.Group(), spin = (pts, m) => { const o = part(g, new T.LatheGeometry(pts.map(([r, z]) => V(r * R, z * R)), 128), m); o.geometry.rotateX(Math.PI / 2); return o; };
  spin([[0, 0], [.86, 0], [.93, .02], [.98, .1], [1, .2]], phys({ color: 0x3a3a4c, roughness: .38, clearcoat: .6, clearcoatRoughness: .3, side: T.DoubleSide }));
  spin([[1, .2], [1.02, .225], [1.05, .22], [1.055, .19]], phys({ color: 0xffd9a0, metalness: .8, roughness: .2 }));
  spin([[1.05, .19], [1.02, .04], [.94, -.08], [0, -.09]], glossy(0xe8412f, { side: T.DoubleSide }));
  const h = block(.46 * R, .11 * R, .11 * R, .04 * R, .05 * R, glossy(0xf0523c)); h.position.set(1.62 * R, 0, .17 * R); g.add(h);
  const s = block(.2 * R, .07 * R, .05 * R, .02 * R, .02 * R, phys({ color: 0xffd9a0, metalness: .8, roughness: .25 })); s.position.set(1.16 * R, 0, .17 * R); g.add(s); return g;
}
export function tomato(r = 56, leaf = 1) {
  const g = new T.Group(), geo = new T.SphereGeometry(20, 64, 40), p = geo.attributes.position; // five soft lobes
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), q = Math.hypot(x, y) / 20, k = 1 + .05 * Math.cos(a * 5) * q; p.setXYZ(i, x * k, y * k, z * .84 - (z > 0 ? 5 * Math.exp(-q * q * 9) : 0)); } geo.computeVertexNormals();
  part(g, geo, glossy(0xff2f25, { roughness: .2, clearcoatRoughness: .05 }));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, l = part(g, ball, phys({ color: 0x3fc04a }), Math.cos(a) * 8 * leaf, -Math.sin(a) * 8 * leaf, 14.5 + (1 - leaf) * 3, 9 * leaf, 2.8 * leaf, 1.5); l.rotation.z = a; }
  const st = part(g, new T.CylinderGeometry(1.8, 2.4, 9, 12), phys({ color: 0x2d8f38 }), 0, 0, 17); st.rotation.x = 1.35; g.scale.setScalar(r / 20); const out = new T.Group(); out.add(g); return out;
}
export function chilli() { // about 120 tall, tip down
  const g = new T.Group(), c = new T.CatmullRomCurve3([[-4, 46], [6, 26], [10, 0], [2, -28], [-20, -54]].map(([x, y]) => new T.Vector3(x, y, 0))), n = 60, k = 28, geo = new T.TubeGeometry(c, n, 1, k), p = geo.attributes.position, o = new T.Vector3();
  for (let i = 0; i <= n; i++) { c.getPointAt(i / n, o); const u = i / n, r = 17 * Math.min(1, Math.sqrt(u * 14 + .25)) * (1 - u ** 2.2) + .8; for (let j = 0; j <= k; j++) { const q = i * (k + 1) + j, w = r * (1 + .06 * Math.sin(j / k * Math.PI * 6)); p.setXYZ(q, o.x + (p.getX(q) - o.x) * w, o.y + (p.getY(q) - o.y) * w, o.z + (p.getZ(q) - o.z) * w); } } geo.computeVertexNormals();
  part(g, geo, glossy(0xf0231c, { roughness: .16 })); part(g, ball, phys({ color: 0x3fae3c }), -4, -47, 0, 15, 8, 15);
  part(g, new T.TubeGeometry(new T.QuadraticBezierCurve3(new T.Vector3(-4, 50, 0), new T.Vector3(-8, 66, 0), new T.Vector3(8, 74, 0)), 20, 4, 14), phys({ color: 0x2f8f35 })); return g;
}
export function butterBlock() {
  const g = new T.Group(), y = glossy(0xffd23c, { roughness: .32, clearcoat: .6 }), b = block(58, 24, 8, 46, 5, y); g.add(b); const c = block(6, 24, 6, 46, 4, y); c.position.set(78, -3, 6); c.rotation.z = -.28; g.add(c);
  const w = block(26, 26.5, 8, 51, 5, phys({ color: 0xeaf4ff, roughness: .5, metalness: .25 })); w.position.x = -36; g.add(w); return g;
}
export function cookie(r = 53) {
  const g = new T.Group(), geo = new T.SphereGeometry(1, 72, 40), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = 1 + .025 * Math.sin(x * 9 + y * 5) + .02 * Math.sin(y * 13); p.setXYZ(i, x * r * k, y * r * k, p.getZ(i) * r * .3 * k); } geo.computeVertexNormals();
  part(g, geo, phys({ color: 0xe59a3f, roughness: .75 })); for (const [x, y, s] of [[-.45, -.3, 1], [.2, -.5, .8], [.05, .05, 1.1], [-.35, .4, .9], [.5, .1, .9], [.3, .52, .8]]) part(g, ball, phys({ color: 0x4a2114, roughness: .3, clearcoat: .7 }), x * r, y * r, r * .27 * Math.sqrt(1 - x * x - y * y), r * .13 * s, r * .11 * s, r * .1); return g;
}
export function plateTarget() { const g = new T.Group(); [[72, 0xffffff], [66, 0x2f7bff], [48, 0xffffff], [31, 0xff4b43], [13, 0xffffff]].forEach(([r, c], i) => { part(g, new T.CylinderGeometry(r - 1.5, r, 5, 96), glossy(c), 0, 0, i * 2.4).rotation.x = Math.PI / 2; }); return g; }
export function star(r = 31) { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, q = i % 2 ? r * .5 : r; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } const g = new T.Group(); g.add(cushion(s, r * .14, r * .16, phys({ color: 0xffca2a, metalness: .1, roughness: .2, clearcoat: 1 }))); return g; }
export function bolt() { const s = new T.Shape([[-3, 39], [-28, -8], [-4, -5], [-8, -40], [27, 11], [3, 7], [16, 39]].map(([x, y]) => new T.Vector2(x, y))), g = new T.Group(); g.add(cushion(s, 7, 5, glossy(0xffdf2e))); return g; }
export function die() { const g = new T.Group(); g.add(block(40, 40, 14, 56, 12, glossy(0xfff8ea))); const pip = glossy(0xff3d6a); for (const [x, y] of [[-18, -18], [18, 18], [0, 0], [18, -18], [-18, 18]]) part(g, ball, pip, x, y, 39, 7.5, 7.5, 3); for (const [y, z] of [[-14, -14], [14, 14]]) part(g, ball, pip, 40, y, z, 3, 7.5, 7.5); part(g, ball, pip, 0, -40, 0, 9, 3, 9); return g; }
export function lemon(c = 0xffd52e) { const g = new T.Group(); part(g, ball, phys({ color: c, roughness: .42, clearcoat: .5 }), 0, 0, 0, 62, 48, 48); part(g, ball, phys({ color: c, roughness: .42 }), 60, 0, 0, 14, 12, 12); return g; }
export function leaf(c = 0x3fae4a) { const g = new T.Group(), geo = new T.SphereGeometry(1, 32, 20), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * 60, y * 26 * (1 - x * x * .35), p.getZ(i) * 5 + x * x * 16 + Math.abs(y) * 9); } geo.computeVertexNormals(); part(g, geo, phys({ color: c, roughness: .45, clearcoat: .4 })); return g; }
export function spoon() { const g = new T.Group(), w = phys({ color: 0xc98a4a, roughness: .55, clearcoat: .2 }); part(g, new T.CapsuleGeometry(13, 330, 12, 24), w).rotation.z = Math.PI / 2; part(g, ball, w, -215, 0, 4, 66, 44, 18); part(g, ball, phys({ color: 0x9a6230, roughness: .7 }), -215, 0, 14, 50, 31, 12); return g; }
export function carton(colors) { const g = new T.Group(), pulp = phys({ color: 0x8f86a8, roughness: .95 }); const b = block(190, 130, 26, 40, 10, pulp); g.add(b); colors.forEach((c, i) => { const x = (i % 3 - 1) * 116, y = (i / 3 | 0) * 116 - 58; part(g, new T.TorusGeometry(48, 9, 12, 40), pulp, x, y, 30); if (c) part(g, ball, glossy(c), x, y, 44, 45, 45, 58); }); return g; }
export function coal() { const geo = new T.IcosahedronGeometry(1, 1), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = .8 + .28 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 5.3 + p.getZ(i) * 3.7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } geo.computeVertexNormals(); return geo; }
