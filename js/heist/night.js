// The rules of one night: raccoons sneak in, take things and slip out; torches catch them. No drawing here, so bots can play it too.
import { SOLID, TREASURES, DOORS, SPOTS } from './plan.js';

export const NIGHT = 90;          // seconds
const PAD = .5, HOLD = 1.5;      // room a raccoon needs; seconds of light it takes to catch one
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Does the line from a to b (on the floor) pass within `pad` of something solid?
export function blocked(a, b, pad = PAD, at) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = dx * dx + dz * dz || 1e-9;
  return SOLID.some(o => {
    let t;
    if (o.r) { t = Math.max(0, Math.min(1, ((o.x - a[0]) * dx + (o.z - a[1]) * dz) / len)); if (Math.hypot(a[0] + dx * t - o.x, a[1] + dz * t - o.z) >= o.r + pad) return false; }
    else {
      let t0 = 0, t1 = 1;
      for (const [p, d, c, h] of [[a[0], dx, o.x, o.w / 2 + pad], [a[1], dz, o.z, o.d / 2 + pad]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p - c) >= h) return false; continue; } let u = (c - h - p) / d, v = (c + h - p) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
      if (t0 >= t1) return false; t = (t0 + t1) / 2;
    }
    return at ? at(t, o) : true;
  });
}
// Can light get from a torch to this point? Low things only block low light.
export const sees = (from, to) => !blocked([from[0], from[2]], [to[0], to[2]], 0, (t, o) => t > .02 && t < .98 && from[1] + (to[1] - from[1]) * t < o.h);

const PLACES = [...SPOTS, ...TREASURES.map(t => t.from), ...DOORS], DOOR0 = PLACES.length - DOORS.length, LOOT0 = SPOTS.length;
const ROADS = PLACES.map((a, i) => PLACES.map((b, j) => [j, dist(a, b)]).filter(([j, d]) => j !== i && d < 6.2 && !blocked(a, PLACES[j])));
export function route(from, to, rand = Math.random) { // shortest way, with a little whim so they don't all walk in line
  const best = PLACES.map(() => Infinity), via = [], open = new Set([from]); best[from] = 0;
  while (open.size) {
    let i = -1; for (const k of open) if (i < 0 || best[k] < best[i]) i = k; open.delete(i); if (i === to) break;
    for (const [j, d] of ROADS[i]) { if (j >= LOOT0 && j !== to) continue; const c = best[i] + d * (1 + rand() * .9); if (c < best[j]) { best[j] = c; via[j] = i; open.add(j); } }
  }
  const path = []; for (let i = to; i !== undefined && i !== from; i = via[i]) path.unshift(i); return best[to] < Infinity ? path : null;
}

export class Night {
  constructor({ guards = 1, rand = Math.random, length = NIGHT } = {}) {
    Object.assign(this, { guards, rand, length, time: 0, over: false, raccoons: [], events: [], next: 2.2, ids: 0 });
    this.loot = TREASURES.map(t => ({ ...t, where: 'home' })); this.catches = Array(8).fill(0); this.most = Math.min(6, 2 + Math.floor((guards - 1) * .75));
  }
  get left() { return Math.max(0, this.length - this.time); }
  get safe() { return this.loot.filter(l => l.where !== 'gone').length; }
  say(kind, o = {}) { this.events.push({ kind, ...o }); }
  spawn() {
    const free = this.loot.map((l, i) => i).filter(i => this.loot[i].where === 'home' && !this.raccoons.some(r => r.want === i && r.state !== 'caught')); if (!free.length) return false;
    const want = free[this.rand() * free.length | 0], door = this.rand() * DOORS.length | 0, [x, z] = PLACES[DOOR0 + door], path = route(DOOR0 + door, LOOT0 + want, this.rand); if (!path) return false;
    this.raccoons.push({ id: ++this.ids, x, z, heading: door ? -Math.PI / 2 : Math.PI / 2, speed: 0, state: 'sneak', timer: 0, want, carry: -1, path, node: DOOR0 + door, light: 0, dark: 9, by: {}, hurry: 0, peekIn: 1 + this.rand() * 2 }); return true;
  }
  flee(r) { const doors = DOORS.map((_, i) => DOOR0 + i).map(i => [i, route(r.node, i, this.rand)]).filter(d => d[1]).sort((a, b) => dist([r.x, r.z], PLACES[a[0]]) - dist([r.x, r.z], PLACES[b[0]])); r.path = (this.rand() < .75 || doors.length < 2 ? doors[0] : doors[1])[1]; }
  step(dt, torches) {
    if (this.over) return; this.time += dt; const heat = this.time / this.length;
    if (this.time > this.next) { const here = this.raccoons.filter(r => r.state !== 'caught').length; if (here < Math.min(this.most, 1 + Math.floor(this.time / 7)) && this.spawn()) this.next = this.time + 4.6 - heat * 1.9 - Math.min(2, (this.guards - 1) * .5) + this.rand() * 1.4; else this.next = this.time + .6; }
    for (const r of this.raccoons) this.act(r, dt, torches, heat);
    this.raccoons = this.raccoons.filter(r => r.state !== 'gone');
    if (this.time >= this.length || !this.safe) { this.over = true; this.say('end', { safe: this.safe, catches: [...this.catches] }); }
  }
  act(r, dt, torches, heat) {
    if (r.state === 'caught') { if ((r.timer += dt) > 3.4) r.state = 'gone'; return; }
    // light
    let beam = 0; r.on = [];
    if (Math.abs(r.x) < 9.8) torches.forEach((t, i) => {
      if (!t.on) return; let on = false;
      for (const y of [.45, 1.15]) { const dx = r.x - t.pos[0], dy = y - t.pos[1], dz = r.z - t.pos[2], l = Math.hypot(dx, dy, dz); if ((dx * t.dir[0] + dy * t.dir[1] + dz * t.dir[2]) / l > t.cos && sees(t.pos, [r.x, y, r.z])) { on = true; break; } }
      if (on) { r.on.push(i); const k = 1 + t.focus * .9; beam += k; r.by[i] = (r.by[i] || 0) + dt * k; }
    });
    if (beam) {
      if (r.hurry > 0 && r.hurry < 1) r.hurry = 1; // keeps running until it is dark again
      if (r.dark > .9 && r.state !== 'startled') { r.after = r.state === 'taking' ? 'taking' : 'sneak'; r.state = 'startled'; r.timer = 0; this.say('spotted', { r }); }
      r.dark = 0; r.light += dt * Math.min(beam, 2.6) / (HOLD * (1 + (this.guards - 1) * .13));
      if (r.light >= 1) return this.grab(r);
    } else { r.dark += dt; r.light = Math.max(0, r.light - dt * .5); }
    r.hurry = Math.max(0, r.hurry - dt);
    // legs
    let go = 0;
    if (r.state === 'startled') { if ((r.timer += dt) > .32) { r.state = 'sneak'; r.hurry = 1.9; if (r.after === 'taking') { r.path = [...(route(r.node, SPOTS.length * this.rand() | 0, this.rand) || []).slice(0, 2)]; r.back = true; } } }
    else if (r.state === 'peek') { if ((r.timer += dt) > r.wait) { r.state = 'sneak'; r.peekIn = 1.6 + this.rand() * 2.6; } }
    else if (r.state === 'taking') {
      const l = this.loot[r.want]; if (l.where !== 'home') { r.state = 'sneak'; this.flee(r); }
      else if ((r.timer += dt) > 1.7) { l.where = 'carried'; r.carry = r.want; r.state = 'sneak'; this.flee(r); this.say('take', { r, loot: r.want }); }
    } else if (r.path.length) {
      go = r.hurry > 0 ? (r.carry >= 0 ? 3.2 : 4) + heat * .7 : (r.carry >= 0 ? 1.75 : 1.35) + heat * .45;
      if (r.hurry <= 0 && r.carry < 0 && (r.peekIn -= dt) < 0) { r.state = 'peek'; r.timer = 0; r.wait = .7 + this.rand() * .8; }
    } else if (r.node >= DOOR0 && (r.carry >= 0 || r.back === 'out')) { if (r.carry >= 0) { this.loot[r.carry].where = 'gone'; this.say('stolen', { r, loot: r.carry }); } r.state = 'gone'; }
    else if (r.node === LOOT0 + r.want && this.loot[r.want].where === 'home') { r.state = 'taking'; r.timer = 0; const t = TREASURES[r.want]; r.face = Math.atan2(t.at[0] - r.x, t.at[2] - r.z); this.say('reach', { r }); }
    else { r.path = (this.loot[r.want].where === 'home' && route(r.node, LOOT0 + r.want, this.rand)) || []; if (!r.path.length) { this.flee(r); r.back = 'out'; } }
    r.speed += (go - r.speed) * Math.min(1, dt * 9);
    if (r.state === 'startled' || r.state === 'taking') r.speed = 0;
    if (r.path.length && r.speed > .02 && r.state !== 'taking') this.walk(r, dt);
    this.turn(r, dt);
  }
  dawn(dt) { // the lights are on: freeze, then run for it
    for (const r of this.raccoons) {
      if (r.state === 'caught') { if ((r.timer += dt) > 3.4) r.state = 'gone'; continue; }
      if (!r.shown) { r.shown = true; r.state = 'startled'; r.timer = r.speed = r.light = 0; if (r.carry >= 0) { this.loot[r.carry].where = 'home'; this.say('saved', { r, loot: r.carry }); r.carry = -1; } this.flee(r); r.path.unshift(r.node); }
      if (r.state === 'startled') { if ((r.timer += dt) > 1.1) r.state = 'sneak'; else { r.face = Math.atan2(-r.x, 16 - r.z); this.turn(r, dt); continue; } }
      r.speed = 4.4; if (!r.path.length) { r.state = 'gone'; continue; } this.walk(r, dt); this.turn(r, dt);
    }
    this.raccoons = this.raccoons.filter(r => r.state !== 'gone');
  }
  walk(r, dt) { const to = PLACES[r.path[0]], dx = to[0] - r.x, dz = to[1] - r.z, d = Math.hypot(dx, dz), s = Math.min(d, r.speed * dt); if (d > 1e-6) { r.x += dx / d * s; r.z += dz / d * s; r.face = Math.atan2(dx, dz); } if (d - s < .04) r.node = r.path.shift(); }
  turn(r, dt) { if (r.face === undefined) return; let a = r.face - r.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); r.heading += a * Math.min(1, dt * 8); }
  grab(r) {
    const who = +Object.entries(r.by).sort((a, b) => b[1] - a[1])[0][0]; this.catches[who]++; r.state = 'caught'; r.timer = r.speed = 0; r.light = 1; r.who = who;
    if (r.carry >= 0) { this.loot[r.carry].where = 'home'; this.say('saved', { r, loot: r.carry }); r.carry = -1; }
    this.say('caught', { r, who });
  }
}
