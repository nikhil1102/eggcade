// Small tools for building 3D models out of simple shapes.
import * as T from '../../vendor/three.module.min.js';

let seed = 11;
export const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647); // the same museum every time

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(), C = new T.Color();
// Place a shape: position, rotation, scale and one colour (or a colour for each point).
export function put(geo, { at = [0, 0, 0], turn = [0, 0, 0], size = 1, color } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), s = typeof size === 'number' ? [size, size, size] : size;
  if (color) {
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { C.set(typeof color === 'function' ? color(p.getX(i), p.getY(i), p.getZ(i)) : color); C.toArray(c, i * 3); }
    g.setAttribute('color', new T.BufferAttribute(c, 3));
  }
  return g.applyMatrix4(M.compose(V.set(...at), Q.setFromEuler(E.set(...turn)), S.set(...s)));
}
// Many shapes, one draw call.
export function merge(list) {
  const out = new T.BufferGeometry(), n = list.reduce((k, g) => k + g.attributes.position.count, 0), tinted = list.some(g => g.attributes.color);
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ...(tinted ? [['color', 3]] : [])]) {
    const a = new Float32Array(n * size); if (name === 'color') a.fill(1);
    let k = 0;
    for (const g of list) { const from = g.attributes[name]; if (from) a.set(from.array, k); k += g.attributes.position.count * size; }
    out.setAttribute(name, new T.BufferAttribute(a, size));
  }
  return out;
}
export const box = (w, h, d, o) => put(new T.BoxGeometry(w, h, d), o);
export const ball = (r, o, n = 20) => put(new T.SphereGeometry(r, n, Math.ceil(n * .7)), o);
export const rod = (r0, r1, h, o, n = 14) => put(new T.CylinderGeometry(r0, r1, h, n), o);
export const spun = (pts, o, n = 40) => put(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n), o); // [radius, height] from bottom to top
// A bone or limb between two points.
export function link(a, b, r0, r1, o = {}, n = 10) {
  const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), g = put(new T.CylinderGeometry(r1, r0, d.length(), n), { color: o.color });
  return g.applyMatrix4(M.compose(A.add(B).multiplyScalar(.5), Q.setFromUnitVectors(V.set(0, 1, 0), d.normalize()), S.set(1, 1, 1)));
}
export const tube = (pts, r, o, seg = 24, n = 8) => put(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), seg, r, n), o);
export function mesh(geo, mat, { cast = true, receive = true } = {}) { const m = new T.Mesh(Array.isArray(geo) ? merge(geo) : geo, mat); m.castShadow = cast; m.receiveShadow = receive; return m; }

export function picture(w, h, paint, { repeat, color = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.anisotropy = 8; if (color) t.colorSpace = T.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// Lay a texture over a shape at its real size, whichever way each side faces, so nothing looks stretched.
export function wrap(geo, size = 2, turned = false) {
  const g = Array.isArray(geo) ? merge(geo) : geo, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i += 3) {
    const f = i - i % 3, x = Math.abs(n.getX(f) + n.getX(f + 1) + n.getX(f + 2)), y = Math.abs(n.getY(f) + n.getY(f + 1) + n.getY(f + 2)), z = Math.abs(n.getZ(f) + n.getZ(f + 1) + n.getZ(f + 2));
    for (let j = i; j < i + 3; j++) { let a = x > y && x > z ? p.getZ(j) : p.getX(j), b = y >= x && y >= z ? p.getZ(j) : p.getY(j); if (turned) [a, b] = [b, a]; uv.setXY(j, a / size, b / size); }
  }
  return g;
}
