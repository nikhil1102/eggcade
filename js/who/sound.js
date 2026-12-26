// Every sound is made on the spot. Short jokes only, no music.
let ac, out, hall, hiss, muted = false; try { muted = localStorage.getItem('yolk-muted') === '1'; } catch {}
export function wake() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ac = new AC(); out = ac.createGain(); out.gain.value = muted ? 0 : .9; const c = ac.createDynamicsCompressor(); c.threshold.value = -12; c.ratio.value = 5; out.connect(c).connect(ac.destination);
  const n = ac.sampleRate * 2.4 | 0, b = ac.createBuffer(2, n, ac.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; } hall = ac.createConvolver(); hall.buffer = b; const w = ac.createGain(); w.gain.value = .5; hall.connect(w).connect(out);
}
export const awake = () => ac?.state === 'running', isMuted = () => muted;
export function mute(m) { muted = m; try { localStorage.setItem('yolk-muted', m ? '1' : '0'); } catch {} if (out) out.gain.setTargetAtTime(m ? 0 : .9, ac.currentTime, .04); }
function tone(f, t, { to = f, long = .3, loud = .2, type = 'sine', rise = .004, cut, wet = .2 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + long);
  let e = o; if (cut) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; e = e.connect(l); } e.connect(g).connect(out); const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(hall); o.start(t); o.stop(t + long + .05);
}
function air(t, { long = .1, loud = .2, f = 2000, to = f, q = 1, type = 'bandpass', rise = .002, wet = .2 } = {}) {
  if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = hiss; s.loop = true; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); if (to !== f) l.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + long); s.connect(l).connect(g).connect(out); const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(hall); s.start(t, Math.random()); s.stop(t + long + .05);
}
const hz = n => 440 * 2 ** ((n - 69) / 12), play = f => (...a) => { if (ac && ac.state !== 'suspended') f(ac.currentTime + .005, ...a); };
function voices(t, { long = .7, from = 1, to = 1, loud = .1, n = 9, low = 48, f1 = 700, f2 = 1100, wet = .5 } = {}) { // a small crowd going "oooh" or "booo"
  const g = ac.createGain(), a = ac.createBiquadFilter(), b = ac.createBiquadFilter(), m = ac.createGain(); a.type = b.type = 'bandpass'; a.frequency.value = f1; b.frequency.value = f2; a.Q.value = 3.5; b.Q.value = 5; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(loud, t + .09); g.gain.setValueAtTime(loud, t + long * .6); g.gain.exponentialRampToValueAtTime(.0001, t + long); m.connect(a).connect(g); m.connect(b).connect(g); g.connect(out); const w = ac.createGain(); w.gain.value = wet; g.connect(w).connect(hall);
  for (let i = 0; i < n; i++) { const o = ac.createOscillator(), h = hz(low + Math.random() * 14); o.type = 'sawtooth'; o.frequency.setValueAtTime(h * from * (.97 + Math.random() * .06), t); o.frequency.linearRampToValueAtTime(h * to, t + long); o.connect(m); o.start(t + Math.random() * .07); o.stop(t + long + .1); }
}
let roll = null;
export function drum(on, long = 5) { // a roll that keeps growing until it is told to stop
  if (roll) { clearInterval(roll); roll = null; } if (!on || !ac || ac.state === 'suspended') return; const t0 = ac.currentTime; let next = t0; roll = setInterval(() => { while (next < ac.currentTime + .12) { const k = Math.min(1, (next - t0) / long); air(next, { long: .05, loud: .06 + .2 * k, f: 230 + Math.random() * 150, q: .8, wet: .3 }); air(next, { long: .02, loud: .02 + .07 * k, f: 2600, q: .8, wet: .3 }); next += .042 - .008 * k; } }, 40);
}
export const sfx = {
  tap: play(t => { tone(1300, t, { to: 700, long: .035, loud: .14, type: 'triangle', wet: .05 }); }),
  land: play((t, i = 0) => { air(t, { long: .05, loud: .4, f: 700, q: .8 }); tone(210, t, { to: 90, long: .1, loud: .45, type: 'triangle' }); [0, 7].forEach((k, j) => tone(hz(64 + [0, 2, 4, 7, 9][i % 5] + k), t + .05 + j * .07, { long: .22, loud: .13, type: 'triangle' })); }),
  pop: play((t, k = 0) => { tone(280 * 1.075 ** Math.min(k, 16), t, { to: 640 * 1.075 ** Math.min(k, 16), long: .075, loud: .36, wet: .15 }); air(t, { long: .02, loud: .2, f: 2400 }); }),
  picked: play((t, k = 0) => tone(hz(76 + [0, 2, 4, 7, 9, 12][k % 6]), t, { long: .16, loud: .1, type: 'triangle' })),
  ask: play(t => { [60, 64, 67, 72].forEach((n, i) => tone(hz(n), t + i * .07, { long: .28, loud: .15, type: 'triangle' })); air(t + .28, { long: .25, loud: .12, f: 7000, q: .5 }); }),
  tick: play((t, late) => { air(t, { long: .018, loud: late ? .3 : .14, f: late ? 3600 : 2600, q: 3, wet: .12 }); tone(late ? 1180 : 860, t, { to: late ? 900 : 640, long: .03, loud: late ? .14 : .06, type: 'square', cut: 2600, wet: .12 }); }),
  sting: play(t => { for (const [n, d] of [[43, 0], [55, 0], [59, 0], [62, 0], [67, 0]]) tone(hz(n), t + d, { long: 1.1, loud: .17, type: 'sawtooth', cut: 2400, wet: .5 }); tone(82, t, { to: 38, long: .5, loud: .8 }); air(t, { long: 1.3, loud: .36, f: 7500, to: 4200, q: .4, wet: .5 }); voices(t + .12, { long: 1.1, from: .92, to: 1.1, loud: .16, low: 55, f1: 520, f2: 900 }); }),
  rim: play(t => { air(t, { long: .05, loud: .5, f: 420, q: .8 }); tone(180, t, { to: 110, long: .1, loud: .4 }); air(t + .16, { long: .05, loud: .5, f: 300, q: .8 }); tone(130, t + .16, { to: 80, long: .12, loud: .4 }); air(t + .36, { long: .7, loud: .3, f: 8500, q: .4, wet: .4 }); }), // ba-dum tss
  sad: play(t => [58, 57, 56, 55].forEach((n, i) => { const long = i === 3 ? .95 : .27, o = t + i * .3; tone(hz(n), o, { to: i === 3 ? hz(n - 1.2) : hz(n), long, loud: .22, type: 'sawtooth', cut: 900, rise: .03, wet: .3 }); tone(hz(n - 12), o, { long, loud: .12, type: 'square', cut: 600, rise: .03 }); })), // wah wah wah waaah
  crickets: play(t => { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) tone(4300 + (i % 2) * 260, t + i * .62 + k * .055, { long: .04, loud: .07, wet: .35 }); }),
  splat: play(t => { air(t, { long: .13, loud: .55, f: 900, to: 260, q: .7, wet: .12 }); air(t + .02, { long: .08, loud: .25, f: 2600, to: 800, q: 1.5, wet: .1 }); tone(150, t, { to: 60, long: .08, loud: .4 }); }),
  rose: play(t => tone(hz(79 + [0, 4, 7][Math.random() * 3 | 0]), t, { long: .4, loud: .08, type: 'triangle', wet: .5 })),
  boo: play(t => voices(t, { long: 1.5, from: 1.05, to: .84, loud: .22, low: 43, f1: 340, f2: 720, n: 11 })), aww: play(t => voices(t, { long: 1.2, from: 1.08, to: .93, loud: .18, low: 55, f1: 760, f2: 1150 })),
  stamp: play(t => { tone(120, t, { to: 40, long: .28, loud: 1 }); air(t, { long: .09, loud: .8, f: 900, q: .5, wet: .3 }); }),
  point: play(t => [72, 76, 79, 84].forEach((n, i) => tone(hz(n), t + i * .06, { long: .3, loud: .15, type: 'triangle' }))),
  whoosh: play(t => air(t, { long: .35, loud: .25, f: 500, to: 2600, q: .9, rise: .12 })),
  win: play(t => { [[60, 0], [60, .14], [60, .28], [67, .42], [64, .62], [67, .76]].forEach(([n, d]) => { for (const k of [0, 4, 7, -12]) tone(hz(n + k), t + d, { long: d > .7 ? 1.7 : .22, loud: .11, type: 'sawtooth', cut: 2600, wet: .45 }); }); voices(t + .8, { long: 2, from: .95, to: 1.12, loud: .22, low: 57, f1: 700, f2: 1200, n: 12 }); air(t + .76, { long: 1.6, loud: .3, f: 8000, q: .4, wet: .5 }); }),
  chosen: play(t => { [84, 79].forEach((n, i) => tone(hz(n), t + i * .12, { long: .2, loud: .2, type: 'square', cut: 3000 })); }), good: play(t => [72, 79].forEach((n, i) => tone(hz(n), t + i * .08, { long: .25, loud: .16, type: 'triangle' }))),
};
