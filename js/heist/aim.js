// Turning a phone into a pointer.
const D = Math.PI / 180, RIGHT = 20, UP = 12.5; // degrees from the middle of the screen to its edge
// Which way one side of the phone points, from the phone's own angles: 'top' is held like a TV remote, 'back' like a camera or a real phone torch.
export function pointing({ alpha, beta, gamma }, side = 'top') {
  const a = alpha * D, b = beta * D, g = gamma * D;
  const [x, y, z] = side === 'top' ? [-Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)]
    : [-Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.cos(g) * Math.sin(b), -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.cos(g) * Math.sin(b), -Math.cos(g) * Math.cos(b)];
  return { yaw: Math.atan2(x, y) / D, pitch: Math.asin(Math.max(-1, Math.min(1, z))) / D };
}
const wrap = a => ((a + 540) % 360 + 360) % 360 - 180;
// Steady when you hold still, instant when you move ("1 euro" filter).
export class Steady {
  constructor(still = 1.5, quick = 1.7) { Object.assign(this, { still, quick, v: null, d: 0 }); }
  next(x, dt) { if (this.v === null) { this.v = x; return x; } const k = f => 1 - Math.exp(-2 * Math.PI * f * dt); this.d += ((x - this.v) / dt - this.d) * k(1.2); this.v += (x - this.v) * k(this.still + this.quick * Math.abs(this.d)); return this.v; }
}
export class Aim {
  constructor() { this.zero = null; this.side = 'top'; this.reset(); }
  reset() { this.fx = new Steady(); this.fy = new Steady(); this.x = this.y = 0; }
  center(o) { this.side = Math.abs(pointing(o, 'top').pitch) > 52 ? 'back' : 'top'; this.zero = pointing(o, this.side); this.reset(); }
  read(o, dt) {
    if (!this.zero) this.center(o); const p = pointing(o, this.side), edge = 1.22;
    let x = wrap(p.yaw - this.zero.yaw) / RIGHT, y = (p.pitch - this.zero.pitch) / UP;
    // Pointing well past the edge drags the middle along, so a slowly drifting sensor puts itself right.
    if (Math.abs(x) > edge) { this.zero.yaw = wrap(this.zero.yaw + (x - Math.sign(x) * edge) * RIGHT); x = Math.sign(x) * edge; }
    if (Math.abs(y) > edge) { this.zero.pitch += (y - Math.sign(y) * edge) * UP; y = Math.sign(y) * edge; }
    dt = Math.max(.004, Math.min(.1, dt)); const c = v => Math.max(-1, Math.min(1, v)); this.x = c(this.fx.next(x, dt)); this.y = c(this.fy.next(y, dt)); return this;
  }
}
