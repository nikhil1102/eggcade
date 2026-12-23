// The 3D models behind the arenas, eggs and props. Only tools/art/bake.py runs this: it renders every model
// once and saves the pictures in art/, so no TV ever has to. Change a model here, then bake again.
import { COLORS, eggProfile } from '../../js/shared.js';
import { TEAM_TINTS } from '../../js/games/pan.js';
import * as T from '../../vendor/three.module.min.js';
import * as C from './cast.js';
const { place } = C;

let gl = null, env = null;

/* ---------- studio ---------- */
const breathe = () => new Promise(r => setTimeout(r, 12)); // hand the page back between shots, so buttons always answer
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same grain every time
function studio() { // softboxes for glossy things to reflect
  const s = new T.Scene(); s.background = new T.Color(0x1c1238);
  const box = (x, y, z, w, h, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(-6, 6, 8, 7, 5, 0xfff3dc, 9); box(8, 3, 5, 2, 9, 0x9fd8ff, 4); box(0, -9, 3, 12, 3, 0xff9ad0, 1.6); box(0, 0, 11, 5, 5, 0xffffff, 1.4);
  const p = new T.PMREMGenerator(gl), tex = p.fromScene(s, .035).texture; p.dispose(); return tex;
}
function newScene(spread = 760) {
  const s = new T.Scene(); s.environment = env; s.environmentIntensity = .55;
  const key = new T.DirectionalLight(0xfff0d8, 2.7); key.position.set(-620, 760, 1150); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = 1.2; key.shadow.bias = -.0004;
  Object.assign(key.shadow.camera, { left: -spread, right: spread, top: spread, bottom: -spread, near: 100, far: 3200 });
  const fill = new T.DirectionalLight(0x8f7bff, .75); fill.position.set(800, -500, 600);
  s.add(key, key.target, fill); return s;
}
// A lens-shifted camera straight above the table. The floor stays exactly to scale, so physics and picture
// always agree, while anything with height leans up the screen and shows its front.
function overhead(x0, y0, x1, y1, H = 2100, back = 620) {
  const c = new T.PerspectiveCamera(), n = 200, k = n / H, cy = -(y0 + y1) / 2 - back, cx = (x0 + x1) / 2;
  c.position.set(cx, cy, H); c.updateMatrixWorld();
  c.projectionMatrix.makePerspective((x0 - cx) * k, (x1 - cx) * k, (-y0 - cy) * k, (-y1 - cy) * k, n, 4000);
  c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); return c;
}
function front(x0, y0, x1, y1) { const c = new T.OrthographicCamera(x0, x1, -y0, -y1, 1, 3000); c.position.set(0, 0, 1200); return c; }
function shoot(scene, cam, x, y, w, h, px) {
  gl.setSize(Math.round(w * px), Math.round(h * px), false); gl.render(scene, cam); if (gl.getContext().isContextLost()) throw Error('graphics context lost');
  const cv = canvas(w * px, h * px); cv.getContext('2d').drawImage(gl.domElement, 0, 0); return { cv, x, y, w, h };
}
function strike(scene) { scene.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); } o.shadow?.map?.dispose(); }); }
function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new T.Mesh(geo, mat); m.position.set(x, -y, z); m.castShadow = m.receiveShadow = true; return m; } // game y points down
const phys = o => new T.MeshPhysicalMaterial({ roughness: .5, ...o });
function floorShadow(scene, z, opacity = .5) { const m = mesh(new T.PlaneGeometry(4000, 4000), new T.ShadowMaterial({ opacity, color: 0x07031a }), 0, 0, z); m.castShadow = false; scene.add(m); }
function rounded(hw, hh, r, P = T.Shape) {
  const s = new P(); s.moveTo(-hw + r, -hh); s.lineTo(hw - r, -hh); s.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0); s.lineTo(hw, hh - r); s.absarc(hw - r, hh - r, r, 0, Math.PI / 2);
  s.lineTo(-hw + r, hh); s.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI); s.lineTo(-hw, -hh + r); s.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5); return s;
}
function slab(hw, hh, r, depth, bevel, mat, hole) { // its top face sits at z = depth + bevel
  const s = rounded(hw - bevel, hh - bevel, Math.max(1, r - bevel)); if (hole) s.holes.push(rounded(hole[0] + bevel, hole[1] + bevel, hole[2] + bevel, T.Path));
  const geo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 });
  return mesh(geo, mat);
}
// A picture painted in game coordinates and laid on a floor.
function painted(hw, hh, paint, px = 1.5) {
  const cv = canvas(hw * 2 * px, hh * 2 * px), g = cv.getContext('2d'); g.scale(px, px); g.translate(hw, hh); paint(g);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const fit = (tex, hw, hh) => { tex.repeat.set(1 / (hw * 2), 1 / (hh * 2)); tex.offset.set(.5, .5); return tex; }; // extruded shapes use world units as texture coordinates
function top(hw, hh, r, tex, z, o = {}) { const m = mesh(new T.ShapeGeometry(rounded(hw, hh, r), 20), phys({ map: fit(tex, hw, hh), envMapIntensity: .3, specularIntensity: .5, ...o, clearcoat: 0 }), 0, 0, z); m.castShadow = false; return m; }

/* ---------- painted surfaces ---------- */
function woodGrain(g, hw, hh, base, dark, planks) {
  for (let i = 0; i < planks; i++) {
    const y = -hh + i * hh * 2 / planks, h = hh * 2 / planks;
    g.save(); g.beginPath(); g.rect(-hw, y, hw * 2, h + .5); g.clip();
    g.fillStyle = base[i % base.length]; g.fillRect(-hw, y, hw * 2, h + 1);
    for (let k = 0; k < 26; k++) { // long wavering grain
      const yy = y + rnd() * h, a = 3 + rnd() * 9, p = rnd() * 6; g.strokeStyle = dark; g.globalAlpha = .05 + rnd() * .13; g.lineWidth = .6 + rnd() * 2.4;
      g.beginPath(); for (let x = -hw; x <= hw + 24; x += 24) g.lineTo(x, yy + Math.sin(x / 170 + p) * a + Math.sin(x / 61 + p * 2) * a * .25); g.stroke();
    }
    if (rnd() < .6) { const kx = (rnd() * 1.6 - .8) * hw, ky = y + h / 2; for (let k = 5; k > 0; k--) { g.globalAlpha = .1; g.strokeStyle = dark; g.lineWidth = 2; g.beginPath(); g.ellipse(kx, ky, k * 9, k * 3.4, 0, 0, 7); g.stroke(); } }
    g.globalAlpha = .5; g.fillStyle = dark; g.fillRect(-hw, y, hw * 2, 1.4); g.restore();
  }
  g.globalAlpha = 1;
}

/* ---------- the sets ---------- */
const SETS = {
  pan() { // Pan Rumble: a flat crepe pan. No wall anywhere: what you see at the edge is what happens at the edge.
    const s = newScene(820), R = 430, V = (r, z) => new T.Vector2(r, z);
    floorShadow(s, -120, .34); // it stands well clear of the hob, so the drop is easy to read
    const lathe = (pts, mat) => { const m = mesh(new T.LatheGeometry(pts, 200), mat); m.geometry.rotateX(Math.PI / 2); return m; };
    const rings = painted(R + 2, R + 2, g => {
      const f = g.createRadialGradient(-110, -130, 20, 0, 0, R + 2); f.addColorStop(0, '#85879e'); f.addColorStop(.5, '#5b5d74'); f.addColorStop(1, '#43455a'); g.fillStyle = f; g.fillRect(-R - 2, -R - 2, R * 2 + 4, R * 2 + 4);
      for (let r = 14; r < R - 46; r += 7) { g.strokeStyle = r % 2 ? 'rgba(255,255,255,.05)' : 'rgba(10,4,40,.16)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      for (let i = 0; i < 1100; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * R; g.fillStyle = rnd() < .5 ? 'rgba(255,240,220,.16)' : 'rgba(10,4,40,.2)'; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, .7 + rnd() * 1.1, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(255,214,130,.34)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 106, 0, 7); g.stroke();
      const heat = g.createRadialGradient(0, 0, R - 74, 0, 0, R + 2); // the colours steel turns over a flame: violet, straw, then glowing
      for (const [at, c] of [[0, 'rgba(96,70,190,0)'], [.3, 'rgba(96,70,190,.42)'], [.55, 'rgba(176,74,130,.5)'], [.8, 'rgba(255,120,40,.72)'], [1, 'rgba(255,196,96,.95)']]) heat.addColorStop(at, c);
      g.fillStyle = heat; g.beginPath(); g.arc(0, 0, R + 2, 0, 7); g.arc(0, 0, R - 74, 7, 0, true); g.fill();
    });
    const floor = mesh(new T.CircleGeometry(R + 1, 160), phys({ map: rings, roughness: .5, envMapIntensity: .22, specularIntensity: .45 })); s.add(floor);
    s.add(lathe([V(R + 1, 0), V(R + 5, -1.5), V(R + 8, -5), V(R + 9, -10)], phys({ color: 0xffc27a, roughness: .3, metalness: .4, emissive: 0xff6a1c, emissiveIntensity: .55, side: T.DoubleSide }))); // the worn lip rolls down, never up
    s.add(lathe([V(R + 9, -10), V(R + 8, -40), V(R - 4, -62), V(R - 40, -70), V(0, -71)], phys({ color: 0x8c1f18, roughness: .3, clearcoat: 1, clearcoatRoughness: .1, emissive: 0x5a1204, emissiveIntensity: .7, side: T.DoubleSide })));
    const steel = phys({ color: 0xffca7a, metalness: .55, roughness: .3, clearcoat: .6, envMapIntensity: 1.6 });
    const h = new T.Group(); h.rotation.z = -Math.PI * .22; h.position.z = -66; s.add(h); // the handle comes from underneath, so it is no bridge either
    const bar = (hw, hh, r, d, b, mat, x, z) => { const m = slab(hw, hh, r, d, b, mat); m.position.set(x, 0, z); h.add(m); return m; };
    bar(70, 36, 20, 8, 5, steel, R + 66, 16);
    for (const y of [-17, 17]) { const v = mesh(new T.SphereGeometry(8, 24, 16), steel); v.position.set(R + 104, y, 32); v.scale.z = .6; h.add(v); }
    const grip = new T.Shape(); grip.moveTo(0, -27); grip.bezierCurveTo(45, -37, 115, -30, 146, -38); grip.absarc(146, 0, 38, -Math.PI / 2, Math.PI / 2); grip.bezierCurveTo(115, 30, 45, 37, 0, 27); grip.closePath();
    const eye = new T.Path(); eye.absarc(148, 0, 14, 0, 7, true); grip.holes.push(eye);
    const gm = mesh(new T.ExtrudeGeometry(grip, { depth: 16, bevelEnabled: true, bevelSize: 9, bevelThickness: 11, bevelSegments: 8, curveSegments: 24 }), phys({ color: 0xf0523c, roughness: .34, clearcoat: 1, clearcoatRoughness: .14 }));
    gm.position.set(R + 134, 0, 20); h.add(gm);
    const e = [-590, -590, 860, 800];
    return [s, overhead(...e, 2100, 260), ...box(e), 1.5];
  },
  tennis() {
    const s = newScene(900), W = 540, H = 290;
    floorShadow(s, -62, .6);
    const paint = g => {
      woodGrain(g, W + 44, H + 44, ['#e2a35c', '#d8954d', '#e9ae69', '#d08c46'], '#6b3710', 7);
      for (const x of [-W, 0]) { g.globalAlpha = .62; g.fillStyle = x < 0 ? '#f0563c' : '#3d8df0'; // stained wood: the grain still shows
         g.fillRect(x, -H, W, H * 2); g.globalAlpha = 1; }
      g.strokeStyle = '#fff8e9'; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeRect(-W, -H, W * 2, H * 2);
      g.beginPath(); for (const x of [-250, 250]) { g.moveTo(x, -H); g.lineTo(x, H); } g.moveTo(-250, 0); g.lineTo(250, 0); g.stroke();
    };
    const wood = phys({ color: 0xb06a30, roughness: .55, clearcoat: .25, clearcoatRoughness: .5 });
    const b = slab(W + 58, H + 58, 46, 34, 14, wood); b.position.z = -48.6; s.add(b);
    s.add(top(W + 44, H + 44, 34, painted(W + 44, H + 44, paint), 0, { roughness: .5, clearcoat: .35, clearcoatRoughness: .4 }));
    const post = phys({ color: 0xffd79a, metalness: 1, roughness: .22 });
    for (const y of [-H - 24, H + 24]) { const p = mesh(new T.CylinderGeometry(9, 11, 66, 32), post, 0, y, 33); p.rotation.x = Math.PI / 2; const k = mesh(new T.SphereGeometry(13, 32, 24), phys({ color: 0xffcf32, roughness: .25, clearcoat: 1 }), 0, y, 70); if (y > 0) p.castShadow = k.castShadow = false; s.add(p, k); }
    const net = new T.MeshStandardMaterial({ color: 0xfff8e9, roughness: .8, side: T.DoubleSide });
    for (let y = -H - 12; y <= H + 12; y += 17) s.add(mesh(new T.BoxGeometry(2.4, 2.4, 46), net, 0, y, 24));
    for (const z of [12, 26, 40]) s.add(mesh(new T.BoxGeometry(2.4, H * 2 + 40, 2.4), net, 0, 0, z));
    s.add(mesh(new T.BoxGeometry(9, H * 2 + 44, 11), new T.MeshStandardMaterial({ color: 0xffffff, roughness: .6 }), 0, 0, 52));
    const e = [-690, -440, 690, 440];
    return [s, overhead(...e), ...box(e), 1.5];
  },
  chef() {
    const s = newScene(900), W = 600, H = 270, START = -W + 70, FINISH = W - 110;
    floorShadow(s, -58, .6);
    const b = slab(W + 34, H + 34, 40, 30, 12, phys({ color: 0x6b42c4, roughness: .3, clearcoat: .9, clearcoatRoughness: .15 })); b.position.z = -52; s.add(b);
    const grout = mesh(new T.PlaneGeometry(W * 2, H * 2), new T.MeshStandardMaterial({ color: 0xb79a76, roughness: .95 }), 0, 0, -5); grout.castShadow = false; s.add(grout);
    // glazed tiles, each a hair different, like a real kitchen
    const n = 20, m = 9, cw = W * 2 / n, ch = H * 2 / m, tile = slab(cw / 2 - 1.6, ch / 2 - 1.6, 6, 3, 2.4, null), mats = ['#fff3da', '#f3d9ae', '#8fe8bd', '#6fd3a4'].map(c => phys({ color: c, roughness: .22, clearcoat: 1, clearcoatRoughness: .08 }));
    const cells = [[], [], [], []];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) cells[(i < 2 ? 2 : 0) + (i + j) % 2].push([-W + (i + .5) * cw, -H + (j + .5) * ch]);
    const M = new T.Object3D();
    cells.forEach((list, k) => { const im = new T.InstancedMesh(tile.geometry, mats[k], list.length); im.receiveShadow = im.castShadow = true; list.forEach(([x, y], i) => { M.position.set(x, -y, -5.4 - rnd() * .5); M.rotation.set((rnd() - .5) * .012, (rnd() - .5) * .012, 0); M.updateMatrix(); im.setMatrixAt(i, M.matrix); }); s.add(im); });
    const flag = painted(30, H, g => { for (let y = -H, j = 0; y < H; y += 30, j++) for (let k = 0; k < 2; k++) { g.fillStyle = (j + k) % 2 ? '#1b1238' : '#ffffff'; g.fillRect(-30 + k * 30, y, 30, 30); } });
    const fl = mesh(new T.PlaneGeometry(60, H * 2), phys({ map: flag, roughness: .3, clearcoat: .8 }), FINISH + 30, 0, 1); fl.castShadow = false; s.add(fl);
    const rim = slab(W + 16, H + 16, 26, 8, 5, phys({ color: 0xffd79a, metalness: 1, roughness: .24 }), [W, H, 14]); rim.position.z = -6; s.add(rim);
    const e = [-700, -390, 700, 390];
    return [s, overhead(...e), ...box(e), 1.5];
  },
  curling() {
    const s = newScene(900), W = 600, H = 210, PX = W - 190;
    floorShadow(s, -70, .6);
    const cab = slab(W + 42, H + 104, 44, 34, 14, phys({ color: 0x5b36b8, roughness: .3, clearcoat: .9, clearcoatRoughness: .15 })); cab.position.set(0, 60, -76); s.add(cab);
    const well = top(W, 42, 20, painted(W, 42, g => { const f = g.createLinearGradient(0, -42, 0, 42); f.addColorStop(0, '#22124f'); f.addColorStop(1, '#452a8f'); g.fillStyle = f; g.fillRect(-W, -42, W * 2, 84); }), -27.4, { roughness: .5 }); well.position.y = H + 78; s.add(well);
    const lip = slab(W + 7, 49, 26, 4, 3, phys({ color: 0x8a63ea, roughness: .25, clearcoat: 1 }), [W, 42, 20]); lip.position.set(0, H + 78, -30); s.add(lip);
    const ice = g => {
      const f = g.createLinearGradient(0, -H, 0, H); f.addColorStop(0, '#eaf7ff'); f.addColorStop(1, '#b3dcf8'); g.fillStyle = f; g.fillRect(-W, -H, W * 2, H * 2);
      for (let i = 0; i < 26; i++) { // marble veins that branch and fade
        let x = rnd() * W * 2 - W, y = -H, w = .8 + rnd() * 3; g.strokeStyle = `rgba(${96 + rnd() * 40 | 0},${140 + rnd() * 30 | 0},190,${.1 + rnd() * .2})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
        while (y < H) { const nx = x + (rnd() - .4) * 90, ny = y + 40 + rnd() * 60; g.quadraticCurveTo(x + (rnd() - .5) * 50, (y + ny) / 2, nx, ny); x = nx; y = ny; } g.stroke();
      }
      for (const y of [-H + 26, H - 26]) { g.strokeStyle = 'rgba(80,140,220,.35)'; g.lineWidth = 3; g.setLineDash([26, 18]); g.beginPath(); g.moveTo(-W + 30, y); g.lineTo(W - 30, y); g.stroke(); } g.setLineDash([]);
    };
    const base = slab(W + 13, H + 13, 30, 12, 7, phys({ color: 0x9fc4e4, roughness: .18, clearcoat: 1 })); base.position.z = -26.4; s.add(base);
    s.add(top(W, H, 20, painted(W, H, ice), 0, { roughness: .16, clearcoat: 1, clearcoatRoughness: .06 }));
    const plate = [[160, 0xffffff], [152, 0x2f7bff], [112, 0xffffff], [70, 0xff4b43], [27, 0xffffff]]; // glazed rings, each a step higher
    plate.forEach(([r, c], i) => { const m = mesh(new T.CylinderGeometry(r - 1.6, r, 2.2, 128), phys({ color: c, roughness: .2, clearcoat: 1, clearcoatRoughness: .06 }), PX, 0, .5 + i * .8); m.rotation.x = Math.PI / 2; s.add(m); });
    const pin = mesh(new T.CylinderGeometry(5, 5, 2, 32), phys({ color: 0x1b1238 }), PX, 0, 5); pin.rotation.x = Math.PI / 2; s.add(pin);
    const e = [-700, -400, 700, 300];
    return [s, overhead(...e), ...box(e), 1.5];
  },
  butter() {
    const s = newScene(900), W = 540, H = 310, GOAL = 135;
    floorShadow(s, -50, .6);
    const field = g => {
      const f = g.createRadialGradient(-150, -130, 30, 0, 0, W * 1.1); f.addColorStop(0, '#3f9a8f'); f.addColorStop(.6, '#2a7a78'); f.addColorStop(1, '#1d5a63'); g.fillStyle = f; g.fillRect(-W, -H, W * 2, H * 2);
      for (let x = -W, i = 0; x < W; x += 90, i++) if (i % 2) { g.fillStyle = 'rgba(255,255,255,.045)'; g.fillRect(x, -H, 90, H * 2); } // mown stripes
      for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.12)' : 'rgba(0,20,30,.18)'; g.beginPath(); g.arc(rnd() * W * 2 - W, rnd() * H * 2 - H, .7 + rnd() * 1.2, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(255,248,233,.75)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -H); g.lineTo(0, H); g.moveTo(90, 0); g.arc(0, 0, 90, 0, 7); g.stroke(); g.fillStyle = '#fff8e9'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
      for (const k of [-1, 1]) { g.strokeStyle = k < 0 ? '#ff6a5c' : '#5aa2ff'; g.lineWidth = 6; g.beginPath(); g.arc(k * W, 0, GOAL + 26, 0, 7); g.stroke(); }
    };
    s.add(top(W, H, 22, painted(W, H, field), 0, { roughness: .38, clearcoat: .6, clearcoatRoughness: .3 }));
    const under = slab(W + 38, H + 38, 50, 6, 6, phys({ color: 0x1d1440 })); under.position.z = -40; s.add(under);
    const wall = phys({ color: 0xffcf7a, metalness: 1, roughness: .26 });
    const ring = slab(W + 32, H + 32, 48, 34, 8, wall, [W, H, 22]); ring.position.z = -8; s.add(ring);
    for (const k of [-1, 1]) { // goal mouths let into the wall
      const c = k < 0 ? 0xff4b43 : 0x2f7bff, m = phys({ color: c, roughness: .24, clearcoat: 1, clearcoatRoughness: .08 });
      const box = slab(34, GOAL + 14, 20, 40, 9, m, null); box.position.set(k * (W + 40), 0, -8); s.add(box);
      const hole = mesh(new T.ShapeGeometry(rounded(22, GOAL - 6, 14), 16), phys({ color: k < 0 ? 0x5c0f1c : 0x0d2a6b, roughness: .8 }), k * (W + 37), 0, 41.6); hole.castShadow = false; s.add(hole);
    }
    const e = [-690, -440, 690, 440];
    return [s, overhead(...e), ...box(e), 1.5];
  },

  /* Three more round arenas. The floor is always z = 0 and the wall always starts at 430. These have walls because in these games the wall really does stop you. */
  lid() { // Rotten Egg: an upturned dustbin lid in the back alley
    const s = newScene(820), R = 430, V = (r, z) => new T.Vector2(r, z); floorShadow(s, -40, .6);
    const spin = (pts, m) => { const o = mesh(new T.LatheGeometry(pts, 160), m); o.geometry.rotateX(Math.PI / 2); s.add(o); return o; };
    const press = g => { // pressed ribs, dents and scratches, as a height map
      g.fillStyle = '#808080'; g.fillRect(-R - 14, -R - 14, R * 2 + 28, R * 2 + 28); g.filter = 'blur(2px)';
      for (const r of [96, 250, 400]) { g.strokeStyle = '#d8d8d8'; g.lineWidth = 11; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.strokeStyle = '#4a4a4a'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, r + 9, 0, 7); g.stroke(); }
      for (let i = 0; i < 16; i++) { g.save(); g.rotate(i / 16 * Math.PI * 2); g.strokeStyle = '#cfcfcf'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(122, 0); g.lineTo(226, 0); g.moveTo(278, 0); g.lineTo(374, 0); g.stroke(); g.restore(); } g.filter = 'none';
      for (let i = 0; i < 70; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * R, l = 10 + rnd() * 50, b = rnd() * 7; g.strokeStyle = rnd() < .5 ? 'rgba(80,80,80,.3)' : 'rgba(180,180,180,.3)'; g.lineWidth = .7 + rnd(); g.beginPath(); g.moveTo(Math.cos(a) * d, Math.sin(a) * d); g.lineTo(Math.cos(a) * d + Math.cos(b) * l, Math.sin(a) * d + Math.sin(b) * l); g.stroke(); }
    };
    const skin = g => {
      const f = g.createRadialGradient(-120, -140, 20, 0, 0, R + 14); f.addColorStop(0, '#c9d6dc'); f.addColorStop(.55, '#a0b0ba'); f.addColorStop(1, '#74848f'); g.fillStyle = f; g.fillRect(-R - 14, -R - 14, R * 2 + 28, R * 2 + 28);
      for (let i = 0; i < 46; i++) { const a = rnd() * 7, d = R * (.35 + .65 * Math.sqrt(rnd())), r = 16 + rnd() * 60, x = Math.cos(a) * d, y = Math.sin(a) * d, q = g.createRadialGradient(x, y, 1, x, y, r), c = rnd() < .5 ? '150,84,40' : '64,92,60'; q.addColorStop(0, `rgba(${c},${.1 + rnd() * .22})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (const r of [96, 250, 400]) { g.strokeStyle = 'rgba(20,28,40,.22)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, r + 8, 0, 7); g.stroke(); }
    };
    const bump = painted(R + 14, R + 14, press); bump.colorSpace = T.NoColorSpace;
    s.add(mesh(new T.CircleGeometry(R + 14, 128), phys({ map: painted(R + 14, R + 14, skin), bumpMap: bump, bumpScale: 7, metalness: .35, roughness: .42, envMapIntensity: .6 })));
    const tin = phys({ color: 0x9fb0ba, metalness: .75, roughness: .32, envMapIntensity: 1.3, side: T.DoubleSide });
    spin([V(R + 6, 0), V(R + 18, 4), V(R + 27, 16), V(R + 32, 34), V(R + 36, 44), V(R + 46, 48), V(R + 54, 44), V(R + 56, 34), V(R + 50, 30), V(R + 46, 20), V(R + 38, -22), V(0, -30)], tin);
    for (const k of [-1, 1]) { const h = mesh(new T.TorusGeometry(52, 10, 20, 48, Math.PI), tin, k * (R + 48), 0, 14); h.rotation.z = -k * Math.PI / 2; s.add(h); for (const y of [-46, 46]) s.add(mesh(new T.SphereGeometry(13, 24, 16), tin, k * (R + 48), y, 24)); }
    const goo = phys({ color: 0x8edb1f, roughness: .08, clearcoat: 1, clearcoatRoughness: .03, emissive: 0x1c3a00, emissiveIntensity: .4 }), blob = new T.SphereGeometry(1, 40, 28);
    for (const [a, w, l] of [[-2.35, 1, 1], [-.42, .8, .8], [.95, 1.1, .9], [2.75, .75, .7]]) { // slime slung over the rim, running down the wall
      const n = 140, m = 30, arc = .62 * w, pos = [], idx = [], end = u => Math.pow(Math.max(0, Math.sin(u * Math.PI)), .4), wall = r => 44 * Math.max(0, Math.min(1, (r - R - 6) / 32)) ** 1.4;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const u = i / n, v = j / m, e = end(u), run = Math.abs(Math.sin(u * Math.PI * 3.5 + a)) ** 1.5 * (.6 + .4 * Math.sin(u * 9 + a * 3)), len = (24 + 24 * l + 46 * l * run) * e;
        const r = R + 40 + 16 * e - v * (16 * e + len), b = a + (u - .5) * arc, fat = Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2)) * e * (13 + 11 * run * v + 3 * Math.sin(u * 23 + v * 5));
        pos.push(Math.cos(b) * r, -Math.sin(b) * r, wall(r) + fat); if (i < n && j < m) { const q = i * (m + 1) + j; idx.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); goo.side = T.DoubleSide; s.add(mesh(geo, goo));
      for (const [k, d, z] of [[.05, 58, .3], [-.13, 74, .2], [.17, 86, .13]]) { const m = mesh(blob, goo, Math.cos(a + k * w) * (R - d), Math.sin(a + k * w) * (R - d), 0); m.scale.set(46 * z, 52 * z, 7); m.rotation.z = -a; s.add(m); }
    }
    const e = [-590, -560, 590, 560]; return [s, overhead(...e, 2100, 260), ...box(e), 1.5];
  },
  grill() { // Hot Pepper: a kettle barbecue with live coals under the bars
    const s = newScene(820), R = 430, V = (r, z) => new T.Vector2(r, z); floorShadow(s, -70, .6); s.children[0].intensity = 2.2;
    const spin = (pts, m) => { const o = mesh(new T.LatheGeometry(pts, 160), m); o.geometry.rotateX(Math.PI / 2); s.add(o); return o; };
    const ember = painted(R + 14, R + 14, g => { g.fillStyle = '#5a0f04'; g.fillRect(-R - 14, -R - 14, R * 2 + 28, R * 2 + 28); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 260; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * R, r = 18 + rnd() * 46, x = Math.cos(a) * d, y = Math.sin(a) * d, q = g.createRadialGradient(x, y, 1, x, y, r), k = .15 + rnd() * .32; q.addColorStop(0, `rgba(255,${110 + rnd() * 90 | 0},20,${k})`); q.addColorStop(1, 'rgba(255,50,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); } });
    const bed = new T.Mesh(new T.CircleGeometry(R + 10, 96), new T.MeshBasicMaterial({ map: ember })); bed.position.z = -62; s.add(bed);
    const n = 520, coals = new T.InstancedMesh(C.coal(), phys({ color: 0xffffff, roughness: .95, emissive: 0x4a1002, emissiveIntensity: .55 }), n), M = new T.Object3D(), K = new T.Color();
    for (let i = 0; i < n; i++) { const a = i * 2.39996, d = Math.sqrt((i + .5) / n) * (R - 10), z = 17 + rnd() * 10; M.position.set(Math.cos(a) * d + rnd() * 10, Math.sin(a) * d + rnd() * 10, -52 + rnd() * 6); M.scale.set(z, z * (.7 + rnd() * .3), 13); M.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); M.updateMatrix(); coals.setMatrixAt(i, M.matrix); coals.setColorAt(i, K.setScalar(.03 + rnd() * .08)); }
    coals.castShadow = coals.receiveShadow = true; s.add(coals);
    const iron = phys({ color: 0x6b6976, roughness: .42, metalness: .45, clearcoat: .4, envMapIntensity: 1 });
    for (let y = -R + 12; y < R; y += 31) { const w = Math.sqrt(R * R - y * y) * 2 + 16, b = mesh(new T.CapsuleGeometry(11, w, 6, 20), iron, 0, y, -11); b.rotation.z = Math.PI / 2; b.receiveShadow = false; s.add(b); }
    for (const x of [-210, 210]) { const w = Math.sqrt(R * R - x * x) * 2, b = mesh(new T.CapsuleGeometry(7, w, 6, 16), iron, x, 0, -24); s.add(b); }
    s.add(mesh(new T.TorusGeometry(R + 6, 9, 20, 160), iron, 0, 0, -6));
    const enamel = phys({ color: 0xc9231a, roughness: .2, clearcoat: 1, clearcoatRoughness: .06, side: T.DoubleSide }), dark = phys({ color: 0x241c26, roughness: .6, side: T.DoubleSide, emissive: 0x3a0c02 });
    spin([V(R + 12, -70), V(R + 22, -20), V(R + 30, 30), V(R + 34, 44)], dark); spin([V(R + 34, 44), V(R + 40, 50), V(R + 50, 48), V(R + 54, 40), V(R + 50, 0), V(R + 30, -50), V(R - 20, -68)], enamel);
    const wood = phys({ color: 0x9a5a2c, roughness: .5, clearcoat: .5 }), steel = phys({ color: 0xd8dce6, metalness: 1, roughness: .22 });
    for (const k of [-1, 1]) { const h = mesh(new T.CapsuleGeometry(14, 120, 12, 28), wood, k * (R + 98), 0, 30); s.add(h); for (const y of [-52, 52]) { const r = mesh(new T.CylinderGeometry(6.5, 6.5, 60, 20), steel, k * (R + 72), y, 30); r.rotation.z = Math.PI / 2; s.add(r); } }
    const e = [-590, -560, 590, 560]; return [s, overhead(...e, 2100, 260), ...box(e), 1.5];
  },
  plate() { // Crumb Grab: the picnic plate
    const s = newScene(820), R = 430, V = (r, z) => new T.Vector2(r, z); floorShadow(s, -34, .55); s.children[0].intensity = 2.9; s.children[2].intensity = .3;
    const china = c => phys({ color: c, roughness: .16, clearcoat: 1, clearcoatRoughness: .04, side: T.DoubleSide, envMapIntensity: .8 });
    const glaze = g => {
      const f = g.createRadialGradient(-120, -140, 30, 0, 0, R + 14); f.addColorStop(0, '#fffaf0'); f.addColorStop(.7, '#f6eee0'); f.addColorStop(1, '#dfd2bd'); g.fillStyle = f; g.fillRect(-R - 14, -R - 14, R * 2 + 28, R * 2 + 28);
      g.strokeStyle = 'rgba(58,110,200,.55)'; g.lineWidth = 5; for (const r of [408, 396]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.lineWidth = 2; }
      for (let i = 0; i < 28; i++) { g.save(); g.rotate(i / 28 * Math.PI * 2); g.translate(370, 0); g.fillStyle = 'rgba(58,110,200,.5)'; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(0, k * 11, 13, 5, k * .7, 0, 7); g.fill(); } g.beginPath(); g.arc(14, 0, 4.5, 0, 7); g.fill(); g.restore(); }
      g.strokeStyle = 'rgba(58,110,200,.22)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.stroke();
      for (let i = 0; i < 12; i++) { g.save(); g.rotate(i / 12 * Math.PI * 2); g.fillStyle = 'rgba(58,110,200,.16)'; g.beginPath(); g.ellipse(58, 0, 40, 12, 0, 0, 7); g.fill(); g.restore(); }
    };
    const floor = mesh(new T.CircleGeometry(R + 14, 128), phys({ map: painted(R + 14, R + 14, glaze), roughness: .24, clearcoat: .8, clearcoatRoughness: .1, envMapIntensity: .3, specularIntensity: .5 })); s.add(floor);
    const spin = (pts, c) => { const o = mesh(new T.LatheGeometry(pts, 160), china(c)); o.geometry.rotateX(Math.PI / 2); s.add(o); };
    spin([V(R + 6, 0), V(R + 18, 4), V(R + 28, 14), V(R + 36, 26)], 0xf2e8d6); spin([V(R + 36, 26), V(R + 50, 36)], 0x2f6fd8); spin([V(R + 50, 36), V(R + 66, 43)], 0xf6eddc); spin([V(R + 66, 43), V(R + 72, 44), V(R + 75, 40), V(R + 70, 33), V(R + 30, 2), V(R - 40, -26), V(0, -30)], 0x2f6fd8);
    const e = [-560, -550, 560, 550]; return [s, overhead(...e, 2100, 260), ...box(e), 1.5];
  },
  /* What the arenas stand on, shot like a photo with the background out of focus. Drawn to fill any screen. */
  'bg-stove'() {
    const s = tableScene(['#3b3566', '#352f5e', '#403a6e', '#322c58'], '#120c2c'), add = (o, ...a) => (s.add(place(o, ...a)), o);
    const hob = slab(860, 600, 50, 14, 10, phys({ color: 0x2b2745, roughness: .3, clearcoat: 0, envMapIntensity: .12, specularIntensity: .4 })); hob.position.set(0, 20, -20); s.add(hob);
    const edge = slab(872, 612, 60, 8, 6, phys({ color: 0xcfd3e2, metalness: 1, roughness: .25 }), [856, 596, 48]); edge.position.set(0, 20, -8); s.add(edge);
    for (const [x, y] of [[-740, -330], [740, -330], [-740, 330], [740, 360]]) for (const r of [120, 92, 60]) s.add(mesh(new T.TorusGeometry(r, 5, 12, 80), phys({ color: 0x5a5672, metalness: .7, roughness: .4 }), x, y, 8));
    add(C.tomato(74), -845, -440, 60, 1, 20); add(C.tomato(60), -720, -478, 50, 1, 80); add(C.leaf(), -610, -480, 26, 1.3, 30); add(C.spoon(), 790, -60, 40, 1, 78); add(C.lemon(), 850, 440, 50, 1.1, 30); add(C.leaf(), 720, 490, 24, 1.2, -20); add(C.chilli(), -850, 200, 40, 1.4, 40);
    return shot(s);
  },
  'bg-table'() {
    const s = tableScene(['#413a78', '#39336c', '#474084', '#352f64'], '#130c30'), add = (o, ...a) => s.add(place(o, ...a));
    add(C.carton([0xff5a4e, 0xffc21a, 0x3b8cff, 0xff74c4, 0, 0x2fc66a]), -800, -390, 30, 1.05, -14); add(C.tomato(86), 830, -410, 70, 1, 0); add(C.tomato(66), 690, -480, 54, 1, 50); add(C.leaf(), 760, -300, 26, 1.4, 60); add(C.leaf(0x58c04f), 890, -260, 26, 1.2, 110);
    add(C.lemon(), -860, 330, 50, 1.2, -30); add(C.lemon(), -760, 470, 46, 1, 60); add(C.spoon(), 820, 330, 40, 1.15, 118); add(C.cookie(80), 560, 510, 26, 1, 0);
    return shot(s);
  },
  'bg-alley'() { // wet cobbles behind the restaurant
    const s = newScene(1100); s.children[0].intensity = 1.5; const base = mesh(new T.PlaneGeometry(2400, 1600), phys({ color: 0x14121f, roughness: .3, clearcoat: .6 }), 0, 0, -34); s.add(base);
    const stone = slab(56, 40, 16, 14, 11, null).geometry, n = 23 * 18, im = new T.InstancedMesh(stone, phys({ color: 0xffffff, roughness: .34, clearcoat: .8, clearcoatRoughness: .25 }), n), M = new T.Object3D(), K = new T.Color(); let i = 0;
    for (let y = 0; y < 18; y++) for (let x = 0; x < 23; x++) { M.position.set((x - 11 + (y % 2) / 2) * 116 + rnd() * 5, (y - 8.5) * 84 + rnd() * 5, -44 + rnd() * 7); M.rotation.set((rnd() - .5) * .12, (rnd() - .5) * .12, (rnd() - .5) * .06); M.updateMatrix(); im.setMatrixAt(i, M.matrix); im.setColorAt(i++, K.setHSL(.68 + rnd() * .08, .22, .13 + rnd() * .08)); } im.castShadow = im.receiveShadow = true; s.add(im);
    const add = (o, ...a) => s.add(place(o, ...a)), tin = phys({ color: 0xc3cad8, metalness: .9, roughness: .25 });
    for (const [x, y, a, c] of [[-820, -360, .5, 0xe8412f], [840, 350, -.7, 0x2f7bff]]) { const g = new T.Group(); g.add(mesh(new T.CylinderGeometry(58, 58, 150, 48), phys({ color: c, roughness: .35, clearcoat: .6 }))); for (const k of [-1, 1]) g.add(mesh(new T.CylinderGeometry(60, 60, 10, 48), tin, 0, k * 76, 0)); g.position.set(x, -y, 40); g.rotation.z = a; s.add(g); }
    add(C.carton([0, 0xfff0d8, 0, 0, 0, 0x9bd12e]), -810, 400, 0, .82, 24); add(C.tomato(58), 790, -420, 10, 1, 40); add(C.lemon(0xb9c23a), 880, -330, 6, .8, 50);
    add(C.leaf(0x6f9a35), -640, 470, 10, 1.3, 40); add(C.leaf(0x8a7a30), 640, -470, 10, 1.2, -30); const slime = mesh(new T.SphereGeometry(1, 48, 32), phys({ color: 0x8edb1f, roughness: .06, clearcoat: 1, emissive: 0x2c5200 }), 700, 480, -26); slime.scale.set(150, 60, 14); s.add(slime);
    const lamp = new T.PointLight(0x9dff4a, 900000, 0, 2); lamp.position.set(-900, 300, 420); s.add(lamp); const pink = new T.PointLight(0xff5fc8, 700000, 0, 2); pink.position.set(950, -250, 420); s.add(pink);
    return shot(s, 5);
  },
  'bg-deck'() { // a wooden deck at dusk
    const s = tableScene(['#5a3a2e', '#4e3128', '#644234', '#472b24'], '#1c0c0a', 9), add = (o, ...a) => s.add(place(o, ...a)); s.children[0].intensity = 1.6;
    add(C.chilli(), -850, -380, 40, 1.9, 35); add(C.chilli(), -730, -440, 40, 1.6, 80); add(C.chilli(), 850, 380, 40, 1.9, -140); add(C.chilli(), 740, 450, 40, 1.5, -80); add(C.lemon(0x9ed62e), 850, -400, 46, 1.05, 20); add(C.lemon(0x9ed62e), 730, -470, 42, .9, -40); add(C.leaf(), -640, -490, 20, 1.2, 10); add(C.spoon(), -830, 330, 40, 1.1, 60);
    const heat = new T.PointLight(0xff6a20, 2600000, 0, 2); heat.position.set(0, 0, 500); s.add(heat); return shot(s);
  },
  'bg-picnic'() { // gingham on the grass
    const s = newScene(1100); s.children[0].intensity = 2.3; const W = 1150, H = 760;
    const cloth = painted(W, H, g => { g.fillStyle = '#fff3e6'; g.fillRect(-W, -H, W * 2, H * 2); g.fillStyle = 'rgba(226,40,58,.62)'; for (let x = -W; x < W; x += 120) g.fillRect(x, -H, 60, H * 2); for (let y = -H; y < H; y += 120) g.fillRect(-W, y, W * 2, 60); g.globalAlpha = .12; g.strokeStyle = '#7a1420'; for (let x = -W; x < W; x += 4) { g.beginPath(); g.moveTo(x, -H); g.lineTo(x, H); g.stroke(); } }, 1);
    const geo = new T.PlaneGeometry(W * 2, H * 2, 140, 90), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = Math.min(1, Math.max(0, (Math.hypot(x, y) - 480) / 250)); p.setZ(i, k * (11 * Math.sin(x / 95 + y / 210) + 9 * Math.sin(y / 80 - x / 260))); } geo.computeVertexNormals();
    const m = mesh(geo, phys({ map: cloth, roughness: .9 }), 0, 0, -30); s.add(m); const add = (o, ...a) => s.add(place(o, ...a));
    add(C.cookie(96), -830, -390, 26, 1, 10); add(C.cookie(84), -690, -470, 40, 1, 60, 12); add(C.lemon(), 840, -400, 46, 1.15, 25); add(C.lemon(), 720, -470, 42, 1, -30); add(C.tomato(80), 850, 390, 60, 1); add(C.leaf(), 730, 460, 16, 1.3, 20); add(C.cookie(78), -840, 380, 22, 1, 90); add(C.spoon(), -720, 440, 24, .9, 20);
    return shot(s, 5);
  },
  /* ---------- the cast and the props ---------- */
  async chefman() { // a full turn from his back to his glare, 13 views
    const s = newScene(420), who = new T.Group(); s.add(who);
    const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = mesh(geo, mat, x, y, z); m.scale.set(sx, sy, sz); who.add(m); return m; };
    const ball = new T.SphereGeometry(1, 48, 32), white = phys({ color: 0xfffaf0, roughness: .62 }), skin = phys({ color: 0xf0a878, roughness: .5, clearcoat: .3 }), ink = phys({ color: 0x1b1238, roughness: .25, clearcoat: 1 }), hair = phys({ color: 0x6b3417, roughness: .6 }), red = phys({ color: 0xff4b43, roughness: .4, clearcoat: .6 });
    add(new T.CapsuleGeometry(66, 74, 16, 48), white, 0, 152, 0, 1, 1, .86);
    for (const k of [-1, 1]) { const a = add(new T.CapsuleGeometry(21, 72, 12, 24), white, k * 70, 140, 6); a.rotation.z = k * .24; add(ball, skin, k * 82, 196, 12, 21, 21, 21); }
    for (const y of [122, 156, 190]) for (const x of [-20, 20]) add(ball, red, x, y, 55, 7, 7, 5);
    add(new T.TorusGeometry(40, 13, 20, 48), red, 0, 74, 4).rotation.x = Math.PI / 2;
    add(ball, skin, 0, 0, 0, 62, 60, 58); for (const k of [-1, 1]) add(ball, skin, k * 61, 6, -4, 13, 17, 11);
    add(ball, hair, 0, -2, -10, 63.5, 56, 54);
    for (const k of [-1, 1]) {
      add(ball, phys({ color: 0xffffff, roughness: .15, clearcoat: 1 }), k * 22, -8, 48, 15, 18, 12); add(ball, ink, k * 19, -6, 59, 7.5, 9, 4); add(ball, white, k * 19 - 3, -10, 62.4, 2.4, 2.8, 1.4);
      const b = add(new T.CapsuleGeometry(5, 25, 8, 16), hair, k * 25, -33, 56); b.rotation.z = Math.PI / 2 + k * .42;
      const w = add(new T.CapsuleGeometry(8.5, 24, 10, 20), hair, k * 17, 26, 57); w.rotation.z = Math.PI / 2 - k * .34;
    }
    add(ball, phys({ color: 0xff8d6b, roughness: .4, clearcoat: .5 }), 0, 9, 62, 13, 12, 13);
    add(new T.CylinderGeometry(54, 50, 36, 64), white, 0, -60, 0); add(new T.TorusGeometry(51.5, 3.4, 12, 64), red, 0, -47, 0).rotation.x = Math.PI / 2;
    for (const [x, y, z, r] of [[-36, -102, 10, 34], [36, -102, 10, 34], [0, -112, 18, 40], [0, -104, -28, 38], [-26, -104, -20, 32], [26, -104, -20, 32]]) add(ball, white, x, y, z, r, r * .94, r);
    const e = [-125, -170, 125, 262], out = [];
    for (let i = 0; i < 13; i++) { who.rotation.y = Math.PI - i / 12 * (Math.PI + .38); out.push(shoot(s, front(...e), ...box(e), 1.6)); if (i % 4 === 3) await breathe(); }
    strike(s); return out;
  },
  tomato() { return turntable(16, 40, g => g.add(C.tomato(20, .66))); },
  chilli() { const s = newScene(160), e = [-60, -90, 60, 70]; s.children[0].shadow.normalBias = .3; s.add(C.chilli()); const out = [shoot(s, front(...e), ...box(e), 2.4)]; strike(s); return out; },
  butterpat() {
    return turntable(48, 56, g => {
      const b = slab(29, 23, 8, 14, 6, phys({ color: 0xffd84a, roughness: .28, clearcoat: .8, clearcoatRoughness: .2 })); b.position.z = -12; g.add(b);
      const c = slab(12, 9, 4, 1.4, 1.6, phys({ color: 0xfff0a0, roughness: .3, clearcoat: .8 })); c.position.set(-7, 5, 13); g.add(c);
    });
  },
  racket() { // a tiny frying pan, seen face on
    const s = newScene(80), g = new T.Group(); s.add(g); s.children[0].shadow.normalBias = .15;
    const pan = C.skillet(18.5); pan.children[3].visible = pan.children[4].visible = false; pan.children[0].material.color.set(0x8b90ac); pan.children[0].material.roughness = .3; pan.position.y = 16; g.add(pan);
    const h = slab(4.6, 14, 4, 3, 2, phys({ color: 0xffb648, roughness: .35, clearcoat: 1 })); h.position.y = -19; g.add(h);
    const e = [-30, -46, 30, 40], out = [shoot(s, front(...e), ...box(e), 3)]; strike(s); return out;
  },
  crumb() { return turntable(8, 18, g => { const geo = new T.DodecahedronGeometry(9, 1), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .14 * Math.sin(p.getX(i) * 1.7 + p.getY(i) * 2.3) + .1 * Math.sin(p.getZ(i) * 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .86, p.getZ(i) * k); } geo.computeVertexNormals(); g.add(mesh(geo, phys({ color: 0xe39a45, roughness: .75 }))); for (let i = 0; i < 4; i++) g.add(mesh(new T.SphereGeometry(1.9, 12, 10), phys({ color: 0x5a2b18, roughness: .4 }), Math.cos(i * 1.7) * 5, Math.sin(i * 1.7) * 5, 6.4)); }); },
  gold() { return turntable(12, 26, g => {
    const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 7.5 : 14.5; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const m = mesh(new T.ExtrudeGeometry(s, { depth: 3, bevelEnabled: true, bevelSize: 3, bevelThickness: 3.4, bevelSegments: 5 }), phys({ color: 0xffc21a, metalness: .85, roughness: .18, clearcoat: 1 })); g.add(m); }); },
};
// Eggs that left the pan too soon end up like this: one per shell colour would be too much, so the yolk is for everyone.
SETS.fried = () => {
  const s = newScene(160), e = [-80, -72, 80, 72], white = new T.Shape(), n = 40; s.children[0].shadow.normalBias = .4;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = 54 + 7 * Math.sin(a * 3 + 1) + 5 * Math.sin(a * 5) + 3 * Math.sin(a * 8 + 2); i ? white.lineTo(Math.cos(a) * r, Math.sin(a) * r * .86) : white.moveTo(Math.cos(a) * r, Math.sin(a) * r * .86); }
  const w = new T.ExtrudeGeometry(white, { depth: .5, bevelEnabled: true, bevelSize: 7, bevelThickness: 5, bevelSegments: 8 }); s.add(mesh(w, phys({ color: 0xfffaf0, roughness: .22, clearcoat: 1, clearcoatRoughness: .08 })));
  const y = mesh(new T.SphereGeometry(1, 48, 32), phys({ color: 0xffa90a, roughness: .12, clearcoat: 1, clearcoatRoughness: .03 }), -3, 0, 5); y.scale.set(24, 24, 15); s.add(y);
  const out = [shoot(s, front(...e), ...box(e), 2.4)]; strike(s); return out;
};
SETS.crown = () => { const s = newScene(160), e = [-64, -56, 64, 40]; s.children[0].shadow.normalBias = .3; warm(s); s.add(C.crown()); const out = [shoot(s, front(...e), ...box(e), 3)]; strike(s); return out; };

/* ---------- photographs of the table ---------- */
function tableScene(base, dark, planks = 7) {
  const s = newScene(1100); s.children[0].intensity = 1.9;
  s.add(top(1200, 800, 4, painted(1200, 800, g => woodGrain(g, 1200, 800, base, dark, planks), 1), -30, { roughness: .42, clearcoat: .5 })); return s;
}
function shot(s, soft = 3.2) { const e = [-960, -540, 960, 540]; return [s, overhead(...e, 2100, 300), ...box(e), .84, soft]; } // the last number is how far out of focus it is

/* ---------- covers and the home page ---------- */
const PX = 3, warm = s => { s.children[0].intensity = 2.5; s.children[2].intensity = .2; s.add(new T.HemisphereLight(0xffffff, 0xffb9a0, 1.35)); }; // soft light from everywhere, so every colour stays bright
function coverScene(a, b, build) {
  const s = newScene(230); s.children[0].shadow.normalBias = .5; s.children[0].shadow.radius = 7; s.children[0].position.set(-500, 700, 1000); warm(s);
  const rays = painted(190, 120, g => { g.fillStyle = b; g.fillRect(-190, -120, 380, 240); g.fillStyle = a; for (let i = 0; i < 16; i++) { g.save(); g.rotate(i * Math.PI / 8 + .2); g.beginPath(); g.moveTo(0, 0); g.lineTo(-24, -330); g.lineTo(24, -330); g.fill(); g.restore(); } const v = g.createRadialGradient(0, 0, 10, 0, 0, 190); v.addColorStop(0, 'rgba(255,255,255,.42)'); v.addColorStop(.5, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(20,0,60,.3)'); g.fillStyle = v; g.fillRect(-190, -120, 380, 240); }, 3);
  const wall = mesh(new T.PlaneGeometry(380, 240), new T.MeshStandardMaterial({ map: rays, roughness: .9, envMapIntensity: .5 }), 0, 0, -70); s.add(wall);
  build((o, x, y, k = 1, turn = 0, tip = 0, z = 0, yaw = 0) => { s.add(place(o, x - 150, y - 90, z, k, turn, tip, yaw)); return o; });
  const e = [-150, -90, 150, 90]; return [s, front(...e), ...box(e), PX];
}
const COVERS = {
  shuffle: ['#c79bff', '#6f3ad6', add => { add(C.egg('#ffc21a', 'wink'), 118, 98, .66, -8); add(C.die(), 226, 118, .62, 14, 24, 20, -30); add(C.die(), 48, 134, .42, -20, 20, 0, 34); add(C.bolt(), 236, 44, .5, 16); }],
  party: ['#ffb3dc', '#f0307c', add => { add(C.egg('#3b8cff', 'happy'), 70, 122, .5, -14); add(C.egg('#2fc66a', 'wink'), 230, 122, .5, 14); add(C.egg('#ffc21a', 'win'), 150, 122, .6, 0, 0, 50); add(C.crown(), 150, 48, .64, -5, 0, 60); add(C.star(), 40, 40, .5, -14); add(C.star(), 258, 42, .5, 16); }],
  rumble: ['#ff9a5c', '#e0312f', add => { add(C.skillet(108), 132, 146, 1, -5, -62, 40); add(C.egg('#ffc21a', 'fierce', { band: 1 }), 100, 80, .53, -20, 0, 130); add(C.egg('#ff74c4', 'shock'), 206, 62, .44, 24, 0, 110); add(C.bolt(), 154, 34, .42, 10, 0, 60); }],
  tennis: ['#8be36b', '#1f9e5a', add => { add(C.egg('#ff5a4e', 'fierce', { band: 1 }), 108, 98, .68, -8); add(C.skillet(36), 196, 104, 1, -52, -16, 60); add(C.tomato(32), 246, 50, 1, 16, 20, 60); add(C.star(), 40, 40, .42, -18); }],
  rotten: ['#d6f06a', '#6d8f1c', add => { add(C.egg('#9bd12e', 'cool', { shades: 1 }), 150, 100, .74, 10); const goo = phys({ color: 0x7ec81a, roughness: .06, clearcoat: 1, emissive: 0x1e3a00 }); for (const [x, w, h] of [[14, 34, 40], [58, 26, 22], [100, 24, 14], [205, 26, 16], [248, 26, 34], [288, 34, 52]]) { const g = new T.Group(), b = mesh(new T.SphereGeometry(1, 32, 24), goo); b.scale.set(w, h, 20); g.add(b); const d = mesh(new T.SphereGeometry(1, 32, 24), goo, 0, h * .9, 4); d.scale.set(w * .3, h * .55, 9); g.add(d); add(g, x, 0, 1, 0, 0, 0); } }],
  chef: ['#ffd76a', '#f07a1c', add => { add(C.egg('#fff0d8', 'fierce', { hat: 1 }), 146, 128, .66, 5); add(C.spoon(), 236, 104, .36, 116, 0, 30); add(C.tomato(20), 50, 138, 1, 0, 20, 20); add(C.bolt(), 66, 52, .5, -12); }],
  curling: ['#a8ecff', '#2a86e8', add => { add(C.plateTarget(), 212, 92, 1.02, 0, 16, -10, 22); add(C.egg('#ff74c4', 'happy'), 104, 104, .58, -20, 0, 50); }],
  butter: ['#7fe3d0', '#12857f', add => { add(C.egg('#3b8cff', 'cool', { shades: 1 }), 96, 96, .64, -9); add(C.butterBlock(), 212, 112, .74, -6, 26, 20, -28); add(C.star(), 262, 38, .42, 14); }],
  pepper: ['#ff9a4a', '#b81a3c', add => { add(C.egg('#ffc21a', 'shock'), 112, 102, .68, 10); add(C.chilli(), 224, 98, 1.02, -14, 0, 40); add(C.chilli(), 40, 48, .5, -40, 0, 0); }],
  crumbs: ['#ffd0e4', '#d8457f', add => { add(C.egg('#ff8a2a', 'win'), 150, 98, .7, -7); add(C.cookie(34), 52, 108, 1, 20, -14, 40, 24); add(C.cookie(28), 246, 70, 1, -14, 12, 30, -24); add(C.cookie(19), 230, 144, 1, 0, 20, 60, -10); }],
};
for (const [id, a] of Object.entries(COVERS)) SETS['cover-' + id] = () => coverScene(...a);
const HERO = { // four layers with one frame, so the eggs can still be tossed on the page
  pan: s => { s.add(place(C.skillet(194), -56, 146, -40, 1, -6, -66)); const g = new T.Shape(), k = 11; for (let i = 0; i < k * 2; i++) { const a = i / (k * 2) * Math.PI * 2 + .16, r = i % 2 ? 170 : 300 + 44 * Math.sin(i * 2.7), x = Math.cos(a) * r * 1.12, y = Math.sin(a) * r * .8 + 30; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath();
    const m = mesh(new T.ExtrudeGeometry(g, { depth: 14, bevelEnabled: true, bevelSize: 8, bevelThickness: 8, bevelSegments: 5 }), phys({ color: 0x7a3cf0, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }), 0, 0, -420); s.add(m);
    for (const [o, x, y, k2, t] of [[C.star(), -232, -160, .95, -15], [C.star(), 236, 60, .7, 15], [C.star(), -290, 120, .7, 13], [C.bolt(), 306, -72, 1, 24], [C.tomato(26), 214, 206, 1, 20], [C.chilli(), -300, -20, .62, -40]]) s.add(place(o, x, y, 40, k2, t)); },
  left: s => s.add(place(C.egg('#22c8f0', 'shock', { arms: [[-124, -40, -30], [122, 6, 40]], feet: [[-52, 120, .3], [46, 126, -.2]] }), -190, 6, 20, .78, -20)),
  right: s => s.add(place(C.egg('#ff74c4', 'wink', { arms: [[-122, 10, -40], [122, -56, 24]], feet: [[-50, 124, .3], [50, 118, -.3]] }), 158, -30, 10, .8, 20)),
  lead: s => s.add(place(C.egg('#ffc21a', 'happy', { band: 1, arms: [[-138, -20, -40, 1.1], [136, -70, 20, 1.1]], feet: [[-56, 118, .3], [54, 122, -.2]] }), -26, -82, 80, 1.14, -8)),
};
for (const [id, build] of Object.entries(HERO)) SETS['hero-' + id] = () => { const s = newScene(420); s.children[0].shadow.normalBias = .6; warm(s); build(s); const e = [-380, -275, 380, 275]; return [s, front(...e), ...box(e), 2]; };
const box = e => [e[0], e[1], e[2] - e[0], e[3] - e[1]];
async function turntable(frames, half, build) { // light stays put while the prop turns, so highlights never spin with it
  const s = newScene(half * 2), g = new T.Group(); s.add(g); build(g); s.children[0].shadow.normalBias = .15;
  const e = [-half, -half, half, half], out = [];
  for (let i = 0; i < frames; i++) { g.rotation.z = -i / frames * Math.PI * 2; out.push(shoot(s, front(...e), ...box(e), 3)); if (i % 8 === 7) await breathe(); }
  strike(s); return out;
}
// Egg shells for every colour anyone can wear. The faces are still drawn live, on top.
async function shells(colors) {
  const s = newScene(260), pts = eggProfile(72).map(([x, y]) => new T.Vector2(Math.max(0, x) * 100, -y * 100)).reverse();
  const mat = phys({ roughness: .27, clearcoat: 1, clearcoatRoughness: .07, sheen: .35, sheenRoughness: .5 }), egg = mesh(new T.LatheGeometry(pts, 96), mat); s.add(egg); egg.receiveShadow = false;
  s.children[0].intensity = 2.5; s.children[2].visible = false; s.add(new T.HemisphereLight(0xffffff, 0xffb9a0, 1.1)); // warm bounce from below, no second glint
  const e = [-104, -120, 104, 106], out = new Map();
  for (const c of colors) { mat.color.set(c); mat.sheenColor.set(c); const a = shoot(s, front(...e), ...box(e), 1.7); out.set(c, { cv: a.cv, x: a.x / 100, y: a.y / 100, w: a.w / 100, h: a.h / 100 }); await breathe(); }
  strike(s); return out;
}

/* ---------- the bake ---------- */
gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
gl.setPixelRatio(1); gl.setClearColor(0, 0); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = .96; // keeps the candy colours saturated
env = studio();
const colors = [...new Set([...COLORS.map(c => c.c), ...TEAM_TINTS.flat(), '#9bd12e'])];
export const names = [...Object.keys(SETS), 'shells'];
// Every picture is a strip of equal frames: { src, n, x, y, w, h } with x..h in game units.
export async function bake(name) {
  let made = name === 'shells' ? await shells(colors) : await SETS[name](), frames;
  if (made[0]?.isScene) {
    const [s, cam, x, y, w, h, px, soft] = made; frames = [shoot(s, cam, x, y, w, h, px)];
    if (soft) { // depth of field, and darker corners so the arena stays the brightest thing in the room
      const f = frames[0], cv = canvas(f.cv.width, f.cv.height), g = cv.getContext('2d'); g.filter = `blur(${soft}px)`; g.drawImage(f.cv, -8, -8, cv.width + 16, cv.height + 16); g.filter = 'none';
      const v = g.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * .2, cv.width / 2, cv.height / 2, cv.width * .62); v.addColorStop(0, `rgba(10,4,30,${soft > 4 ? .3 : .1})`); v.addColorStop(1, `rgba(10,4,30,${soft > 4 ? .72 : .58})`); g.fillStyle = v; g.fillRect(0, 0, cv.width, cv.height); f.cv = cv;
    }
  }
  else frames = made instanceof Map ? [...made.values()] : made;
  const f = frames[0], strip = canvas(f.cv.width * frames.length, f.cv.height), g = strip.getContext('2d');
  frames.forEach((a, i) => g.drawImage(a.cv, i * f.cv.width, 0));
  const { x, y, w, h } = f; return { src: strip.toDataURL('image/webp', name.startsWith('bg-') ? .82 : .92), n: frames.length, x, y, w, h, ...(name === 'shells' && { colors }) };
}
