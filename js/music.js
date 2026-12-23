// The house band. Every note is played live in code, so there are no files to download and the
// music can follow the game: it opens up through the countdown and leans in a little near the end.
// It plays all evening, so it is made to sit under the talking: warm keys, soft pads, a round bass, brushes, no sharp
// edges. The tune comes and goes (see PLAN) and never plays quite the same way twice, so nothing drills into your head.
import { mixer } from './audio.js';

/* ---------- the songs ----------
   16 steps to a bar, 4 bars to a loop.
   chords: [semitones above the root, kind]. bass: 0 root, 5 fifth, 8 octave. comp: when the chord is played.
   lead: one string per bar, each digit a step on the five-note scale (so no tune can clash with its chords). */
const KINDS = { M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], 6: [0, 4, 7, 9], m: [0, 3, 7], M: [0, 4, 7] };
const MAJOR = [0, 2, 4, 7, 9], MINOR = [0, 3, 5, 7, 10];
const SONGS = {
  lobby: { bpm: 78, swing: .16, root: 41, scale: MAJOR, voice: 'pluck', chords: [[0, 'M7'], [9, 'm7'], [2, 'm7'], [7, '7']],
    kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', bass: '0..5..8...0.5...', comp: '..x..x....x..x..',
    lead: ['4.3.2..3..2.....', '..2.3.4...3.2...', '4.3.2..3..5.....', '5.4.3.2.1...2...'] },
  rumble: { bpm: 102, root: 45, scale: MINOR, voice: 'brass', chords: [[0, 'm7'], [0, 'm7'], [8, 'M7'], [10, '7']],
    kick: 'x...x...x...x...', snare: '....x.......x..x', hat: '..x...x...x...x.', bass: '0.08.0.00.08.0.5', comp: '...x..x....x..x.',
    lead: ['0..2..3.0..2..4.', '3..2..0.....0.2.', '0..2..3.4..5..4.', '3.2.3.4.5.......'] },
  tennis: { bpm: 98, root: 48, scale: MAJOR, voice: 'pluck', pan: true, chords: [[0, 'M7'], [5, 'M7'], [9, 'm7'], [7, '7']],
    kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: '0...5...0..05.5.', comp: '..x...x...x...x.',
    lead: ['2...4...5...4...', '3...5...4.3.2...', '2...4...5...7...', '6.5.4.3.4.......'] },
  rotten: { bpm: 84, swing: .2, root: 40, scale: MINOR, voice: 'pizz', chords: [[0, 'm'], [0, 'm'], [8, 'M'], [7, '7']],
    kick: 'x.........x.....', snare: '............x...', hat: '....x.......x.x.', bass: '0...5...0...5.8.', comp: '..........x.....',
    lead: ['0.2.3.2.0.......', '0.2.3.4.3.2.....', '0.2.3.2.5.4.3.2.', '3...2...1.......'] },
  // A heartbeat, a clock and an empty room. The tune on top is the chef's own (CHANT, below).
  chef: { bpm: 92, root: 45, scale: MINOR, voice: 'bell', chant: true, chords: [[0, 'm'], [0, 'm'], [8, 'M'], [0, 'm']],
    kick: 'x.x.....x.x.....', snare: '................', hat: '....x.......x...', bass: '0.......0.......', comp: '................',
    lead: ['3...3.1...3.....', '4...3.2...1.....', '3...3.1...3.....', '2...1.0.........'] },
  curling: { bpm: 82, swing: .12, root: 46, scale: MAJOR, voice: 'bell', chords: [[0, 'M7'], [5, 'M7'], [2, 'm7'], [7, '7']],
    kick: 'x..x..x.x..x..x.', snare: '....x..x....x...', hat: 'xxxxxxxxxxxxxxxx', bass: '0..05...0..05...', comp: 'x..x..x...x..x..',
    lead: ['4.....3.2.......', '3.....2.1...2...', '2.....3.4.....5.', '4...3...........'] },
  butter: { bpm: 102, root: 38, scale: MAJOR, voice: 'brass', chords: [[0, '6'], [2, 'm7'], [5, 'M7'], [7, '7']],
    kick: 'x..xx..xx..xx..x', snare: '..x..x..x..x.x..', hat: 'x.xxx.xxx.xxx.xx', bass: '0..05..50..05..8', comp: 'x..x..x..x..x...',
    lead: ['2..2..4.....5...', '4..4..3.....2...', '2..2..4.....7...', '6..5..4.3.4.....'] },
  pepper: { bpm: 106, root: 40, scale: MINOR, voice: 'pluck', chords: [[0, 'm'], [10, 'M'], [8, 'M'], [7, '7']],
    kick: 'x..x..x.x..x..x.', snare: '......x.......x.', hat: 'x.xxx.xxx.xxx.xx', bass: '0..0..8...0.5.8.', comp: 'x..x.x.x..x.x.x.',
    lead: ['5.5.4.5.3...2...', '4.4.3.4.2...1...', '3.3.2.3.1...0...', '1.2.3.4.5.......'] },
  crumbs: { bpm: 98, root: 41, scale: MAJOR, voice: 'bell', chords: [[0, '6'], [0, '6'], [5, '6'], [7, '7']],
    kick: 'x...x...x...x...', snare: '..x...x...x...xx', hat: '..x...x...x...x.', bass: '0...5...0...5...', comp: '..x...x...x...x.',
    lead: ['4.5.4.3.2...4...', '5...4...2.......', '3.4.3.2.1...3...', '4.5.6.7.5.......'] },
  board: { bpm: 88, swing: .1, root: 43, scale: MAJOR, voice: 'brass', chords: [[5, 'M7'], [7, '7'], [4, 'm7'], [9, 'm7']],
    kick: 'x.....x.x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: '0..0..8.0..0.5.8', comp: '...x..x....x..x.',
    lead: ['4..4..5.4.......', '5..5..6.5.......', '4..4..3.2...3...', '4...............'] },
  podium: { bpm: 104, root: 48, scale: MAJOR, voice: 'brass', chords: [[0, 'M'], [7, 'M'], [9, 'm7'], [5, 'M7']],
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: '0.0.8.0.0.0.8.5.', comp: 'x..x..x.x..x..x.',
    lead: ['2..2..3.4...4...', '5..4..3.4.......', '7..7..5.4...5...', '5.4.3.2.3...4...'] },
};
SONGS.shuffle = SONGS.lobby;
// The chef's nursery rhyme, our own tune: [how long, semitones above A]. Long-short, like a skipping song.
const CHANT = [[2, 7], [1, 7], [2, 3], [1, 7], [2, 8], [1, 7], [2, 5], [1, 3], [2, 2], [1, 3], [3, 0]];
const SUNG = CHANT.reduce((n, [len]) => n + len, 0);

/* ---------- the band ---------- */
let ac = null, tail, echo, filter, level, hissBuf, out = null;
let on = true, name = '', step = 0, next = 0, timer = 0;
let heat = 0, held = false;
const OPEN = 6500; // even wide open there is no hiss or fizz on top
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
const keys = (t, f, v, dur = 1.1, pan = 0) => { note(t, f, dur, v, { type: 'sine', attack: .012, pan }); note(t, f * 2, dur * .45, v * .22, { type: 'sine', attack: .008, pan }); note(t, f * 4, .09, v * .06, { type: 'sine', pan }); }; // an electric piano
const VOICES = {
  pluck: (t, f, v, pan) => keys(t, f, v, .8, pan),
  pizz: (t, f, v) => note(t, f, .28, v * 1.1, { attack: .008, cut: 1500 }),
  bell: (t, f, v) => { note(t, f, .9, v * .8, { type: 'sine', attack: .01 }); note(t, f * 2, .5, v * .18, { type: 'sine', attack: .01 }); },
  brass: (t, f, v) => { for (const d of [.997, 1.003]) note(t, f * d, .5, v * .5, { attack: .05, cut: 1700 }); }, // more flugelhorn than trumpet
};
// Eight times round before anything repeats. tune: is there a melody. beat: 0 none, 1 brushes, 2 with the kick.
const PLAN = [{ beat: 1 }, { beat: 2, tune: 1 }, { beat: 2 }, { beat: 2, tune: 1 }, { beat: 0, tune: .5 }, { beat: 1 }, { beat: 2, tune: 1 }, { beat: 1 }];

function playStep(song, i, t, gap) {
  const at = i % 16, bar = Math.floor(i / 16) % 4, [up, kind] = song.chords[bar], root = song.root + up - (up > 7 ? 12 : 0);
  const now = song.chant ? { beat: 2 } : PLAN[Math.floor(i / 64) % PLAN.length], beat = Math.max(now.beat, heat > .75 ? 2 : 0), low = root > 45 ? 12 : 0;
  const feel = () => .82 + Math.random() * .3; // no two notes are struck alike
  if (beat > 1 && song.kick[at] === 'x') note(t, 105, .2, .26 * feel(), { type: 'sine', to: 46, attack: .006 });
  if (beat && song.snare[at] === 'x') hiss(t, .12, .05 * feel(), 1700, 'bandpass');
  if (beat && song.hat[at] === 'x') hiss(t, .05, (at % 4 === 2 ? .02 : .012) * feel(), 5200, 'bandpass');
  const chord = KINDS[kind];
  if (at === 0) for (const n of chord) note(t, hz(root + 12 + n), gap * 17, .034, { attack: gap * 4, cut: 1100, pan: n % 2 ? .4 : -.4 }); // the pad, breathing once a bar
  const b = song.bass[at];
  if (b !== '.' && (beat || at === 0)) note(t, hz(root + (b === '5' ? 7 : b === '8' ? 12 : 0) - low), .34, .24 * feel(), { attack: .01, cut: 520 });
  if (song.comp[at] === 'x' && (at === 0 || Math.random() < .7)) chord.forEach((n, k) => keys(t + k * .012, hz(root + 12 + n), .036 * feel(), .7, n % 2 ? .3 : -.3)); // rolled, like fingers
  const l = song.lead[bar][at], play = song.chant ? was.build != null : now.tune && Math.random() < now.tune * .86; // the chef's tune is only hinted at before the game starts
  if (l !== '.' && play) {
    const d = +l, pitch = song.root + 12 + song.scale[d % 5] + 12 * Math.floor(d / 5) + (song.root < 43 ? 12 : 0);
    VOICES[song.voice](t, hz(pitch), .115 * feel(), song.pan ? (at % 8 < 4 ? -.5 : .5) : 0);
  }
}

// A small doll singing "la": a buzz shaped by the three resonances of an open mouth, with a music box doubling it.
function sing(f, dur, vol) {
  const t = ac.currentTime + .005, o = ac.createOscillator(), shiver = ac.createOscillator(), depth = ac.createGain(), g = ac.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .94, t); o.frequency.exponentialRampToValueAtTime(f, t + .05);
  shiver.frequency.value = 5.8; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * .011, t + Math.min(.3, dur)); shiver.connect(depth).connect(o.frequency);
  for (const [hz, q, v] of [[950, 5, 1], [1500, 7, .55], [3300, 8, .22]]) { const b = ac.createBiquadFilter(), k = ac.createGain(); b.type = 'bandpass'; b.frequency.value = hz; b.Q.value = q; k.gain.value = v; o.connect(b).connect(k).connect(g); }
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .03); g.gain.setValueAtTime(vol, t + dur * .7); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .06);
  g.connect(out); o.start(t); shiver.start(t); o.stop(t + dur + .1); shiver.stop(t + dur + .1);
  VOICES.bell(t, f * 2, vol * .3);
}
let verse = null, sung = 0;
function follow({ id, at, up }, seconds) { // where the game says the song has got to, so a pause simply holds it
  if (id !== verse) { verse = id; sung = 0; }
  let start = 0;
  for (let i = 0; i < CHANT.length; i++) {
    const [len, n] = CHANT[i];
    if (i === sung && at >= start / SUNG * .97) { sung++; sing(hz(69 + up + n), len / SUNG * seconds * .92, .5); }
    start += len;
  }
}

function schedule() {
  const song = SONGS[name];
  if (!song || !on || held || ac.state !== 'running') { next = 0; return; }
  const now = ac.currentTime;
  if (next < now - .1) next = now + .03; // first note, or back from a stall
  while (next < now + .14) {
    const gap = 60 / (song.bpm * (1 + .06 * heat)) / 4;
    playStep(song, step, next + (step % 2 ? gap * (song.swing || .06) : 0), gap);
    next += gap; step++;
  }
}
function wire() {
  const m = mixer();
  if (!m) return false;
  if (ac) return true;
  ac = m.ac; tail = m.master;
  level = ac.createGain(); filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = OPEN;
  level.gain.value = 0; filter.connect(level).connect(tail);
  echo = ac.createDelay(1); echo.delayTime.value = .36; // a soft tape echo joins the notes up
  const again = ac.createGain(), wet = ac.createGain(), dull = ac.createBiquadFilter(); again.gain.value = .3; wet.gain.value = .2; dull.type = 'lowpass'; dull.frequency.value = 1800;
  echo.connect(dull).connect(again).connect(echo); dull.connect(wet).connect(filter);
  hissBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = hissBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  timer = setInterval(schedule, 30);
  return true;
}
function newBus() { // the old song fades while the new one starts on its first beat
  if (out) { const old = out; old.gain.setTargetAtTime(0, ac.currentTime, .05); setTimeout(() => old.disconnect(), 700); }
  out = ac.createGain(); out.connect(filter); out.connect(echo); step = 0; next = 0;
}

/* Called every frame with how things stand. It only acts on what changed.
   song   which tune, or '' for silence
   heat   0 to 1: how close to the finish. A shade faster and fuller.
   build  0 to 1 during the countdown: the band is behind a door that opens on "Go!"
   hush   paused or between rounds: muffled
   freeze stop dead (the chef is looking)
   chant  the chef's song: which verse, how far through it (0 to 1), how many seconds long and how much higher */
let was = {};
export function conduct({ song = '', heat: h = 0, build = null, hush = false, freeze = false, chant = null }) {
  if (!wire()) return;
  if (song !== name) { name = song; newBus(); was = {}; }
  heat += (Math.max(0, Math.min(1, h)) - heat) * .06;
  if (freeze !== held) { held = freeze; if (!held) { newBus(); was = {}; } }
  const t = ac.currentTime;
  const cut = build != null ? 300 * 20 ** build : hush ? 520 : OPEN;
  const vol = !on || held || !song ? 0 : hush ? .4 : build != null ? .46 + build * .14 : .66 + heat * .08;
  if (cut !== was.cut) filter.frequency.setTargetAtTime(cut, t, build != null ? .05 : .03);
  if (was.vol == null || Math.abs(vol - was.vol) > .004) level.gain.setTargetAtTime(vol, t, held ? .012 : .05);
  if (was.build != null && build == null && !hush && on && song) note(t, 100, .6, .3, { type: 'sine', to: 40, attack: .008 }); // a soft landing on Go
  was = { cut, vol, build };
  if (!chant) verse = null;
  else if (on && !held && song) follow(chant, chant.long);
}
export const musicOn = () => on;
export function setMusic(v) { on = v; try { localStorage.setItem('yolk-music', v ? 'on' : 'off'); } catch {} }
export const songNames = () => Object.keys(SONGS);
