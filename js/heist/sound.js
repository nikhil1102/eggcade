// Everything you hear, made on the spot: a sneaky little jazz trio and a big echoing hall.
let ac, out, hall, band, fx, timer, beat = 0, when = 0, tense = 0, playing = false, muted = false;
try { muted = localStorage.getItem('yolk-muted') === '1'; } catch {}
const hz = n => 440 * 2 ** ((n - 69) / 12);
export function wake(ctx) {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC && !ctx) return; ac = ctx || new AC();
  out = ac.createGain(); out.gain.value = muted ? 0 : .8; const press = ac.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 4; out.connect(press).connect(ac.destination);
  const n = ac.sampleRate * 2.6 | 0, b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const k = i / n; l += ((Math.random() * 2 - 1) - l) * (.75 - k * .6); d[i] = l * (1 - k) ** 3.2 * (i < 900 ? i / 900 : 1); } }
  hall = ac.createConvolver(); hall.buffer = b; const wet = ac.createGain(); wet.gain.value = .9; hall.connect(wet).connect(out);
  band = ac.createGain(); band.gain.value = 0; band.connect(out); fx = ac.createGain(); fx.gain.value = 2.3; fx.connect(out);
}
export const isMuted = () => muted;
export function mute(m) { muted = m; try { localStorage.setItem('yolk-muted', m ? '1' : '0'); } catch {} if (out) out.gain.setTargetAtTime(m ? 0 : .8, ac.currentTime, .04); }

function voice(f, t, { to = f, long = .3, loud = .2, type = 'sine', rise = .004, cut, q = .7, pan = 0, wet = .25, bus = fx, trem = 0 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(18, to), t + long);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + long); let e = o;
  if (cut) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.Q.value = q; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(Math.max(90, cut * .3), t + long); e = e.connect(l); } e.connect(g); let end = g;
  if (trem) { const a = ac.createGain(), m = ac.createOscillator(), d = ac.createGain(); a.gain.value = .75; m.frequency.value = trem; d.gain.value = .25; m.connect(d).connect(a.gain); m.start(t); m.stop(t + long); end = end.connect(a); }
  if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; end = end.connect(p); } end.connect(bus); if (wet) { const w = ac.createGain(); w.gain.value = wet * (bus === fx ? 2 : 1); end.connect(w).connect(bus === band ? bandWet() : hall); } o.start(t); o.stop(t + long + .05);
}
let wetBus; const bandWet = () => { if (!wetBus) { wetBus = ac.createGain(); wetBus.gain.value = band.gain.value; wetBus.connect(hall); } return wetBus; };
let hiss; function air(t, { long = .1, loud = .2, f = 2000, to = f, q = 1, type = 'bandpass', pan = 0, wet = .25, bus = fx, rise = .002 } = {}) {
  if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = hiss; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); if (to !== f) l.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + long); let end = s.connect(l).connect(g); if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; end = end.connect(p); }
  end.connect(bus); if (wet) { const w = ac.createGain(); w.gain.value = wet; end.connect(w).connect(bus === band ? bandWet() : hall); } s.start(t, Math.random()); s.stop(t + long + .05);
}

/* ---------- the trio: upright bass, brushes and finger snaps, vibraphone ---------- */
const TEMPO = 112, WALK = [ // eight bars, four notes each
  [38, 41, 45, 44], [43, 41, 40, 37], [38, 45, 48, 45], [46, 45, 43, 41], [43, 46, 50, 46], [38, 41, 45, 47], [46, 50, 46, 44], [45, 43, 40, 37]];
const TUNE = [ // vibraphone: [bar, beat, note, length]
  [0, 1.67, 69, .5], [0, 2, 70, .4], [0, 2.67, 69, .9], [1, 1, 65, 1.2], [2, 1.67, 69, .5], [2, 2, 72, .4], [2, 2.67, 74, 1.4], [4, .67, 70, .4], [4, 1, 74, .5], [4, 1.67, 77, .5], [4, 2.67, 74, .9], [5, 1, 69, 1.3], [6, 1.67, 68, .5], [6, 2.67, 65, .8], [7, 0, 64, .5], [7, .67, 61, 1.6]];
const CHORDS = [[53, 57, 62], [55, 58, 64], [53, 57, 60], [53, 56, 62], [55, 58, 62], [53, 57, 59], [56, 62, 65], [55, 61, 64]];
export function bar(n, t) {
  const b = 60 / TEMPO, k = n % 8, more = tense;
  for (let i = 0; i < 4; i++) {
    const at = t + i * b, f = hz(WALK[k][i]); voice(f, at, { long: .52, loud: .34, type: 'triangle', cut: 720, wet: .07, bus: band }); voice(f, at, { long: .6, loud: .2, wet: 0, bus: band }); air(at, { long: .025, loud: .05, f: 1500, bus: band, wet: 0 });
    if (Math.random() < .16) voice(hz(WALK[k][i] + 12), at + b * .67, { long: .12, loud: .09, type: 'triangle', cut: 800, wet: .05, bus: band });
    air(at, { long: .24, loud: .026, f: 5200, to: 3600, q: .5, rise: .07, wet: .1, bus: band }); // brush circles
    air(at + b * .67, { long: .06, loud: i % 2 ? .035 : .018, f: 7500, type: 'highpass', wet: .08, bus: band });
    if (i % 2) for (const d of [0, .007, .013]) air(at + d, { long: .05, loud: .15, f: 1900 + d * 40000, q: 2.4, wet: .5, bus: band, pan: .22 }); // snap
    if (more > .5) { voice(hz([62, 65, 69, 68][i]), at + b * .67, { long: .16, loud: .055, type: 'sawtooth', cut: 1500, wet: .3, pan: -.35, bus: band }); air(at + b * .5, { long: .03, loud: .05, f: 9000, type: 'highpass', wet: 0, bus: band }); }
  }
  if (n >= 4) for (const [r, p, note, l] of TUNE) if (r === k) { const at = t + p * b, f = hz(note); voice(f, at, { long: 1.1 + l * .7, loud: .115, wet: .55, bus: band, trem: 5.2, pan: -.18 }); voice(f * 4, at, { long: .28, loud: .026, wet: .4, bus: band, pan: -.18 }); }
  if (n % 2 || n >= 8) for (const [i, c] of CHORDS[k].entries()) voice(hz(c), t + b * 1.67 + i * .009, { long: .32, loud: .035, type: 'triangle', cut: 1300, wet: .4, pan: .3, bus: band });
  return b * 4;
}
function tick() { while (playing && when < ac.currentTime + .35) when += bar(beat++, when); }
export function music(on, level = .5) {
  if (!ac) return; const t = ac.currentTime; band.gain.setTargetAtTime(on ? level : 0, t, on ? .5 : .35); bandWet().gain.setTargetAtTime(on ? level : 0, t, .4);
  if (on && !playing) { playing = true; beat = 0; when = t + .12; timer = setInterval(tick, 90); tick(); } if (!on && playing) { playing = false; clearInterval(timer); }
}
export const tension = v => { tense = v; };

const play = f => (...a) => { if (ac && ac.state !== 'suspended') f(ac.currentTime + .005, ...a); };
export const sfx = {
  click: play((t, on = true, pan = 0) => { air(t, { long: .02, loud: .9, f: on ? 3200 : 2100, q: 3, pan }); voice(on ? 1900 : 1200, t, { to: 700, long: .02, loud: .12, type: 'square', pan }); air(t + .035, { long: .016, loud: .6, f: 4300, q: 3, pan }); }),
  step: play((t, pan, fast) => { voice(fast ? 210 : 150, t, { to: 70, long: .05, loud: fast ? .3 : .15, pan, wet: .5 }); air(t, { long: .03, loud: fast ? .42 : .2, f: 2600 + Math.random() * 1200, q: 2, pan, wet: .5 }); }), // claws on marble
  squeak: play((t, pan) => { for (const [d, a, b] of [[0, 900, 1500], [.09, 1500, 1050], [.17, 1250, 1750]]) { voice(a, t + d, { to: b, long: .085, loud: .24, type: 'triangle', pan, wet: .4 }); voice(a * 2, t + d, { to: b * 2, long: .06, loud: .06, pan }); } }),
  zing: play((t, k = 0) => voice(hz(76 + k * 12), t, { long: .07, loud: .035, wet: .1 })),
  drop: play((t, pan) => air(t, { long: .34, loud: .2, f: 400, to: 2400, q: .8, pan, rise: .2 })),
  cage: play((t, pan) => { for (const [f, l, v] of [[196, .9, .2], [523, 1.4, .13], [871, 1.7, .1], [1319, 1.1, .07], [2093, .7, .05]]) voice(f, t, { long: l, loud: v, pan, wet: .6 }); air(t, { long: .12, loud: .5, f: 1700, q: .6, pan }); voice(95, t, { to: 38, long: .3, loud: .32, pan }); for (let i = 1; i < 4; i++) voice(700 + i * 90, t + .1 + i * .07, { long: .12, loud: .06 / i, type: 'triangle', pan }); }),
  hoist: play((t, pan) => { for (let i = 0; i < 9; i++) air(t + i * .115, { long: .03, loud: .4, f: 2800 + i * 130, q: 5, pan }); }),
  saved: play(t => [74, 78, 81, 86].forEach((n, i) => { voice(hz(n), t + i * .075, { long: .7, loud: .12, wet: .5 }); voice(hz(n) * 3, t + i * .075, { long: .2, loud: .025 }); })),
  caught: play(t => [62, 66, 69].forEach((n, i) => voice(hz(n), t + .05 + i * .02, { long: .4, loud: .09, type: 'sawtooth', cut: 2600, wet: .4 }))),
  lift: play((t, pan) => { voice(300, t, { to: 620, long: .22, loud: .2, type: 'triangle', pan, wet: .5 }); air(t + .05, { long: .16, loud: .08, f: 900, to: 2600, pan }); }),
  alarm: play(t => { for (let i = 0; i < 16; i++) { const a = t + i * .085; voice(1480, a, { long: .1, loud: .09, type: 'square', cut: 5200, wet: .35 }); voice(2217, a, { long: .13, loud: .07, wet: .4 }); } voice(98, t, { long: 1.4, loud: .2, type: 'sawtooth', cut: 500 }); }),
  tick: play((t, hi) => { voice(hi ? 1568 : 1175, t, { long: .09, loud: .14, wet: .2 }); air(t, { long: .012, loud: .4, f: 5000 }); }),
  lights: play(t => { for (const d of [0, .2, .4]) { air(t + d, { long: .07, loud: .26, f: 900, q: .7, wet: .5 }); voice(120, t + d, { to: 50, long: .16, loud: .26, wet: .5 }); } voice(100, t + .4, { long: 2.4, loud: .035, type: 'sawtooth', cut: 900, rise: .3 }); }),
  bravo: play((t, good) => { const n = good ? [[62, 0], [66, .14], [69, .28], [74, .42], [78, .42], [81, .42], [86, .42]] : [[65, 0], [64, .3], [63, .6], [62, .9]]; for (const [m, d] of n) voice(hz(m), t + d, { long: good ? (d > .4 ? 1.8 : .25) : (d > .8 ? 1.3 : .34), loud: .055, type: 'sawtooth', cut: good ? 3000 : 1100, wet: .5, trem: !good && d > .8 ? 6 : 0 }); }),
  join: play((t, i = 0) => { voice(hz(69 + [0, 2, 4, 7, 9, 12, 14, 16][i % 8]), t, { long: .5, loud: .13, wet: .5 }); voice(hz(76 + [0, 2, 4, 7, 9, 12, 14, 16][i % 8]), t + .09, { long: .7, loud: .1, wet: .5 }); }),
};
