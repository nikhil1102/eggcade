// The burglars.
import * as T from '../../vendor/three.module.min.js';
import { put, ball, rod, link, mesh } from './kit.js';

const FUR = '#8d857c', PALE = '#e6dccb', DARK = '#26201f';
const mask = (x, y, z) => { // colours on the head, by position
  if (z < -.02) return FUR; const eye = Math.hypot((Math.abs(x) - .15) / .16, (y - .02 + Math.abs(x) * .32) / .095);
  if (eye < 1) return DARK; if (y > .045 && y < .17 && Math.abs(x) > .05 && z > .1) return PALE; if (y < -.03) return PALE; return FUR;
};
let parts = null, fur = null;
function shapes() {
  const shirt = (x, y) => Math.floor((y + 10) / .085) % 2 ? '#f1ebdf' : '#20242f';
  const body = [ball(.3, { at: [0, .56, 0], size: [1.08, 1.2, .95], color: (x, y) => y > -.12 ? shirt(x, y) : FUR }, 40), ball(.21, { at: [0, .84, 0], size: [1, .55, .92], color: shirt }, 24)];
  const head = [put(new T.SphereGeometry(.34, 72, 52), { size: [1.06, .86, .92], color: mask }), ball(.135, { at: [0, -.075, .27], size: [1.05, .8, 1.15], color: PALE }), ball(.05, { at: [0, -.02, .42], size: [1.2, .85, .8], color: '#0d0a0b' }, 14)];
  for (const s of [-1, 1]) {
    head.push(ball(.115, { at: [s * .22, .26, -.02], size: [1, 1.12, .5], color: FUR }), ball(.075, { at: [s * .22, .26, .035], size: [1, 1.1, .4], color: '#3a302d' }, 14), ball(.062, { at: [s * .135, .02, .272], color: '#080607' }, 18), ball(.016, { at: [s * .135 - .02, .045, .329], color: '#ffffff' }, 8));
    for (let i = 0; i < 3; i++) head.push(put(new T.ConeGeometry(.055, .17, 6), { at: [s * (.32 + i * .012), -.03 - i * .055, .02 + i * .03], turn: [0, 0, -s * (1.75 + i * .25)], color: PALE }));
  }
  const cap = [ball(.3, { at: [0, .155, -.03], size: [1.02, .62, .96], color: '#1b1f29' }, 28), put(new T.TorusGeometry(.3, .035, 8, 32), { at: [0, .16, -.03], turn: [Math.PI / 2, 0, 0], color: '#2c3242' })]; head.push(...cap);
  const arm = [link([0, 0, 0], [0, -.27, 0], .082, .068, { color: '#20242f' }), ball(.082, { color: '#f1ebdf' }, 14), ball(.074, { at: [0, -.31, .01], color: DARK }, 14)], leg = [link([0, 0, 0], [0, -.2, 0], .11, .085, { color: FUR }), ball(.1, { at: [0, -.235, .05], size: [1, .55, 1.5], color: DARK }, 14)];
  const tail = []; for (let i = 0; i < 6; i++) tail.push(put(new T.SphereGeometry([.1, .13, .15, .15, .13, .09][i], 18, 12), { size: [1, 1, 1.05], color: i % 2 ? DARK : FUR }));
  return { body, head, arm, leg, tail };
}
export function makeRaccoon() {
  parts ||= shapes();
  if (!fur) { fur = new T.MeshStandardMaterial({ vertexColors: true, roughness: .82 }); fur.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.4); outgoingLight += reflectedLight.directDiffuse * edge * 1.5; // light catching the tips of the fur\n#include <opaque_fragment>`); }; }
  const root = new T.Group(), hip = new T.Group(), part = (g, x = 0, y = 0, z = 0, up = hip) => { const o = new T.Group(); o.position.set(x, y, z); o.add(mesh(g, fur)); up.add(o); return o; };
  root.add(hip); hip.add(mesh(parts.body, fur));
  const head = part(parts.head, 0, 1.08, .03), arms = [-1, 1].map(s => part(parts.arm, s * .3, .78, .02)), legs = [-1, 1].map(s => part(parts.leg, s * .15, .27, 0, root));
  const tail = []; let up = hip; parts.tail.forEach((g, i) => { up = part([g], 0, i ? .035 : .34, i ? -.135 : -.27, up); tail.push(up); });
  // eyes that shine back out of the dark
  const shine = new T.MeshBasicMaterial({ color: 0, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), glint = new T.Mesh(ball(.044, { size: [1, 1, .4], at: [-.135, .02, .322] }, 12), shine), glint2 = new T.Mesh(ball(.044, { size: [1, 1, .4], at: [.135, .02, .322] }, 12), shine); head.add(glint, glint2);
  const hold = new T.Group(); root.add(hold);
  root.scale.setScalar(1.08); return { root, hip, head, arms, legs, tail, shine, hold, phase: Math.random() * 6 };
}
const mix = (a, b, k) => a + (b - a) * k;
// Pose one raccoon from what the rules say it is doing.
export function poseRaccoon(r, s, dt, time) {
  const k = 1 - Math.exp(-dt * 12), move = Math.min(1, s.speed / 1.2), run = Math.max(0, Math.min(1, (s.speed - 1.7) / 1.4)); r.phase += dt * (3.2 + s.speed * 3.6) * move;
  const p = r.phase, step = Math.sin(p) * move, sneak = move * (1 - run), scared = s.state === 'startled' ? 1 : 0, caught = s.state === 'caught' ? 1 : 0, taking = s.state === 'taking' ? 1 : 0;
  const to = (o, key, v) => { o[key] = mix(o[key], v, k); };
  to(r.hip.position, 'y', Math.abs(Math.cos(p)) * (.045 + run * .07) * move + scared * .16 + (caught ? -.06 : 0) + taking * .05);
  to(r.hip.rotation, 'x', sneak * .2 + run * .46 - scared * .2 + taking * -.08); r.hip.rotation.z = step * .06;
  const peek = s.state === 'peek' ? Math.sin(time * 2.6 + r.phase) * .8 : 0;
  to(r.head.rotation, 'y', peek + sneak * Math.sin(p * .5) * .35); to(r.head.rotation, 'x', -sneak * .16 - run * .34 + (caught ? .28 : 0)); to(r.head.position, 'y', 1.08 - sneak * .04 + scared * .05);
  r.legs.forEach((l, i) => { const o = i ? -1 : 1; to(l.rotation, 'x', step * o * (.75 + run * .5)); l.position.y = .27 + Math.max(0, Math.cos(p + (i ? Math.PI : 0))) * .1 * move + scared * .1; });
  r.arms.forEach((a, i) => { const o = i ? 1 : -1, up = s.carry ? 1 : 0;
    to(a.rotation, 'x', caught ? -1.25 : up ? -2.75 : taking ? -2.2 + Math.sin(time * 16 + i * 2) * .25 : scared ? -.4 : -sneak * 1.15 - step * o * (.3 + run * .9));
    to(a.rotation, 'z', caught ? o * .12 : up ? -o * .12 : scared ? o * 2.3 : o * .2); });
  r.tail.forEach((t, i) => { t.rotation.x = mix(t.rotation.x, (i ? .16 : .1) + (scared ? .16 : 0) - run * .1, k); t.rotation.y = Math.sin(time * (2 + run * 5) - i * .6 + r.phase * .2) * (.1 + run * .06) + (caught ? Math.sin(time * 3 - i * .5) * .08 : 0); });
}
