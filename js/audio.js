// All sounds are synthesised: no files to download, nothing to fail loading.
let ac = null, master = null, bus = null, sizzleGain = null, muted = false;
try { muted = localStorage.getItem('yolk-muted') === '1'; } catch {}

export function unlockAudio() {
  if (ac) { if (ac.state !== 'running') ac.resume(); return; } // iPhones also use "interrupted", after a call
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.5;
  const squash = ac.createDynamicsCompressor(); master.connect(squash).connect(ac.destination); // keeps loud moments from clipping
  // every effect goes through a little room echo, so nothing sounds like a bare computer beep
  bus = ac.createGain(); bus.connect(master);
  const n = Math.floor(ac.sampleRate * 1.1), room = ac.createBuffer(2, n, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const r = room.getChannelData(ch); for (let i = 0; i < n; i++) r[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  const echo = ac.createConvolver(), wet = ac.createGain(); echo.buffer = room; wet.gain.value = 0.2;
  bus.connect(echo).connect(wet).connect(master);
  // soft looping sizzle under the pan
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.02 ? 1 : 0.25);
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500;
  sizzleGain = ac.createGain(); sizzleGain.gain.value = 0;
  src.connect(hp).connect(sizzleGain).connect(master); src.start();
}
export const mixer = () => ac && { ac, master }; // the band plays through the same speakers (js/music.js)
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m; try { localStorage.setItem('yolk-muted', m ? '1' : '0'); } catch {}
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.5, ac.currentTime, 0.05);
}
export function sizzle(level) { if (sizzleGain) sizzleGain.gain.setTargetAtTime(level * 0.018, ac.currentTime, 0.3); }

function tone(f0, f1, dur, type = 'sine', vol = 0.3, delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, freq, q, vol = 0.3, type = 'bandpass', delay = 0) {
  if (!ac || muted) return;
  const t = ac.currentTime + delay, n = Math.ceil(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ac.createBufferSource(); s.buffer = b;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(bus); s.start(t);
}
// a bell-like note: the pitch plus two quieter overtones
function chime(f, vol = 0.16, delay = 0, dur = 0.5) { tone(f, f, dur, 'sine', vol, delay); tone(f * 2, f * 2, dur * 0.6, 'sine', vol * 0.3, delay); tone(f * 3, f * 3, dur * 0.3, 'sine', vol * 0.1, delay); }
// a crowd clapping: lots of tiny claps that swell and die away
function claps(dur, vol, delay = 0) {
  for (let i = 0, n = Math.round(dur * 26); i < n; i++) {
    const u = Math.random(), env = Math.min(1, u * 6) * (1 - u) ** 0.7;
    noise(0.035, 900 + Math.random() * 1100, 1.4, vol * env * (0.5 + Math.random() * 0.5), 'bandpass', delay + u * dur);
  }
}

const VOICES = [[392, 523, 659], [330, 392, 294], [440, 587, 494], [523, 659, 784], [262, 349, 440], [659, 587, 880], [494, 740, 659], [349, 330, 523], [587, 494, 740], [294, 440, 392], [740, 880, 784], [220, 330, 294]];

export const sfx = {
  bonk: (k = 1) => { tone(260 + 120 * Math.random(), 90, 0.14, 'sine', Math.min(0.5, 0.15 + 0.3 * k)); noise(0.05, 900, 2, 0.08 * k); },
  dash: () => noise(0.16, 700, 0.8, 0.09),
  crack: () => { noise(0.14, 1500, 1.2, 0.2); tone(380, 140, 0.18, 'triangle', 0.14); },
  fall: () => tone(520, 160, 0.32, 'sine', 0.14),
  beep: (hi) => { if (hi) { chime(784, 0.16, 0, 0.6); chime(1175, 0.12, 0, 0.6); } else chime(523, 0.14, 0, 0.18); },
  // racket on ball: a woody knock with a low thump under it, pitched up as the rally grows
  pop: (power = 0.6, n = 0) => { const f = 300 + power * 220 + Math.min(n, 20) * 12; tone(f, f * 0.5, 0.09, 'triangle', 0.2 + power * 0.18); tone(150, 70, 0.09, 'sine', 0.15 + power * 0.2); noise(0.03, 1900, 1.2, 0.1 + power * 0.14); },
  bounce: () => { tone(240, 120, 0.09, 'sine', 0.28); noise(0.02, 600, 1, 0.08); },
  splat: () => { noise(0.28, 420, 0.8, 0.5, 'lowpass'); tone(170, 55, 0.22, 'sine', 0.22); },
  whoosh: () => noise(0.16, 1700, 0.7, 0.14),
  point: () => { chime(880, 0.12, 0.12, 0.35); chime(1175, 0.12, 0.24, 0.5); },
  cheer: () => claps(1.5, 0.2, 0.1),
  pick: () => tone(700, 1050, 0.06, 'sine', 0.07),
  join: () => { chime(587, 0.13, 0, 0.2); chime(880, 0.13, 0.09, 0.35); },
  win: () => { [523, 659, 784].forEach((f, i) => chime(f, 0.15, i * 0.1, 0.25)); [523, 659, 784, 1047].forEach(f => chime(f, 0.1, 0.32, 0.9)); claps(1.2, 0.12, 0.3); },
  // every egg colour has its own little voice, the same on the big screen and on its phone
  voice: (i = 0, vol = 0.2) => { const [a, b, c] = VOICES[i % VOICES.length]; tone(a, b, 0.11, 'triangle', vol); tone(b, c, 0.17, 'triangle', vol, 0.12); tone(b * 2, c * 2, 0.12, 'sine', vol * 0.3, 0.12); },
  // the reactions: ha-ha, whoosh, claps, oooh
  emote: i => [
    () => { for (let k = 0; k < 4; k++) tone(620 - k * 55, 430 - k * 45, 0.1, 'triangle', 0.13, k * 0.12); },
    () => { noise(0.45, 800, 0.6, 0.2); tone(180, 520, 0.35, 'sine', 0.08); },
    () => claps(0.7, 0.2),
    () => { tone(330, 720, 0.4, 'sine', 0.14); tone(334, 727, 0.4, 'triangle', 0.05); },
  ][i]?.(),
  turn: () => { chime(784, 0.16, 0, 0.18); chime(1047, 0.16, 0.1, 0.3); },             // it's your go
  caught: () => { tone(300, 200, 0.16, 'sawtooth', 0.08); tone(220, 90, 0.4, 'sawtooth', 0.09, 0.17); },
  hot: () => { noise(0.3, 3200, 0.7, 0.16); tone(500, 900, 0.16, 'square', 0.05); },
  check: () => { chime(330, 0.2, 0, 0.35); chime(311, 0.2, 0.16, 0.6); }, // everybody look at your phone
  creak: () => { for (let i = 0; i < 6; i++) { noise(0.03, 1900 - i * 120, 5, 0.3, 'bandpass', i * 0.115); tone(150 - i * 9, 90, 0.05, 'square', 0.035, i * 0.115); } }, // a stiff neck, turning
  stare: () => { tone(95, 38, 0.7, 'sine', 0.5); noise(0.12, 2600, 0.8, 0.22); for (const f of [622, 659, 932]) tone(f, f * 0.985, 0.5, 'sawtooth', 0.03); },
  flip: (n = 0) => { noise(0.05, 1500, 1, 0.1); chime(440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][n % 8] / 12), 0.12, 0.03, 0.3); },
  count: (n = 0) => tone(500 + n * 45, 560 + n * 45, 0.05, 'triangle', 0.08),
  swoosh: () => { noise(0.3, 900, 0.6, 0.15); tone(300, 640, 0.22, 'sine', 0.06); },
  secret: ok => { if (ok) { chime(784, 0.14, 0, 0.22); chime(1175, 0.14, 0.09, 0.45); } else { tone(300, 215, 0.2, 'triangle', 0.13); tone(220, 150, 0.3, 'triangle', 0.11, 0.13); } }, // was the job done?
  points: () => { chime(784, 0.13, 0, 0.2); chime(988, 0.13, 0.08, 0.2); chime(1319, 0.13, 0.16, 0.45); },
  champion: () => { [523, 523, 659, 784].forEach((f, i) => chime(f, 0.15, i * 0.12, 0.22)); [659, 784, 1047, 1319].forEach(f => chime(f, 0.1, 0.5, 1.4)); claps(3, 0.22, 0.4); },
};
