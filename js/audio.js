// All sounds are synthesised: no files to download, nothing to fail loading.
let ac = null, master = null, sizzleGain = null, muted = false;
try { muted = localStorage.getItem('yolk-muted') === '1'; } catch {}

export function unlockAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
  // soft looping sizzle under the pan
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.02 ? 1 : 0.25);
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3500;
  sizzleGain = ac.createGain(); sizzleGain.gain.value = 0;
  src.connect(hp).connect(sizzleGain).connect(master); src.start();
}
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
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, freq, q, vol = 0.3, type = 'bandpass') {
  if (!ac || muted) return;
  const t = ac.currentTime, n = Math.ceil(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ac.createBufferSource(); s.buffer = b;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(master); s.start(t);
}

export const sfx = {
  bonk: (k = 1) => { tone(260 + 120 * Math.random(), 90, 0.14, 'sine', Math.min(0.5, 0.15 + 0.3 * k)); noise(0.05, 900, 2, 0.08 * k); },
  dash: () => noise(0.16, 700, 0.8, 0.09),
  crack: () => { noise(0.14, 1500, 1.2, 0.2); tone(380, 140, 0.18, 'triangle', 0.14); },
  fall: () => tone(520, 160, 0.32, 'sine', 0.14),
  beep: (hi) => tone(hi ? 784 : 523, hi ? 784 : 523, hi ? 0.3 : 0.1, 'sine', hi ? 0.2 : 0.14),
  pop: (power = 0.6, n = 0) => { const f = 330 + power * 260 + Math.min(n, 20) * 14; tone(f, f * 0.55, 0.1, 'triangle', 0.22 + power * 0.2); noise(0.04, 2200, 1.5, 0.12 + power * 0.15); },
  bounce: () => tone(210, 130, 0.07, 'sine', 0.2),
  splat: () => { noise(0.28, 420, 0.8, 0.55, 'lowpass'); tone(170, 55, 0.22, 'sine', 0.25); },
  whoosh: () => noise(0.16, 1700, 0.7, 0.14),
  cheer: () => { noise(0.9, 1300, 0.5, 0.22); [660, 880, 990].forEach((f, i) => tone(f, f * 1.1, 0.18, 'triangle', 0.1, 0.1 + i * 0.09)); },
  pick: () => tone(700, 1050, 0.06, 'sine', 0.07),
  join: () => { tone(520, 520, 0.08, 'triangle', 0.2); tone(780, 780, 0.12, 'triangle', 0.2, 0.08); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.22, i * 0.11)),
};
