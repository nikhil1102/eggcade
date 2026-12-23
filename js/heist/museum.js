// The museum: hall, dinosaur, treasures. Everything is built from code; there are no model files to download.
import * as T from '../../vendor/three.module.min.js';
import { put, merge, box, ball, rod, spun, link, tube, mesh, picture, rnd, wrap } from './kit.js';
import { HALL, SOLID, TREASURES } from './plan.js';
import { PAINTINGS } from './paintings.js';
import LETTERS from './letters.js';

const PI = Math.PI, TAU = PI * 2;
const std = o => new T.MeshStandardMaterial({ roughness: .7, metalness: 0, ...o });

/* ---------- surfaces ---------- */
function damask(g, w, h, base, leaf) { // one repeat of the wallpaper
  g.fillStyle = base; g.fillRect(0, 0, w, h); g.fillStyle = leaf;
  const flower = (x, y, k) => {
    g.save(); g.translate(x, y); g.scale(k, k);
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(0, -118); g.bezierCurveTo(s * 40, -92, s * 34, -58, 0, -38); g.fill();
      g.beginPath(); g.moveTo(s * 4, 84); g.bezierCurveTo(s * 96, 62, s * 104, -26, s * 46, -62); g.bezierCurveTo(s * 84, -14, s * 58, 34, s * 4, 44); g.fill();
      g.beginPath(); g.moveTo(s * 6, 28); g.bezierCurveTo(s * 46, 16, s * 48, -18, s * 24, -36); g.bezierCurveTo(s * 34, -8, s * 24, 8, s * 6, 10); g.fill();
      g.beginPath(); g.moveTo(s * 2, 120); g.bezierCurveTo(s * 34, 112, s * 52, 92, s * 62, 74); g.bezierCurveTo(s * 40, 88, s * 18, 92, s * 2, 92); g.fill();
    }
    g.beginPath(); g.ellipse(0, -8, 9, 16, 0, 0, TAU); g.fill(); g.restore();
  };
  g.globalAlpha = .35; for (const x of [.25, .75]) { g.fillRect(x * w - 9, 0, 2, h); g.fillRect(x * w + 7, 0, 2, h); } g.globalAlpha = 1;
  const sprig = (x, y) => { for (let i = 0; i < 4; i++) { g.save(); g.translate(x, y); g.rotate(i * PI / 2); g.beginPath(); g.moveTo(0, -6); g.quadraticCurveTo(16, -24, 0, -46); g.quadraticCurveTo(-16, -24, 0, -6); g.fill(); g.restore(); } };
  flower(w / 2, h / 2, 1.5); for (const x of [0, w]) for (const y of [0, h]) flower(x, y, 1.5); for (const x of [0, w]) sprig(x, h / 2); for (const y of [0, h]) sprig(w / 2, y);
}
function marble(g, w, h, base, vein, n) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n * 3; i++) { const r = rnd(.08, .3) * w, x = rnd(0, w), y = rnd(0, h), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, vein + '26'); q.addColorStop(1, vein + '00'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  for (let i = 0; i < n; i++) { let x = rnd(0, w), y = rnd(0, h), a = rnd(.5, 1.1); g.strokeStyle = vein + (i % 3 ? '40' : '90'); g.lineWidth = rnd(.6, 2.6); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 26; k++) { a += rnd(-.42, .42); x += Math.cos(a) * w * .04; y += Math.sin(a) * w * .04; g.lineTo(x, y); } g.stroke(); }
}
function floorPicture(g, w, h) { // four by four big tiles with small dark diamonds where they meet
  const n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const c = document.createElement('canvas'); c.width = c.height = s; (i + j) % 2 ? marble(c.getContext('2d'), s, s, '#2b3a3a', '#a9c0b4', 5) : marble(c.getContext('2d'), s, s, '#d8cdb8', '#7c6a55', 6);
    g.drawImage(c, i * s, j * s); g.strokeStyle = 'rgba(12,10,8,.75)'; g.lineWidth = 2; g.strokeRect(i * s, j * s, s, s);
  }
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const r = s * .13; g.fillStyle = '#7a2a22'; g.beginPath(); g.moveTo(i * s, j * s - r); g.lineTo(i * s + r, j * s); g.lineTo(i * s, j * s + r); g.lineTo(i * s - r, j * s); g.fill(); g.stroke(); }
}
function planks(g, w, h) { g.fillStyle = '#4a2817'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.strokeStyle = `rgba(${rnd(10, 120) | 0},${rnd(8, 62) | 0},20,.16)`; g.lineWidth = rnd(1, 3); const y = rnd(0, h); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + rnd(-14, 14), w * .6, y + rnd(-14, 14), w, y); g.stroke(); } }

/* ---------- the room ---------- */
const arch = (P, x, y, w, h) => { const s = new P(); s.moveTo(x - w / 2, y); s.lineTo(x + w / 2, y); s.lineTo(x + w / 2, y + h - w / 2); s.absarc(x, y + h - w / 2, w / 2, 0, PI, false); s.lineTo(x - w / 2, y); return s; };
const extrude = (shape, depth, bevel = 0, o = {}, curve = 20) => put(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: curve }), o);

function room(scene, m) {
  const { x: X, back: B, front: F, h: H } = HALL, D = F - B, mid = (F + B) / 2;
  const wall = new T.PlaneGeometry(X * 2, H); wall.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v * H / 1.7 : v * X * 2 / 1.3; });
  scene.add(mesh(put(wall, { at: [0, H / 2, B] }), m.paper));
  // Side walls with tall windows and a dark archway each.
  const WIN = [4.2, -1.6], DOOR = .9;
  const side = new T.Shape(); side.moveTo(-F, 0); side.lineTo(-B, 0); side.lineTo(-B, H); side.lineTo(-F, H); side.lineTo(-F, 0);
  side.holes.push(arch(T.Path, DOOR, .001, 1.9, 3.1), ...WIN.map(z => arch(T.Path, z, 3.1, 1.7, 5)));
  const plain = new T.ExtrudeGeometry(side, { depth: .5, bevelEnabled: false, curveSegments: 20 }); plain.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v / 1.7 : v / 1.3; });
  const walls = [], stone = [], wood = [], gold = [], glass = [];
  for (const s of [-1, 1]) { // seen from inside, the left wall's picture runs back to front
    const turn = s < 0 ? PI / 2 : -PI / 2, flip = s < 0 ? 1 : -1, at = [s * (X + (s < 0 ? .5 : .5)), 0, 0];
    const g = plain.clone(); if (flip < 0) { g.scale(-1, 1, 1); const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv.array; for (const [a, k] of [[p, 3], [n, 3], [u, 2]]) for (let i = 0; i < a.length; i += k * 3) for (let j = 0; j < k; j++) [a[i + j], a[i + k + j]] = [a[i + k + j], a[i + j]]; }
    walls.push(put(g, { at, turn: [0, turn, 0] }));
    for (const z of WIN) {
      for (const o of [-.28, .28]) stone.push(box(.1, 5, .06, { at: [s * (X + .25), 5.6, -z + o] }));
      for (const y of [4.2, 5.4, 6.6]) stone.push(box(.1, .06, 1.7, { at: [s * (X + .25), y, -z] }));
      stone.push(box(.5, .16, 2.1, { at: [s * (X - .06), 3.02, -z] }));
      glass.push(put(new T.PlaneGeometry(6, 9), { at: [s * (X + 2.2), 6, -z], turn: [0, -s * PI / 2, 0] }));
    }
    wood.push(box(.1, 1.5, 3.2, { at: [s * (X - .03), .75, -4.4] })); gold.push(box(.16, .1, 3.2, { at: [s * (X - .06), 1.54, -4.4] }));
    stone.push(box(.5, .5, D, { at: [s * (X - .15), H - .2, mid] }));
  }
  scene.add(mesh(walls, m.paperSide), mesh(glass, m.sky, { cast: false, receive: false }));
  // Wood panelling along the back.
  wood.push(box(X * 2, 1.5, .1, { at: [0, .75, B + .05] }));
  for (let i = 0; i < 16; i++) { const x = -X + (i + .5) * X / 8; wood.push(extrude(ring(.56, .46, .07), .03, .02, { at: [x, .8, B + .1] }), box(.8, .6, .03, { at: [x, .8, B + .11] })); }
  wood.push(box(X * 2, .24, .2, { at: [0, .12, B + .1] })); gold.push(box(X * 2, .1, .2, { at: [0, 1.54, B + .1] }), box(X * 2, .05, .1, { at: [0, 8.72, B + .05] }));
  // Cornice and coffered ceiling.
  stone.push(box(X * 2, .5, .5, { at: [0, H - .2, B + .2] }), box(X * 2, .16, .9, { at: [0, H - .5, B + .12] }));
  for (let i = 0; i < 44; i++) stone.push(box(.22, .2, .34, { at: [-X + .25 + i * .5, H - .66, B + .2] }));
  scene.add(mesh(box(X * 2, .1, D, { at: [0, H + .3, mid] }), m.ceiling));
  for (let x = -X; x <= X; x += 2.75) stone.push(box(.3, .34, D, { at: [x, H + .16, mid] })); for (let z = B; z < F; z += 2.6) stone.push(box(X * 2, .34, .3, { at: [0, H + .16, z] }));
  // Columns.
  for (const c of SOLID.filter(o => o.r)) {
    const shaft = new T.CylinderGeometry(.43, .5, 7.7, 96, 1, true), p = shaft.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - .075 * Math.abs(Math.sin(a * 8)) ** .7; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } shaft.computeVertexNormals();
    stone.push(put(shaft, { at: [c.x, 4.65, c.z] }), box(1.3, .3, 1.3, { at: [c.x, .15, c.z] }), spun([[.62, .3], [.66, .38], [.62, .48], [.53, .53], [.55, .62], [.6, .68], [.55, .76], [.49, .82]], { at: [c.x, 0, c.z] }));
    gold.push(spun([[.43, 8.4], [.5, 8.46], [.5, 8.54], [.45, 8.6]], { at: [c.x, 0, c.z] })); stone.push(spun([[.43, 8.5], [.46, 8.75], [.6, 9], [.74, 9.15], [.74, 9.25]], { at: [c.x, 0, c.z] }), box(1.6, .3, 1.6, { at: [c.x, 9.38, c.z] }), box(.8, .8, .8, { at: [c.x, H, c.z] }));
    for (let i = 0; i < 8; i++) stone.push(ball(.13, { at: [c.x + Math.cos(i / 8 * TAU) * .53, 8.86, c.z + Math.sin(i / 8 * TAU) * .53], size: [1, 1.5, 1] }, 10));
  }
  scene.add(mesh(wrap(stone, 3.1), m.stone), mesh(wrap(wood, 1.7), m.wood), mesh(gold, m.brass));
  // Nothing outside may let moonlight in except the windows.
  const lid = mesh(box(X * 2 + 1.4, .2, D + 8, { at: [0, H + .6, mid + 3] }), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); scene.add(lid);
}
function ring(w, h, t, P = T.Shape) { const s = new P(); s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, h); s.lineTo(-w, h); s.lineTo(-w, -h); const o = new T.Path(); o.moveTo(-w + t, -h + t); o.lineTo(-w + t, h - t); o.lineTo(w - t, h - t); o.lineTo(w - t, -h + t); o.lineTo(-w + t, -h + t); s.holes.push(o); return s; }

function sign(scene, m) { // NIGHT HEIST, in brass, standing just off the wall so every torch throws its shadow
  const size = 1.5, letters = []; let x = 0;
  for (const ch of 'NIGHT HEIST') {
    if (ch === ' ') { x += .42; continue; }
    const { w, c } = LETTERS[ch], draw = (s, cmds) => { for (const [op, ...a] of cmds) op === 'M' ? s.moveTo(...a) : op === 'L' ? s.lineTo(...a) : op === 'Q' ? s.quadraticCurveTo(...a) : s.bezierCurveTo(...a); return s; };
    letters.push(extrude(draw(new T.Shape(), c[0]), .09, .022, { at: [x, 0, 0] }, 10)); x += w + .025;
  }
  const g = merge(letters); g.applyMatrix4(new T.Matrix4().makeTranslation(-x / 2, 0, 0)); scene.add(mesh(put(g, { size, at: [0, 6.75, HALL.back + .2] }), m.sign));
}

/* ---------- the dinosaur ---------- */
function dinosaur(scene, m) {
  const b = [], steel = [], c = '#e9dcc0';
  const spine = new T.CatmullRomCurve3([[-3.95, 2.55, .62], [-2.8, 2.72, .34], [-1.6, 2.98, .08], [-.4, 3.2, 0], [.5, 3.36, 0], [1.2, 3.62, 0], [1.66, 4.08, .02], [2.0, 4.52, .05], [2.42, 4.78, .08]].map(p => new T.Vector3(...p)));
  const N = 46, up = new T.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), p = spine.getPointAt(t), d = spine.getTangentAt(t), k = t < .42 ? .035 + .105 * (t / .42) : t < .72 ? .15 : .14 - .05 * (t - .72) / .28, a = Math.atan2(d.y, d.x), y = -Math.atan2(d.z, d.x);
    b.push(put(new T.CylinderGeometry(k, k, .085 + k * .2, 12), { at: p.toArray(), turn: [0, y, a - PI / 2] }));
    const f = t < .1 ? 0 : t < .72 ? .16 + k * 1.3 : .14; if (f) b.push(put(new T.ConeGeometry(.05 + k * .22, f * 1.5, 5), { at: [p.x - Math.sin(a) * (k + f * .55) - .03, p.y + Math.cos(a) * (k + f * .55), p.z], turn: [0, y, a + .32], size: [1, 1, .42] }));
    if (t > .1 && t < .5) b.push(link([p.x, p.y, p.z - k * 2.1], [p.x, p.y, p.z + k * 2.1], .022, .022)); // side spurs
    if (t > .08 && t < .4) b.push(link([p.x, p.y - k, p.z], [p.x - .1, p.y - k - .28 * t * 2.4, p.z], .025, .01));
  }
  for (let i = 0; i < 11; i++) { // ribs
    const t = .5 + i * .026, p = spine.getPointAt(t), s = Math.sin((i + 1.4) / 12.4 * PI), w = .3 + .3 * s, h = .75 + .62 * s;
    for (const z of [-1, 1]) b.push(tube([[p.x, p.y + .02, p.z + z * .08], [p.x - .03, p.y - h * .14, p.z + z * w * .84], [p.x - .02, p.y - h * .5, p.z + z * w], [p.x + .1, p.y - h * .85, p.z + z * w * .66], [p.x + .2, p.y - h, p.z + z * w * .2]], .037, {}, 20, 7));
  }
  for (const z of [-1, 1]) {
    // hips
    b.push(put(new T.SphereGeometry(.4, 18, 12), { at: [-.32, 3.2, z * .24], size: [1.25, .82, .16] }), link([-.2, 3, z * .24], [.12, 2.44, z * .12], .1, .06), link([-.45, 3, z * .24], [-.98, 2.5, z * .1], .08, .04));
    // legs, mid-stride
    const f = z > 0, hip = [-.3, 3.05, z * .34], knee = f ? [.42, 2.22, z * .46] : [-.02, 2.1, z * .42], ankle = f ? [-.02, 1.28, z * .44] : [-.92, 1.42, z * .42], foot = f ? [.3, .66, z * .44] : [-.72, .7, z * .42];
    b.push(link(hip, knee, .13, .1), ball(.15, { at: hip }, 14), ball(.145, { at: knee }, 14), link(knee, ankle, .1, .065), link([knee[0] - .08, knee[1] - .05, knee[2] + z * .09], [ankle[0] - .04, ankle[1] + .1, ankle[2] + z * .07], .035, .025), ball(.1, { at: ankle }, 12), link(ankle, foot, .075, .06));
    for (const s of [-.3, 0, .3]) { const tip = [foot[0] + .42 * Math.cos(s), .57, foot[2] + .42 * Math.sin(s)]; b.push(link(foot, tip, .055, .04), ball(.055, { at: tip }, 8), link(tip, [tip[0] + .16 * Math.cos(s), .53, tip[2] + .16 * Math.sin(s)], .04, .006)); }
    b.push(link([foot[0], foot[1], foot[2]], [foot[0] - .2, .56, foot[2]], .03, .008));
    // those famous little arms
    const sh = [1.42, 3.2, z * .4]; b.push(link([1.02, 3.52, z * .4], sh, .05, .07), link(sh, [1.3, 2.86, z * .46], .045, .035), link([1.3, 2.86, z * .46], [1.56, 2.72, z * .44], .032, .026)); for (const s of [-1, 1]) b.push(link([1.56, 2.72, z * .44], [1.7, 2.62 + s * .035, z * .44 + s * .035], .02, .004));
  }
  // skull
  const skull = new T.Shape(new T.SplineCurve([[0, -.05], [-.03, .16], [0, .36], [.16, .47], [.34, .53], [.52, .5], [.66, .53], [.84, .46], [1.0, .41], [1.2, .38], [1.38, .3], [1.52, .14], [1.53, -.02], [1.46, -.1], [1.1, -.08], [.8, -.11], [.5, -.12], [.36, -.2], [.24, -.33], [.1, -.31], [0, -.05]].map(p => new T.Vector2(...p))).getPoints(90));
  for (const [x, y, rx, ry, a] of [[.47, .25, .1, .15, -.2], [.87, .17, .18, .105, .1], [.17, .15, .07, .15, 0], [1.29, .13, .075, .045, -.3]]) { const h = new T.Path(); h.absellipse(x, y, rx, ry, 0, TAU, true, a); skull.holes.push(h); }
  const jaw = new T.Shape(new T.SplineCurve([[0, .02], [.14, .09], [.34, .05], [.8, .03], [1.34, .06], [1.45, 0], [1.4, -.1], [1.2, -.18], [.8, -.19], [.42, -.26], [.16, -.24], [0, .02]].map(p => new T.Vector2(...p))).getPoints(60));
  const jh = new T.Path(); jh.absellipse(.46, -.09, .1, .05, 0, TAU, true); jaw.holes.push(jh);
  const taper = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - .56 * Math.max(0, Math.min(1, p.getX(i) / 1.5))) * (1 - .3 * Math.max(0, p.getY(i) * 1.6))); g.computeVertexNormals(); return g; };
  const head = [taper(extrude(skull, .44, .035, { at: [0, 0, -.22] }, 14))], low = [taper(extrude(jaw, .4, .03, { at: [0, 0, -.2] }, 10))];
  for (let i = 0; i < 12; i++) for (const z of [-1, 1]) { const x = .56 + i * .083, w = .235 * (1 - .56 * x / 1.5), l = .11 + .07 * Math.sin(i * 1.7) ** 2; head.push(put(new T.ConeGeometry(.026, l * 1.5, 6), { at: [x, -.12 - l * .6, z * w], turn: [PI, 0, .12] })); if (i < 11) low.push(put(new T.ConeGeometry(.022, l * 1.2, 6), { at: [x, .05 + l * .5, z * w * .86], turn: [0, 0, .1] })); }
  for (const z of [-1, 1]) { head.push(tube([[.3, .5, z * .19], [.44, .46, z * .26], [.6, .47, z * .22], [.95, .36, z * .15], [1.3, .3, z * .09]], .038, {}, 20, 8), tube([[.12, .02, z * .24], [.4, .02, z * .27], [.75, .0, z * .2], [1.1, .0, z * .16]], .034, {}, 16, 8), ball(.07, { at: [.06, -.18, z * .24] }, 12)); }
  const headGroup = new T.Group(), jawMesh = mesh(low, m.bone); headGroup.position.set(2.38, 4.82, .1); headGroup.rotation.set(0, -.32, -.1); jawMesh.position.set(.1, -.27, 0); jawMesh.rotation.z = -.3; headGroup.add(mesh(head, m.bone), jawMesh);
  for (const [x, y] of [[-2.8, 2.6], [-.45, 2.95], [1.25, 3.4]]) steel.push(rod(.03, .03, y - .5, { at: [x, .5 + (y - .5) / 2, x < -2 ? .34 : 0] })); steel.push(link([1.25, 3.4, 0], [2.3, 4.6, .05], .025, .02));
  const g = new T.Group(); g.position.z = -2.1; g.add(mesh(b, m.bone), mesh(steel, m.steel), headGroup);
  // stage, plaque and velvet rope
  g.add(mesh(wrap([box(7.4, .42, 2.3, { at: [0, .21, 0] }), box(7.55, .1, 2.45, { at: [0, .46, 0] })], 3), m.dark), mesh([box(7.6, .035, 2.5, { at: [0, .4, 0] }), extrude(ring(.62, .16, .02), .02, .01, { at: [0, .22, 1.16] })], m.brass));
  g.add(mesh(put(new T.PlaneGeometry(1.2, .28), { at: [0, .22, 1.175] }), std({ map: plaque('TYRANNOSAURUS REX', 'Please do not feed'), metalness: .5, roughness: .4 }), { cast: false }));
  const posts = [], ropes = [], P = [-4.1, -2.05, 0, 2.05, 4.1];
  P.forEach((x, i) => { posts.push(spun([[.2, 0], [.2, .04], [.05, .08], [.035, .14], [.035, .86], [.06, .9], [.03, .94], [.075, 1], [.05, 1.07], [0, 1.09]], { at: [x, 0, 1.75] }, 20)); if (i) ropes.push(tube([[P[i - 1] + .05, .88, 1.75], [P[i - 1] + .5, .67, 1.76], [(x + P[i - 1]) / 2, .58, 1.77], [x - .5, .67, 1.76], [x - .05, .88, 1.75]], .035, {}, 22, 8)); });
  g.add(mesh(posts, m.brass), mesh(ropes, m.velvet)); scene.add(g); return { head: headGroup, jaw: jawMesh };
}
function plaque(a, b) { return picture(600, 140, (g, w, h) => { g.fillStyle = '#c49a4a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1a0a'; g.textAlign = 'center'; g.font = '700 46px Georgia,serif'; g.fillText(a, w / 2, 66); g.font = 'italic 32px Georgia,serif'; g.fillText(b, w / 2, 112); }); }

/* ---------- treasures ---------- */
function crown(m) {
  const g = new T.Group(), gold = [spun([[.3, 0], [.33, .03], [.31, .07], [.31, .16], [.33, .2], [.3, .22], [.28, .2], [.28, .02]], {}, 48)], red = [], blue = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = Math.cos(a), s = Math.sin(a); gold.push(put(new T.ConeGeometry(.1, .3, 4), { at: [c * .315, .33, s * .315], turn: [0, -a + PI / 4, 0], size: [1, 1, .5] }), ball(.042, { at: [c * .325, .5, s * .325] }, 12)); (i % 2 ? red : blue).push(ball(.042, { at: [c * .315, .115, s * .315] }, 10)); }
  g.add(mesh(gold, m.gold), mesh(red, m.ruby), mesh(blue, m.sapphire), mesh(ball(.27, { at: [0, .2, 0], size: [1, .72, 1] }), m.velvet)); return g;
}
function gem(m) { const s = [[0, 0], [.3, .34], [.32, .37], [.3, .4], [.19, .5], [0, .5]], g = new T.Group(); g.add(mesh(spun(s, { at: [0, .1, 0] }, 10), m.gem), mesh(spun([[.13, 0], [.13, .03], [.05, .06], [.07, .16], [.09, .2]], {}, 24), m.gold)); return g; }
function vase(m) {
  const tex = picture(1024, 512, (g, w, h) => {
    g.fillStyle = '#eef0ea'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#1c3f93';
    for (const y of [.05, .1, .86, .93]) g.fillRect(0, y * h, w, 7); for (let i = 0; i < 32; i++) { g.beginPath(); g.arc(i * 32 + 16, h * .9, 9, 0, TAU); g.lineWidth = 4; g.stroke(); g.beginPath(); g.moveTo(i * 32, h * .82); g.lineTo(i * 32 + 16, h * .72); g.lineTo(i * 32 + 32, h * .82); g.stroke(); }
    for (let k = 0; k < 2; k++) { const x = w * (.25 + k * .5); g.beginPath(); g.arc(x, h * .4, 74, 0, TAU); g.fill(); g.fillStyle = '#eef0ea'; g.beginPath(); g.arc(x + 26, h * .37, 62, 0, TAU); g.fill(); g.fillStyle = '#1c3f93'; for (let i = 0; i < 7; i++) { g.save(); g.translate(x + w * .25 + (i - 3) * 30, h * (.4 + Math.sin(i * 2) * .1)); g.rotate(i); g.beginPath(); g.ellipse(0, 0, 26, 9, 0, 0, TAU); g.fill(); g.restore(); } }
  });
  const g = new T.Group(); g.add(mesh(spun([[0, 0], [.17, 0], [.18, .03], [.15, .07], [.24, .2], [.31, .36], [.31, .48], [.24, .62], [.13, .72], [.11, .8], [.17, .88], [.18, .9], [.15, .9], [.09, .82]], {}, 56), std({ map: tex, roughness: .16, envMapIntensity: 1.6 }))); return g;
}
function cat(m) {
  const b = [put(new T.SphereGeometry(.24, 26, 18), { at: [0, .24, -.06], size: [.9, 1, 1.2] }), put(new T.CapsuleGeometry(.15, .36, 8, 20), { at: [0, .5, .05], turn: [.16, 0, 0] }), rod(.095, .12, .2, { at: [0, .8, .08] }), ball(.155, { at: [0, .97, .11], size: [1, .92, 1.05] }, 24), ball(.075, { at: [0, .925, .24], size: [1.1, .8, 1] }, 14)];
  for (const s of [-1, 1]) b.push(put(new T.ConeGeometry(.07, .2, 4), { at: [s * .09, 1.13, .06], turn: [-.05, PI / 4, -s * .14], size: [1, 1, .6] }), link([s * .09, .52, .14], [s * .085, .04, .22], .065, .045), ball(.06, { at: [s * .085, .035, .26], size: [1, .6, 1.5] }, 12), ball(.13, { at: [s * .15, .14, .02], size: [.8, 1, 1.3] }, 14));
  b.push(tube([[.05, .06, -.3], [.25, .05, -.25], [.32, .05, 0], [.28, .05, .2]], .035, {}, 18, 8), box(.62, .05, .72, { at: [0, .0, .02] }));
  const g = new T.Group(); g.add(mesh(b, m.gold), mesh(spun([[.12, .72], [.16, .74], [.155, .8], [.11, .8]], { at: [0, 0, .06] }, 30), m.sapphire)); for (const s of [-1, 1]) g.add(mesh(ball(.024, { at: [s * .062, .99, .25] }, 10), m.gemEye)); return g;
}
function painting(i, m) {
  const p = PAINTINGS[i], g = new T.Group(), w = p.w / 2, h = p.h / 2, tex = p.make();
  const canvas = mesh(new T.PlaneGeometry(p.w, p.h), std({ map: tex, bumpMap: tex, bumpScale: 1.4, roughness: .48 })); canvas.position.z = .05;
  const frame = [extrude(ring(w + .17, h + .17, .2), .06, .035, { at: [0, 0, .02] }), extrude(ring(w + .1, h + .1, .06), .05, .025, { at: [0, 0, .08] }), extrude(ring(w + .015, h + .015, .03), .03, .008, { at: [0, 0, .05] })];
  for (const x of [-1, 1]) for (const y of [-1, 1]) { frame.push(ball(.13, { at: [x * (w + .07), y * (h + .07), .13], size: [1, 1, .5] }, 14)); for (let k = 0; k < 3; k++) frame.push(ball(.05, { at: [x * (w + .07 - (k + 1.6) * .12), y * (h + .07), .15] }, 8), ball(.05, { at: [x * (w + .07), y * (h + .07 - (k + 1.6) * .12), .15] }, 8)); }
  g.add(mesh(frame, m.gold), canvas, mesh(box(p.w + .2, p.h + .2, .03, { at: [0, 0, .01] }), m.wood)); return g;
}
function treasures(scene, m) {
  const made = { crown, gem, vase, cat }, pads = [], brass = [], edges = [], cushions = [], list = [];
  TREASURES.forEach(t => {
    const g = t.art === undefined ? made[t.id](m) : painting(t.art, m), [x, y, z] = t.at;
    g.position.set(x, y + (t.art === undefined ? .06 : 0), z); scene.add(g); list.push({ ...t, group: g, home: g.position.clone() });
    if (t.art !== undefined) { const p = PAINTINGS[t.art]; scene.add(mesh(put(new T.PlaneGeometry(p.w + .3, p.h + .3), { at: [x, y, HALL.back + .006] }), m.patch, { cast: false })); brass.push(ball(.035, { at: [x, y + p.h * .3, HALL.back + .03] }, 8), box(.5, .17, .03, { at: [x, y - p.h / 2 - .5, HALL.back + .02] }), rod(.02, .02, .4, { at: [x, y + p.h / 2 + .4, HALL.back + .2], turn: [PI / 2, 0, 0] }), rod(.06, .06, p.w * .5, { at: [x, y + p.h / 2 + .4, HALL.back + .4], turn: [0, 0, PI / 2] })); return; }
    pads.push(box(.95, .12, .95, { at: [x, .06, z] }), box(.78, y - .22, .78, { at: [x, y / 2, z] }), box(.95, .1, .95, { at: [x, y - .05, z] })); brass.push(box(.82, .03, .82, { at: [x, .14, z] }), box(.82, .03, .82, { at: [x, y - .12, z] }), box(.4, .14, .02, { at: [x, y - .4, z + .4] })); cushions.push(put(new T.SphereGeometry(.42, 24, 12), { at: [x, y + .015, z], size: [1, .16, 1] }));
    if (t.id === 'crown' || t.id === 'gem') { const s = .43, h = .86; edges.push(...[[-s, -s], [s, -s], [-s, s], [s, s]].map(([a, b]) => box(.025, h, .025, { at: [x + a, y + h / 2, z + b] })), ...[-s, s].flatMap(a => [box(s * 2, .025, .025, { at: [x, y + h, z + a] }), box(.025, .025, s * 2, { at: [x + a, y + h, z] })])); const glass = mesh(new T.BoxGeometry(s * 2, h, s * 2), m.glass, { cast: false, receive: false }); glass.position.set(x, y + h / 2, z); scene.add(glass); }
  });
  scene.add(mesh(wrap(pads, 2.3), m.marble), mesh([...brass, ...edges], m.brass), mesh(cushions, m.velvet)); return list;
}
function chandeliers(scene, m) {
  const metal = [], bulbs = [], drops = [];
  for (const x of [-6.4, 6.4]) { const y = 7.7, z = -.6; metal.push(rod(.03, .03, 2.4, { at: [x, y + 1.3, z] }), put(new T.TorusGeometry(.95, .045, 8, 40), { at: [x, y, z], turn: [PI / 2, 0, 0] }), put(new T.TorusGeometry(.5, .035, 8, 30), { at: [x, y + .55, z], turn: [PI / 2, 0, 0] }), ball(.14, { at: [x, y - .25, z] }));
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a); metal.push(link([x + c * .95, y, z + s * .95], [x, y + 1.1, z], .012, .012, {}, 5), rod(.035, .05, .12, { at: [x + c * .95, y + .1, z + s * .95] }, 8)); bulbs.push(ball(.055, { at: [x + c * .95, y + .22, z + s * .95], size: [1, 1.5, 1] }, 10)); for (let k = 0; k < 3; k++) drops.push(put(new T.OctahedronGeometry(.045), { at: [x + Math.cos(a + k * .17) * (.95 - k * .22), y - .1 - k * .1, z + Math.sin(a + k * .17) * (.95 - k * .22)], size: [.7, 1.5, .7] })); } }
  scene.add(mesh(metal, m.brass), mesh(bulbs, m.bulb, { cast: false }), mesh(drops, m.crystal, { cast: false }));
}

export function buildMuseum(scene) {
  const paper = picture(512, 672, (g, w, h) => damask(g, w, h, '#15493f', '#2c7462')), satin = picture(512, 672, (g, w, h) => damask(g, w, h, '#c8c8c8', '#747474'), { color: false });
  for (const t of [paper, satin]) t.wrapS = t.wrapT = T.RepeatWrapping;
  const wood = picture(512, 512, planks, { repeat: [1, 1] }), stone = picture(1024, 1024, (g, w, h) => marble(g, w, h, '#d9d0c0', '#8a7a68', 12), { repeat: [1, 1] }), noir = picture(1024, 1024, (g, w, h) => marble(g, w, h, '#1b1a1c', '#c9a878', 9), { repeat: [1, 1] });
  const m = {
    paper: std({ map: paper, roughnessMap: satin, roughness: .95 }), stone: std({ map: stone, roughness: .5 }), marble: std({ map: noir, roughness: .22 }), wood: std({ map: wood, roughness: .42 }), dark: std({ map: noir, roughness: .28 }),
    ceiling: std({ color: '#5d6a5e', roughness: .9 }), brass: std({ color: '#c8963e', metalness: .72, roughness: .3 }), gold: std({ color: '#ffbe45', metalness: .66, roughness: .27, envMapIntensity: 1.5 }), sign: std({ color: '#eeb046', metalness: .45, roughness: .46 }),
    bone: std({ color: '#f1e3c5', roughness: .58, bumpMap: picture(256, 256, (g, w, h) => { g.fillStyle = '#999'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},.12)`; g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(3, 16), 0, 0, 7); g.fill(); } }, { repeat: [1, 1], color: false }), bumpScale: 1.6 }), steel: std({ color: '#666a70', metalness: .8, roughness: .4 }), velvet: std({ color: '#8f1226', roughness: .85 }), patch: std({ color: '#1b5648', roughness: .95 }),
    ruby: std({ color: '#ff1f3f', roughness: .08, emissive: '#40000a' }), sapphire: std({ color: '#2a62ff', roughness: .08, emissive: '#020c40' }), gemEye: std({ color: '#3dffb0', roughness: .05, emissive: '#0c5a38' }), gem: std({ color: '#49b8ff', roughness: .04, metalness: .15, emissive: '#06305e', flatShading: true, envMapIntensity: 3 }), crystal: std({ color: '#eaf4ff', roughness: .03, metalness: .3, flatShading: true, envMapIntensity: 2 }),
    glass: std({ color: '#dff4ff', transparent: true, opacity: .09, roughness: .03, depthWrite: false, envMapIntensity: 2 }), bulb: new T.MeshBasicMaterial({ color: '#2a241c' }),
    sky: new T.MeshBasicMaterial({ map: picture(256, 384, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#152a63'); s.addColorStop(1, '#5f86c9'); g.fillStyle = s; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${rnd(.2, .9)})`; g.fillRect(rnd(0, w), rnd(0, h * .8), 1.6, 1.6); } }) }),
  };
  m.paperSide = m.paper.clone();
  room(scene, m); sign(scene, m); const dino = dinosaur(scene, m), loot = treasures(scene, m); chandeliers(scene, m);
  const floorMap = picture(2048, 2048, floorPicture); floorMap.wrapS = floorMap.wrapT = T.RepeatWrapping;
  const W = HALL.x * 2 + 2, D = HALL.front - HALL.back, fg = new T.PlaneGeometry(W, D); fg.attributes.uv.array.forEach((v, i, a) => { a[i] = (i % 2 ? v * D : v * W) / 5.6; });
  const floor = new T.Mesh(put(fg, { turn: [-PI / 2, 0, 0], at: [0, 0, (HALL.front + HALL.back) / 2] }), std({ map: floorMap, roughness: .3 })); floor.receiveShadow = true; scene.add(floor);
  return { m, floor, dino, loot };
}
