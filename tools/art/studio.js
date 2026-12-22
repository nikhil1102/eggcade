// The 3D models behind the arenas, eggs and props. Only tools/art/bake.py runs this: it renders every model
// once and saves the pictures in art/, so no TV ever has to. Change a model here, then bake again.
import { COLORS, eggProfile } from '../../js/shared.js';
import { TEAM_TINTS } from '../../js/games/pan.js';
import * as T from '../../vendor/three.module.min.js';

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
  pan() {
    const s = newScene(820), R = 430, V = (r, z) => new T.Vector2(r, z);
    floorShadow(s, -46, .16); // it sits on a flame, so barely any shadow
    const lathe = (pts, mat) => { const m = mesh(new T.LatheGeometry(pts, 160), mat); m.geometry.rotateX(Math.PI / 2); return m; };
    // non-stick floor with the fine turned rings of a real pan
    const rings = painted(R + 14, R + 14, g => {
      const f = g.createRadialGradient(-110, -130, 20, 0, 0, R + 14); f.addColorStop(0, '#6a57b8'); f.addColorStop(.5, '#4a3b8c'); f.addColorStop(1, '#33286a'); g.fillStyle = f; g.fillRect(-R - 14, -R - 14, R * 2 + 28, R * 2 + 28);
      for (let r = 14; r < R; r += 7) { g.strokeStyle = r % 2 ? 'rgba(255,255,255,.05)' : 'rgba(10,4,40,.16)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      for (let i = 0; i < 1100; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * R; g.fillStyle = rnd() < .5 ? 'rgba(255,240,220,.16)' : 'rgba(10,4,40,.2)'; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, .7 + rnd() * 1.1, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(255,214,130,.34)'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 106, 0, 7); g.stroke();
    });
    const floor = mesh(new T.CircleGeometry(R + 14, 128), phys({ map: rings, roughness: .5, envMapIntensity: .22, specularIntensity: .45 })); s.add(floor);
    s.add(lathe([V(R + 6, 0), V(R + 16, 3), V(R + 25, 12), V(R + 32, 28), V(R + 36, 46), V(R + 38, 54)], phys({ color: 0x7a68cc, roughness: .42, clearcoat: .7, clearcoatRoughness: .25, side: T.DoubleSide })));
    const steel = phys({ color: 0xffca7a, metalness: .55, roughness: .3, clearcoat: .6, envMapIntensity: 1.6 });
    s.add(lathe([V(R + 37, 52), V(R + 38, 59), V(R + 43, 63), V(R + 49, 62), V(R + 52, 57), V(R + 51, 51), V(R + 46, 49)], steel)); // rolled rim
    s.add(lathe([V(R + 50, 53), V(R + 47, 24), V(R + 34, -14), V(R + 10, -34), V(0, -36)], phys({ color: 0xe8412f, roughness: .25, clearcoat: 1, clearcoatRoughness: .1, side: T.DoubleSide }))); // enamel
    const h = new T.Group(); h.rotation.z = -Math.PI * .22; s.add(h);
    const bar = (hw, hh, r, d, b, mat, x, z) => { const m = slab(hw, hh, r, d, b, mat); m.position.set(x, 0, z); h.add(m); return m; };
    bar(64, 40, 22, 8, 5, steel, R + 88, 30);
    for (const y of [-19, 19]) { const v = mesh(new T.SphereGeometry(8.5, 24, 16), steel); v.position.set(R + 66, y, 47); v.scale.z = .6; h.add(v); }
    const grip = new T.Shape(); grip.moveTo(0, -27); grip.bezierCurveTo(45, -37, 115, -30, 146, -38); grip.absarc(146, 0, 38, -Math.PI / 2, Math.PI / 2); grip.bezierCurveTo(115, 30, 45, 37, 0, 27); grip.closePath();
    const eye = new T.Path(); eye.absarc(148, 0, 14, 0, 7, true); grip.holes.push(eye);
    const gm = mesh(new T.ExtrudeGeometry(grip, { depth: 16, bevelEnabled: true, bevelSize: 9, bevelThickness: 11, bevelSegments: 8, curveSegments: 24 }), phys({ color: 0xf0523c, roughness: .34, clearcoat: 1, clearcoatRoughness: .14 }));
    gm.position.set(R + 128, 0, 34); h.add(gm);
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
  tomato() {
    return turntable(16, 40, (g) => {
      const pts = []; const geo = new T.SphereGeometry(20, 64, 40), p = geo.attributes.position; // five soft lobes
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), q = Math.hypot(x, y) / 20, k = 1 + .05 * Math.cos(a * 5) * q; p.setXYZ(i, x * k, y * k, z * .84 - (z > 0 ? 5 * Math.exp(-q * q * 9) : 0)); } geo.computeVertexNormals();
      g.add(mesh(geo, phys({ color: 0xff2f25, roughness: .2, clearcoat: 1, clearcoatRoughness: .05 })));
      for (let i = 0; i < 5; i++) { const l = mesh(new T.SphereGeometry(1, 20, 12), phys({ color: 0x3fc04a, roughness: .5 })); l.scale.set(9, 2.8, 1.5); const a = i / 5 * Math.PI * 2; l.position.set(Math.cos(a) * 8, Math.sin(a) * 8, 14.5); l.rotation.z = a; g.add(l); }
      const st = mesh(new T.CylinderGeometry(1.8, 2.4, 9, 12), phys({ color: 0x2d8f38 })); st.rotation.x = 1.35; st.position.z = 17; g.add(st); void pts;
    });
  },
  butterpat() {
    return turntable(48, 56, g => {
      const b = slab(29, 23, 8, 14, 6, phys({ color: 0xffd84a, roughness: .28, clearcoat: .8, clearcoatRoughness: .2 })); b.position.z = -12; g.add(b);
      const c = slab(12, 9, 4, 1.4, 1.6, phys({ color: 0xfff0a0, roughness: .3, clearcoat: .8 })); c.position.set(-7, 5, 13); g.add(c);
    });
  },
  racket() { // a tiny frying pan, seen face on
    const s = newScene(80), g = new T.Group(); s.add(g); s.children[0].shadow.normalBias = .15;
    const V = (r, z) => new T.Vector2(r, z), dark = phys({ color: 0x7584a8, roughness: .55, envMapIntensity: .35 });
    const bowl = mesh(new T.LatheGeometry([V(0, 0), V(16, 0), V(19, 2), V(21, 7), V(22.5, 7), V(21, 0), V(17, -4), V(0, -4)], 64), dark); bowl.geometry.rotateX(Math.PI / 2); bowl.position.y = 16; g.add(bowl);
    const h = slab(4.6, 14, 4, 3, 2, phys({ color: 0xffb648, roughness: .35, clearcoat: 1 })); h.position.y = -19; g.add(h);
    const e = [-30, -46, 30, 40], out = [shoot(s, front(...e), ...box(e), 3)]; strike(s); return out;
  },
  crumb() { return turntable(8, 18, g => { const geo = new T.DodecahedronGeometry(9, 1), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .14 * Math.sin(p.getX(i) * 1.7 + p.getY(i) * 2.3) + .1 * Math.sin(p.getZ(i) * 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .86, p.getZ(i) * k); } geo.computeVertexNormals(); g.add(mesh(geo, phys({ color: 0xe39a45, roughness: .75 }))); for (let i = 0; i < 4; i++) g.add(mesh(new T.SphereGeometry(1.9, 12, 10), phys({ color: 0x5a2b18, roughness: .4 }), Math.cos(i * 1.7) * 5, Math.sin(i * 1.7) * 5, 6.4)); }); },
  gold() { return turntable(12, 26, g => {
    const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 7.5 : 14.5; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const m = mesh(new T.ExtrudeGeometry(s, { depth: 3, bevelEnabled: true, bevelSize: 3, bevelThickness: 3.4, bevelSegments: 5 }), phys({ color: 0xffc21a, metalness: .85, roughness: .18, clearcoat: 1 })); g.add(m); }); },
};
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
  if (made[0]?.isScene) { const [s, cam, ...rest] = made; frames = [shoot(s, cam, ...rest)]; }
  else frames = made instanceof Map ? [...made.values()] : made;
  const f = frames[0], strip = canvas(f.cv.width * frames.length, f.cv.height), g = strip.getContext('2d');
  frames.forEach((a, i) => g.drawImage(a.cv, i * f.cv.width, 0));
  const { x, y, w, h } = f; return { src: strip.toDataURL('image/webp', .92), n: frames.length, x, y, w, h, ...(name === 'shells' && { colors }) };
}
