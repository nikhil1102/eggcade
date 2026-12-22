// The house band. Every note is played live in code, so there are no files to download and the
// music can follow the game: it builds in the countdown, drops on "Go!", and heats up near the end.
import { mixer } from './audio.js';

/* ---------- the songs ----------
   16 steps to a bar, 4 bars to a loop.
   chords: [semitones above the root, kind]. bass: 0 root, 5 fifth, 8 octave. comp: when the chord is played.
   lead: one string per bar, each digit a step on the five-note scale (so no tune can clash with its chords). */
const KINDS = { M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], 6: [0, 4, 7, 9], m: [0, 3, 7], M: [0, 4, 7] };
const MAJOR = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10];
const SONGS = {
  lobby: { bpm: 104, swing: .16, root: 41, scale: MAJOR, voice: 'pluck', chords: [[0, 'M7'], [9, 'm7'], [2, 'm7'], [7, '7']],
    kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', bass: '0..5..8...0.5...', comp: '..x..x....x..x..',
    lead: ['4.3.2..3..2.....', '..2.3.4...3.2...', '4.3.2..3..5.....', '5.4.3.2.1...2...'] },
  rumble: { bpm: 126, root: 45, scale: MINOR, voice: 'brass', chords: [[0, 'm7'], [0, 'm7'], [8, 'M7'], [10, '7']],
    kick: 'x...x...x...x...', snare: '....x.......x..x', hat: '..x...x...x...x.', bass: '0.08.0.00.08.0.5', comp: '...x..x....x..x.',
    lead: ['0..2..3.0..2..4.', '3..2..0.....0.2.', '0..2..3.4..5..4.', '3.2.3.4.5.......'] },
  tennis: { bpm: 116, root: 48, scale: MAJOR, voice: 'pluck', pan: true, chords: [[0, 'M7'], [5, 'M7'], [9, 'm7'], [7, '7']],
    kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: '0...5...0..05.5.', comp: '..x...x...x...x.',
    lead: ['2...4...5...4...', '3...5...4.3.2...', '2...4...5...7...', '6.5.4.3.4.......'] },
  rotten: { bpm: 94, swing: .2, root: 40, scale: MINOR, voice: 'pizz', chords: [[0, 'm'], [0, 'm'], [8, 'M'], [7, '7']],
    kick: 'x.........x.....', snare: '............x...', hat: '....x.......x.x.', bass: '0...5...0...5.8.', comp: '..........x.....',
    lead: ['0.2.3.2.0.......', '0.2.3.4.3.2.....', '0.2.3.2.5.4.3.2.', '3...2...1.......'] },
  chef: { bpm: 122, swing: .1, root: 43, scale: MAJOR, voice: 'pluck', chords: [[0, '6'], [9, '7'], [2, 'm7'], [7, '7']],
    kick: 'x...x...x...x...', snare: '..x...x...x...x.', hat: 'x.x.x.x.x.x.x.x.', bass: '0...5...0...5...', comp: '..x...x...x...x.',
    lead: ['5.4.5.7.5.4.2...', '4.3.4.6.4.3.1...', '2.3.4.5.4.3.2.3.', '4.4.5.5.6...5...'] },
  curling: { bpm: 98, swing: .12, root: 46, scale: MAJOR, voice: 'bell', chords: [[0, 'M7'], [5, 'M7'], [2, 'm7'], [7, '7']],
    kick: 'x..x..x.x..x..x.', snare: '....x..x....x...', hat: 'xxxxxxxxxxxxxxxx', bass: '0..05...0..05...', comp: 'x..x..x...x..x..',
    lead: ['4.....3.2.......', '3.....2.1...2...', '2.....3.4.....5.', '4...3...........'] },
  butter: { bpm: 128, root: 38, scale: MAJOR, voice: 'brass', chords: [[0, '6'], [2, 'm7'], [5, 'M7'], [7, '7']],
    kick: 'x..xx..xx..xx..x', snare: '..x..x..x..x.x..', hat: 'x.xxx.xxx.xxx.xx', bass: '0..05..50..05..8', comp: 'x..x..x..x..x...',
    lead: ['2..2..4.....5...', '4..4..3.....2...', '2..2..4.....7...', '6..5..4.3.4.....'] },
  pepper: { bpm: 132, root: 40, scale: MINOR, voice: 'pluck', chords: [[0, 'm'], [10, 'M'], [8, 'M'], [7, '7']],
    kick: 'x..x..x.x..x..x.', snare: '......x.......x.', hat: 'x.xxx.xxx.xxx.xx', bass: '0..0..8...0.5.8.', comp: 'x..x.x.x..x.x.x.',
    lead: ['5.5.4.5.3...2...', '4.4.3.4.2...1...', '3.3.2.3.1...0...', '1.2.3.4.5.......'] },
  crumbs: { bpm: 126, root: 41, scale: MAJOR, voice: 'bell', chords: [[0, '6'], [0, '6'], [5, '6'], [7, '7']],
    kick: 'x...x...x...x...', snare: '..x...x...x...xx', hat: '..x...x...x...x.', bass: '0...5...0...5...', comp: '..x...x...x...x.',
    lead: ['4.5.4.3.2...4...', '5...4...2.......', '3.4.3.2.1...3...', '4.5.6.7.5.......'] },
  board: { bpm: 112, swing: .1, root: 43, scale: MAJOR, voice: 'brass', chords: [[5, 'M7'], [7, '7'], [4, 'm7'], [9, 'm7']],
    kick: 'x.....x.x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: '0..0..8.0..0.5.8', comp: '...x..x....x..x.',
    lead: ['4..4..5.4.......', '5..5..6.5.......', '4..4..3.2...3...', '4...............'] },
  podium: { bpm: 124, root: 48, scale: MAJOR, voice: 'brass', chords: [[0, 'M'], [7, 'M'], [9, 'm7'], [5, 'M7']],
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: '0.0.8.0.0.0.8.5.', comp: 'x..x..x.x..x..x.',
    lead: ['2..2..3.4...4...', '5..4..3.4.......', '7..7..5.4...5...', '5.4.3.2.3...4...'] },
};
SONGS.shuffle = SONGS.lobby;

/* ---------- the band ---------- */
let ac = null, tail, filter, level, hissBuf, out = null;
let on = true, name = '', step = 0, next = 0, timer = 0;
let heat = 0, held = false;
try { on = localStorage.getItem('yolk-music') !== 'off'; } catch {}

const hz = midi => 440 * 2 ** ((midi - 69) / 12);
function note(t, f, dur, vol, { type = 'triangle', to = f, attack = .005, pan = 0, cut = 0 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + dur * .7);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  let end = o;
  if (cut) { const f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.Q.value = 2; f2.frequency.setValueAtTime(cut, t); f2.frequency.exponentialRampToValueAtTime(Math.max(120, cut * .3), t + dur); end = end.connect(f2); }
  end = end.connect(g);
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; end = end.connect(p); }
  end.connect(out); o.start(t); o.stop(t + dur + .02);
}
function hiss(t, dur, vol, freq, type = 'highpass') {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = hissBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .4, dur + .02);
}
const VOICES = {
  pluck: (t, f, v, pan) => { note(t, f, .3, v, { pan }); note(t, f * 2, .12, v * .35, { type: 'sine', pan }); },
  pizz: (t, f, v) => { note(t, f, .14, v * 1.25); note(t, f * 3, .04, v * .3, { type: 'sine' }); },
  bell: (t, f, v) => { note(t, f, .55, v * .9, { type: 'sine' }); note(t, f * 2.76, .16, v * .22, { type: 'sine' }); note(t, f * 2, .3, v * .3, { type: 'sine' }); },
  brass: (t, f, v) => { for (const d of [.996, 1.004]) note(t, f * d, .24, v * .5, { type: 'sawtooth', attack: .015, cut: 2600 }); },
};

function playStep(song, i, t) {
  const at = i % 16, bar = Math.floor(i / 16) % 4, [up, kind] = song.chords[bar], root = song.root + up - (up > 7 ? 12 : 0);
  const hot = heat > .6;
  if (song.kick[at] === 'x' || (heat > .8 && at % 4 === 0)) note(t, 150, .2, .42, { type: 'sine', to: 44, attack: .002 });
  if (song.snare[at] === 'x') { hiss(t, .13, .2, 1500, 'bandpass'); hiss(t, .09, .07, 5000); note(t, 210, .08, .1, { to: 140 }); }
  if (song.hat[at] === 'x' || (heat > .4 && at % 2 === 0)) hiss(t, .04, at % 4 === 2 ? .075 : .045, 7500);
  if (hot) hiss(t, .025, .03, 9000);
  if (bar === 3 && at >= 12 && Math.floor(i / 64) % 2) { hiss(t, .1, .1 + (at - 12) * .03, 1500, 'bandpass'); note(t, 260 - (at - 12) * 40, .12, .16, { to: 90 }); } // a drum fill every second time round
  const b = song.bass[at];
  if (b !== '.') note(t, hz(root + (b === '5' ? 7 : b === '8' ? 12 : 0) - (root > 45 ? 12 : 0)), .22, .34, { type: 'sawtooth', cut: 760 });
  if (song.comp[at] === 'x') for (const n of KINDS[kind]) note(t, hz(root + 12 + n), .18, .085, { type: 'triangle', cut: 3200, pan: n % 2 ? .35 : -.35 });
  const l = song.lead[bar][at];
  if (l !== '.') {
    const d = +l, pitch = song.root + 24 + song.scale[d % 5] + 12 * Math.floor(d / 5) - (song.root > 45 ? 12 : 0);
    VOICES[song.voice](t, hz(pitch), .23, song.pan ? (at % 8 < 4 ? -.6 : .6) : 0);
    if (hot) VOICES.bell(t, hz(pitch + 12), .08);
  }
  if (hot && at % 2) note(t, hz(root + 24 + KINDS[kind][(i >> 1) % KINDS[kind].length]), .09, .035, { type: 'square', cut: 2400, pan: at % 4 === 1 ? -.5 : .5 });
}

function schedule() {
  const song = SONGS[name];
  if (!song || !on || held || ac.state !== 'running') { next = 0; return; }
  const now = ac.currentTime;
  if (next < now - .1) next = now + .03; // first note, or back from a stall
  while (next < now + .14) {
    const gap = 60 / (song.bpm * (1 + .13 * heat)) / 4;
    playStep(song, step, next + (step % 2 ? gap * (song.swing || 0) : 0));
    next += gap; step++;
  }
}
function wire() {
  const m = mixer();
  if (!m) return false;
  if (ac) return true;
  ac = m.ac; tail = m.master;
  level = ac.createGain(); filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 18000;
  level.gain.value = 0; filter.connect(level).connect(tail);
  hissBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = hissBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  timer = setInterval(schedule, 30);
  return true;
}
function newBus() { // the old song fades while the new one starts on its first beat
  if (out) { const old = out; old.gain.setTargetAtTime(0, ac.currentTime, .05); setTimeout(() => old.disconnect(), 700); }
  out = ac.createGain(); out.connect(filter); step = 0; next = 0;
}

/* Called every frame with how things stand. It only acts on what changed.
   song   which tune, or '' for silence
   heat   0 to 1: how close to the finish. Faster, busier, louder.
   build  0 to 1 during the countdown: the band is behind a door that opens on "Go!"
   hush   paused or between rounds: muffled
   freeze stop dead (the chef is looking) */
let was = {};
export function conduct({ song = '', heat: h = 0, build = null, hush = false, freeze = false }) {
  if (!wire()) return;
  if (song !== name) { name = song; newBus(); was = {}; }
  heat += (Math.max(0, Math.min(1, h)) - heat) * .06;
  if (freeze !== held) { held = freeze; if (!held) { newBus(); was = {}; } }
  const t = ac.currentTime;
  const cut = build != null ? 240 * 24 ** build : hush ? 520 : 18000;
  const vol = !on || held || !song ? 0 : hush ? .42 : build != null ? .5 + build * .22 : .74 + heat * .12;
  if (cut !== was.cut) filter.frequency.setTargetAtTime(cut, t, build != null ? .05 : .03);
  if (was.vol == null || Math.abs(vol - was.vol) > .004) level.gain.setTargetAtTime(vol, t, held ? .012 : .05);
  if (was.build != null && build == null && !hush && on && song) { hiss(t, 1.3, .2, 4500); note(t, 120, .5, .5, { type: 'sine', to: 34 }); } // the drop
  was = { cut, vol, build };
}
export const musicOn = () => on;
export function setMusic(v) { on = v; try { localStorage.setItem('yolk-music', v ? 'on' : 'off'); } catch {} }
export const songNames = () => Object.keys(SONGS);
