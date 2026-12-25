import * as health from './connection-health.js';
import { LOCAL, joinHost, cleanCode, uid, keepAwake } from './net.js';
import { bright, drawEgg } from './shared.js';
import { load } from './art3d.js';
import { setupRevenge } from './revenge-pad.js';
import { paintSprites, paintIcons } from './icons.js';
import { setupCard } from './results.js';
import { unlockAudio, sfx, isMuted, setMuted } from './audio.js';
import { ordinal } from './party.js';
paintIcons();
paintSprites();

const $ = s => document.querySelector(s);
try { navigator.audioSession.type = 'ambient'; } catch {} // mix with whatever music the phone is already playing
const qs = new URLSearchParams(location.search);
// Accessing the storage object itself can throw in privacy-restricted browsers.
const store = {
  get(k, storage = 'localStorage') { try { return window[storage].getItem(k); } catch { return null; } },
  set(k, v, storage = 'localStorage') { try { window[storage].setItem(k, v); } catch {} }
};

/* ---------- identity: same tab keeps the same egg across refreshes ---------- */
let pid = store.get('yolk-pid', 'sessionStorage');
if (!pid) { pid = uid(); store.set('yolk-pid', pid, 'sessionStorage'); }

const ui = { name: $('#name'), room: $('#room'), joinErr: $('#joinErr'), permErr: $('#permErr'), me: $('#me'), status: $('#status'),
  big: $('#big'), ring: $('#ring circle'), pad: $('#pad'), wait: $('#wait'), waitText: $('#waitText'), ready: $('#readyBtn'),
  start: $('#startBtn'), mode: $('#modeBtn'), lobbyBar: $('#lobbyBar'), endBar: $('#endBar'), stick: $('#stick'), knob: $('#knob'), av: $('#avatar'),
  meter: $('#meter i'), motion: $('#motionBtn'), emotes: $('#emoteBar'), boss: $('#bossBar'), gameSel: $('#gameSel'), addBot: $('#addBotBtn') };
ui.name.value = store.get('yolk-name') || '';
ui.room.value = cleanCode(qs.get('room') || store.get('yolk-room', 'sessionStorage') || '');

function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }

/* ---------- state ---------- */
let net = null, joined = false, retryTimer, room, seq = 0;
let me = { name: '', color: '#ffc21a' }, st = { phase: 'lobby' };
let mode = store.get('yolk-mode') || 'tilt'; // tilt | stick
let tilt = { b: null, g: null, b0: null, g0: null, ok: false };
let stickV = { x: 0, y: 0 }, cdUntil = 0, mood = 'calm', moodUntil = 0;
let motionLevel = 0, tapLevel = 0, motionOk = false; // shake games: how hard the phone is being shaken, or how fast it is being tapped

/* ---------- join ---------- */
ui.room.addEventListener('input', () => { ui.room.value = cleanCode(ui.room.value); });
$('#joinForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = cleanCode(ui.room.value);
  if (code.length !== 4) return joinError('The room code is 4 letters — check the big screen.');
  store.set('yolk-name', ui.name.value.trim());
  store.set('yolk-room', code, 'sessionStorage');
  ui.joinErr.hidden = true;
  unlockAudio(); // phones only allow sound that starts from a tap
  keepAwake();
  connect(code);
  if (!net) return;
  // iOS needs the permission request inside this very tap, so ask now if tilt is the plan.
  if (mode === 'tilt' && needsPermission()) show('perm'); else startControls();
});
function joinError(t) {
  $('#scanBtn').hidden = $('#joinHint').hidden = false;
  ui.joinErr.textContent = t; ui.joinErr.hidden = false; show('join');
}

// The overall deadline survives a failed peer and all the retries it triggers.
// An open channel gets a chance to answer before we replace it on wake-up.
let deadline, accepted = false, failure;
function disconnect() {
  clearTimeout(retryTimer);
  health.stopSampling();
  const previous = net;
  net = null;
  accepted = false;
  previous?.destroy();
}
function clearDeadline() {
  clearTimeout(deadline);
  deadline = null;
}
function limitRetries() {
  health.begin(joined);
  if (deadline || document.hidden) return;
  deadline = setTimeout(() => {
    const reason = failure === 'no-room' ? 'The room is no longer listed. Check the code on the big screen.'
      : failure === 'screen' ? 'The screen did not answer. Keep its game tab visible and try the same Wi-Fi.'
      : 'The connection service is unreachable. Check internet access or try another network.';
    failJoin(reason + ' Tap Join game to retry.', failure, true);
  }, health.remaining());
}
function connect(code) {
  clearDeadline();
  joined = false;
  room = code;
  dial();
}
function checkChannel() {
  if (document.hidden) return;
  if (!accepted || !net?.isOpen) return dial();
  clearTimeout(retryTimer);
  net.send({ t: 'sync' });
  retryTimer = setTimeout(() => {
    if (!document.hidden) dial();
  }, 2500);
}
function dial() {
  disconnect();
  limitRetries();
  failure = 'service';
  setWait(joined ? 'Reconnecting to the screen… Keep the host tab open.' : 'Finding the screen…');
  let attempt;
  try { attempt = net = joinHost(room, pid, { name: ui.name.value.trim() }); }
  catch { return failJoin('Multiplayer could not start. Reload in Safari or Chrome.', 'startup'); }
  retryTimer = setTimeout(() => {
    if (!document.hidden) dial();
  }, 8000);
  attempt.on('signaled', () => { if (attempt === net) failure = 'screen'; });
  attempt.on('msg', m => {
    if (attempt !== net) return;
    if (m.t === 'you' && !accepted) {
      health.finish('ok');
      health.monitor(attempt.ctl?.peerConnection, LOCAL);
      if (!joined) sfx.voice(m.voice);
      accepted = joined = true;
      clearDeadline();
      setWait(null);
    }
    if (!accepted && m.t !== 'full') return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(checkChannel, 5000);
    onMsg(m);
  });
  const retry = kind => {
    if (attempt !== net) return;
    if (kind === 'no-room' && !joined) return failJoin(`No game found with code ${room}. Check the big screen.`, 'no-room');
    const lostChannel = accepted;
    failure = kind === 'network' ? 'service' : kind;
    disconnect();
    limitRetries();
    setWait(kind === 'no-room' ? 'Waiting for the host to reopen this room…' :
      kind === 'screen' ? 'Lost the screen. Keep the host tab open. Retrying…' :
      'Connection service unavailable. Retrying…');
    if (!document.hidden) retryTimer = setTimeout(dial, lostChannel ? 250 : 2000);
  };
  attempt.on('close', () => retry('screen'));
  attempt.on('error', retry);
}
function resumeConnection() {
  if (document.hidden || (!joined && ui.wait.hidden)) return;
  checkChannel();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearTimeout(retryTimer);
    clearDeadline();
  } else resumeConnection();
});
addEventListener('online', resumeConnection);
addEventListener('pageshow', e => { if (e.persisted) resumeConnection(); });
function failJoin(text, reason, timeout = false) {
  health.finish(reason, timeout);
  clearDeadline();
  disconnect(); joined = false; setWait(null); joinError(text);
}

function setWait(text) {
  ui.wait.hidden = !text;
  if (text) ui.waitText.textContent = text;
}
$('#retryBtn').onclick = dial;
$('#leaveBtn').onclick = () => {
  health.finish('cancel');
  clearDeadline();
  leave(); ui.room.focus();
};
// Say goodbye, then hang up a moment later so the message gets out. The screen gives the egg to a bot.
function leave() {
  const old = accepted ? net : null;
  if (old) { old.send({ t: 'bye' }); net = null; setTimeout(() => old.destroy(), 400); }
  clearDeadline();
  disconnect(); joined = false; st = { phase: 'lobby' }; setWait(null); show('join');
  $('#scanBtn').hidden = $('#joinHint').hidden = false;
}

/* ---------- menu: the way out, plus controls you may need mid-game ---------- */
const menu = $('#menu');
$('#menuBtn').onclick = () => { paintMenu(); menu.showModal(); };
$('#closeMenu').onclick = () => menu.close();
function paintMenu() {
  $('#menuMode').textContent = mode === 'tilt' ? 'Use joystick' : 'Use tilt';
  $('#menuCal').hidden = mode !== 'tilt';
  $('#menuSound').textContent = `Phone sounds: ${isMuted() ? 'off' : 'on'}`;
  $('#menuSound').setAttribute('aria-pressed', String(!isMuted()));
  $('#soundHint').hidden = isMuted();
  $('#endMatch').hidden = !st.boss || st.phase === 'lobby';
}
$('#menuMode').onclick = () => { menu.close(); ui.mode.click(); };
$('#menuCal').onclick = () => { menu.close(); $('#calBtn').click(); };
$('#menuSound').onclick = () => { setMuted(!isMuted()); unlockAudio(); sfx.voice(me.voice); paintMenu(); };
$('#endMatch').onclick = () => { menu.close(); net?.send({ t: 'lobby' }); };
$('#quitBtn').onclick = () => { menu.close(); leave(); };
$('#skipBtn').onclick = () => net?.send({ t: 'skip' });

function onMsg(m) {
  switch (m.t) {
    case 'hb':
      if (!started) net.send({ t: 'hb' }); // still choosing controls
      else if (m.stalled && net.fastc?.open) { net.useControl(); health.inputFallback(); }
      break;
    case 'you':
      me = m; ui.me.textContent = m.name;
      document.documentElement.style.setProperty('--c', bright(m.color));
      $('meta[name=theme-color]').content = bright(m.color);
      break;
    case 'st':
      if (st.phase !== m.phase) {
        noteUntil = 0; hideMission();
        if (m.phase === 'secrets' && m.mission) { tellAt = performance.now() + m.mission.at * 1000; setTimeout(() => { if (st.phase !== 'secrets') return; render(); sfx.secret(m.mission.ok); if (m.mission.ok) buzz([30, 40, 80]); }, m.mission.at * 1000 + 20); }
        phaseSound(m);
        if (m.phase === 'matchEnd' || st.phase === 'matchEnd') setupCard($('#saveResult'), m.result);
      }
      st = m;
      if (m.color && me && m.color !== me.color) {
        me.color = m.color;
        document.documentElement.style.setProperty('--c', bright(m.color));
        $('meta[name=theme-color]').content = bright(m.color);
      }
      render();
      break;
    case 'hit': sfx.bonk(m.k); buzz(m.k > 0.5 ? [40, 30, 60] : 35); mood = 'dash'; moodUntil = performance.now() + 300; ui.pad.classList.remove('flash'); void ui.pad.offsetWidth; ui.pad.classList.add('flash'); break;
    case 'out': sfx.fall(); sfx.crack(); buzz([120, 60, 200]); break;
    case 'fx': cue(m.s); if (m.buzz) buzz(m.buzz); flashNote(m.text, m.hold || 900); ui.pad.classList.remove('flash'); void ui.pad.offsetWidth; ui.pad.classList.add('flash'); break;
    case 'buzz': cue(m.s); buzz(m.p); ui.pad.classList.remove('flash'); void ui.pad.offsetWidth; ui.pad.classList.add('flash'); break;
    case 'map': revenge.map(m); break;
    case 'landed': revenge.landed(m); buzz(m.n && m.k === 'tomato' ? [30, 30, 60] : 20); break;
    case 'full': failJoin('This game is full (12 eggs). Wait for the next one!', 'full'); break;
  }
}
// iPhones can't vibrate from a web page, so hits and turns are also heard. The screen names the sound;
// a message without one stays silent, because some are secrets. In Rotten Egg every phone gets the same 'check' sound together.
const cue = s => { if (['turn', 'caught', 'hot', 'check'].includes(s)) sfx[s](); };
function phaseSound(m) {
  if (m.phase === 'roundEnd' && m.won) sfx.win();
  else if (m.phase === 'board' && m.party?.gain) setTimeout(sfx.points, 900); // as the numbers count up on the screen
  else if (m.phase === 'matchEnd' && m.won) sfx.champion();
}
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };

const joinNames = l => l.length < 2 ? (l[0] || '') : `${l.slice(0, -1).join(', ')} & ${l[l.length - 1]}`;
const shaking = () => st.controls === 'shake' && st.phase === 'play' && st.alive;

function render() {
  const s = st, live = s.phase === 'play' || s.phase === 'countdown';
  const w = s.winners || [], won = !!s.won, who = w.length > 2 ? `${w.length} players` : joinNames(w), verb = w.length > 1 ? 'win' : 'wins';
  ui.lobbyBar.hidden = s.phase !== 'lobby';
  ui.endBar.hidden = s.phase !== 'matchEnd';
  $('#againBtn').textContent = s.party ? 'New party' : 'Rematch';
  const out = !!s.revenge && !(s.waiting || s.paused || s.menu);
  if (s.throws) revenge.warm(); // fetch the pictures while there is still time
  revenge.show(out && s.revenge);
  ui.pad.classList.toggle('revenge', out);
  $('#peekBar').hidden = !(s.mission && live && s.alive && !s.spectator); if ($('#peekBar').hidden) hideMission();
  $('#skipBar').hidden = !(s.boss && (s.phase === 'tour' || s.rules || (s.phase === 'board' && s.party?.next))); $('#skipBtn').textContent = s.rules ? 'Start now' : 'Next game';
  ui.emotes.hidden = !(s.phase === 'roundEnd' || s.phase === 'secrets' || s.phase === 'board' || s.phase === 'matchEnd' || (live && (!s.alive || s.spectator)));
  ui.ready.classList.toggle('on', !!s.ready);
  ui.ready.textContent = s.ready ? 'Ready ✓' : "I'm ready";
  ui.start.hidden = !s.canStart;
  ui.boss.hidden = !s.boss;
  if (s.boss && s.games) { // the first player in picks the game
    if (ui.gameSel.options.length !== s.games.length) { ui.gameSel.textContent = ''; for (const [id, n] of s.games) ui.gameSel.add(new Option(n, id)); }
    if (document.activeElement !== ui.gameSel) ui.gameSel.value = s.picked;
    ui.addBot.disabled = !s.canBot;
  }
  ui.pad.classList.toggle('dead', live && !s.alive && !out);
  ui.pad.classList.toggle('shake', s.controls === 'shake' && live);
  ui.pad.classList.toggle('swing', s.controls === 'swing' && live);
  ui.pad.classList.toggle('taps', s.controls === 'swing' && live && !motionOk && s.zones !== false); // no motion on this phone: two tap zones instead
  ui.pad.classList.toggle('hot', !!s.hot && s.phase === 'play');
  const playing = s.phase === 'lobby' || (live && s.alive && !s.spectator);
  ui.pad.classList.toggle('watching', !playing);
  ui.stick.hidden = !playing || mode !== 'stick' || s.controls !== 'roll';
  ui.pad.classList.toggle('joystick', !ui.stick.hidden);
  ui.motion.hidden = !playing || !(needsPermission() && !motionOk); // iPhone that hasn't allowed motion yet
  let status = '', big = 'Tap to dash';
  const pt = s.party, tally = pt ? `${s.score} point${s.score === 1 ? '' : 's'}` : `${s.score}/${s.target} wins`;
  if (s.phase === 'lobby') { status = s.count ? `${s.count} egg${s.count === 1 ? '' : 's'} · ${s.game}` : 'Connecting…'; big = mode === 'stick' ? 'Drag left side · tap right to dash' : 'Tilt to roll · tap to dash'; }
  else if (s.phase === 'countdown') { status = s.game || `Round ${s.round}`; big = s.tip || 'Get ready…';
    if (mode === 'stick') big = big.replace('Tilt to roll', 'Drag to roll').replace('Tilt to run', 'Drag to run'); }
  else if (s.phase === 'play') {
    status = s.status || tally;
    big = s.spectator ? 'You\'re in next round' : shaking() ? (motionOk ? 'SHAKE!' : 'TAP FAST!') : s.big || (s.alive ? 'Tap to dash' : 'Cracked! Cheer them on');
  }
  else if (s.phase === 'roundEnd') { status = tally; big = won ? 'You won the round!' : who ? `${who} ${verb} the round` : 'Nobody takes it!'; }
  else if (s.phase === 'matchEnd') { status = won ? 'Champion' : s.place ? `#${s.place}` : 'Results'; big = won ? 'You win! 🏆' : `${who} ${verb}`; }
  else if (s.phase === 'tour') { status = 'Party Mode'; big = `${pt?.of} games. Look up!`; }
  else if (s.phase === 'board' && pt) { status = tally; big = pt.gain == null || s.spectator ? 'You’re in next game' : `${pt.place ? ordinal(pt.place) + ' place · ' : ''}+${pt.gain} point${pt.gain === 1 ? '' : 's'}${pt.bonus ? `, +${pt.bonus} for your mission` : ''}`; }
  else if (s.phase === 'secrets') { const j = s.mission, told = j && performance.now() >= tellAt; status = 'Secret missions'; big = !j ? 'Look up!' : !told ? 'Did you do it? Look up!' : j.ok ? `Mission done! +${j.bonus} points` : 'Mission failed. Next time!'; }
  if (s.phase === 'countdown' && pt) status = pt.n === pt.of ? 'Double points!' : `Game ${pt.n} of ${pt.of}`;
  if (s.spectator && live) { status = 'Watching'; big = 'You’re in next round'; }
  if (mode === 'stick' && live) big = big.replace('Tilt to run', 'Drag to run').replace('Hold still', 'Release the joystick');
  if (live && s.controls === 'swing' && !motionOk) big = big.replace(/^Swing/, 'Tap').replace('swing again', 'tap again').replace(' · or tap', '');
  if (s.waiting || s.paused || s.menu) {
    status = 'Paused';
    big = s.menu ? 'Paused on the big screen' : s.paused ? 'Bring the big screen back' : `Waiting for ${s.waitFor ? `the ${s.waitFor}` : 'players'} to reconnect`;
  }
  if (out) status = 'You’re out';
  ui.status.textContent = status;
  const role = s.phase === 'play' && s.alive && !s.spectator && !(s.waiting || s.paused || s.menu) ? s.word || '' : '';
  $('#word').textContent = role; $('#word').hidden = !role;
  if (s.waiting || s.paused || s.menu || performance.now() >= noteUntil) ui.big.textContent = big;
  if (s.phase === 'countdown') calibrate(); // start every round from a comfortable neutral
}

/* ---------- secret mission: shown only while a finger is on the button, so nobody can read it over your shoulder ---------- */
let tellAt = 0;
const card = $('#mission'), peek = $('#peek');
function showMission() {
  const j = st.mission; if (!j || !card.hidden) return;
  card.innerHTML = `<small>Your secret mission</small><canvas width="260" height="280"></canvas><strong></strong><em>+${+j.bonus} points</em>`;
  card.querySelector('strong').textContent = j.text; // it has a player's name in it
  drawEgg(card.querySelector('canvas').getContext('2d'), 130, 146, 108, j.color || me.color, { mood: j.color ? 'scared' : 'dash' });
  card.hidden = false; peek.classList.add('held'); peek.textContent = 'Let go to hide it'; buzz(10);
}
function hideMission() {
  if (card.hidden) return;
  card.hidden = true; card.textContent = ''; peek.classList.remove('held'); peek.textContent = 'Hold to see your secret mission';
}
peek.addEventListener('pointerdown', e => { peek.setPointerCapture?.(e.pointerId); showMission(); });
for (const e of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) peek.addEventListener(e, hideMission);
peek.addEventListener('contextmenu', e => e.preventDefault()); // a long press must not open anything
peek.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); showMission(); } });
peek.addEventListener('keyup', hideMission);
addEventListener('blur', hideMission);
document.addEventListener('visibilitychange', hideMission);

/* ---------- revenge: out of the game, but not out of tomatoes ---------- */
const revenge = setupRevenge($('#revenge'), { send: m => net?.send(m), sfx, buzz });

/* ---------- controls ---------- */
const needsPermission = () => typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';

// iPhones only hand over tilt and shake data after the player taps Allow. Both requests must start inside the tap itself.
let askLog = '', motionAsk = ''; // '' not asked yet · granted · denied · blocked · insecure
async function askMotion() {
  if (!needsPermission()) return 'granted';
  if (!window.isSecureContext) return (motionAsk = 'insecure');
  const asks = [DeviceOrientationEvent.requestPermission()];
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') asks.push(DeviceMotionEvent.requestPermission());
  const got = await Promise.allSettled(asks);
  motionAsk = got.some(r => r.value === 'granted') ? 'granted' : got.some(r => r.value === 'denied') ? 'denied' : 'blocked';
  askLog = got.map(r => r.value || String(r.reason?.name || r.reason)).join('/');
  if (motionAsk === 'granted') listenMotion();
  render();
  return motionAsk;
}
const MOTION_HELP = { insecure: 'Motion needs a secure (https) link.', blocked: 'Motion didn\'t turn on. Try again, or open the link in Safari.' };
// iPhones remember a "no" for the whole site until the browser app is closed, and a page cannot ask again. Show the way back.
const motionHelp = $('#motionHelp');
$('#motionStick').onclick = () => motionHelp.close();
function explainMotion(r, extra = '') {
  if (r !== 'denied') return flashNote(MOTION_HELP[r] + extra);
  const ua = navigator.userAgent, name = /CriOS/.test(ua) ? 'Chrome' : /FxiOS/.test(ua) ? 'Firefox' : /EdgiOS/.test(ua) ? 'Edge' : 'Safari';
  for (const n of motionHelp.querySelectorAll('.browser')) n.textContent = name;
  if (!motionHelp.open) motionHelp.showModal();
}

$('#tiltBtn').onclick = async () => {
  unlockAudio();
  const r = await askMotion();
  if (r === 'granted') { mode = 'tilt'; store.set('yolk-mode', mode); startControls(); }
  else { mode = 'stick'; startControls(); explainMotion(r, ' Using the joystick for now.'); } // not saved, so next time asks again
};
$('#motionBtn').onclick = async e => {
  e.stopPropagation();
  const r = await askMotion();
  if (r === 'granted') flashNote('Motion is on!'); else explainMotion(r);
};
$('#stickBtn').onclick = () => { unlockAudio(); useStick(); };
addEventListener('pointerup', unlockAudio); // back from a call or another app: the next tap wakes the sound
function useStick(msg) { mode = 'stick'; store.set('yolk-mode', mode); startControls(); if (msg) flashNote(msg); }
let noteUntil = 0;
function flashNote(t, ms = 4500) { ui.big.textContent = t; noteUntil = performance.now() + ms - 50; setTimeout(render, ms); }

// Motion listeners. On iPhones, listeners added before the player taps Allow can stay silent for good,
// so they are (re)attached every time permission is granted.
const seen = { ori: 0, mot: 0, peak: 0 };
function onOrient(e) {
  if (e.beta == null) return;
  seen.ori++;
  tilt.b = e.beta; tilt.g = e.gamma; if (!tilt.ok) { tilt.ok = true; calibrate(); }
}
function onMotion(e) {
  const a = e.acceleration, ag = e.accelerationIncludingGravity, rr = e.rotationRate;
  // Three ways to notice a shake; phones differ in which of them they report, so take the strongest.
  const lin = a && a.x != null ? Math.hypot(a.x || 0, a.y || 0, a.z || 0) : null;
  const grav = ag && ag.x != null ? Math.abs(Math.hypot(ag.x || 0, ag.y || 0, ag.z || 0) - 9.81) : null;
  const rot = rr && rr.alpha != null ? Math.hypot(rr.alpha || 0, rr.beta || 0, rr.gamma || 0) / 20 : null; // 440 deg/s counts as a firm shake
  if (lin == null && grav == null && rot == null) return;
  const mag = Math.max(lin || 0, grav || 0, rot || 0);
  seen.mot++; seen.peak = Math.max(seen.peak * 0.995, mag);
  if (!motionOk) { motionOk = true; render(); }
  motionLevel += (Math.min(1, mag / 22) - motionLevel) * 0.25; // full speed at a firm shake, so no phone has an edge
  if (st.controls === 'swing') detectSwing(mag);
  else if (st.controls !== 'shake' && mode === 'tilt' && Math.max(lin || 0, grav || 0) > 16) dash(); // a sharp flick also dashes
}
// Swing games: a swing is a burst of movement. Wait for its peak so we know how hard it was, then send it once.
const sw = { on: false, peak: 0, t0: 0, until: 0 };
function detectSwing(mag) {
  const now = performance.now();
  if (st.phase !== 'play') return;
  if (!sw.on) { if (mag > 13 && now > sw.until) { sw.on = true; sw.peak = mag; sw.t0 = now; } return; }
  if (mag > sw.peak) sw.peak = mag;
  if (mag < sw.peak * 0.85 || now - sw.t0 > 110) { sw.on = false; sendSwing(0.3 + Math.min(1, (sw.peak - 13) / 24) * 0.7, true); }
}
function sendSwing(power, motion) {
  const now = performance.now();
  if (!net || now < sw.until || st.phase !== 'play') return;
  sw.until = now + 380; // one swing at a time
  net.send({ t: 'swing', p: +power.toFixed(2), m: motion ? 1 : 0 });
  mood = 'dash'; moodUntil = now + 300; sfx.whoosh(); buzz(12);
}

function listenMotion() {
  removeEventListener('deviceorientation', onOrient); removeEventListener('devicemotion', onMotion);
  addEventListener('deviceorientation', onOrient); addEventListener('devicemotion', onMotion);
}

let started = false;
function startControls() {
  show('pad');
  applyMode();
  if (started) return; started = true;
  listenMotion();
  // No sensor events after a moment (laptop, old Android, HTTP): fall back automatically.
  setTimeout(() => { if (mode === 'tilt' && !tilt.ok) { mode = 'stick'; applyMode(); if (st.phase === 'lobby') flashNote('No tilt signal. Drag to steer.', 1800); } }, 2500);
  setInterval(sendInput, 33);
  requestAnimationFrame(loop);
}
function applyMode() {
  ui.stick.hidden = mode !== 'stick';
  ui.mode.textContent = mode === 'tilt' ? 'Use joystick' : 'Use tilt';
  $('#calBtn').hidden = mode !== 'tilt';
  render();
}
ui.mode.onclick = () => {
  if (mode === 'stick') { mode = 'tilt'; store.set('yolk-mode', mode); if (needsPermission() && !tilt.ok) { show('perm'); return; } }
  else mode = 'stick';
  store.set('yolk-mode', mode); applyMode();
};
function calibrate() { if (tilt.b != null) { tilt.b0 = tilt.b; tilt.g0 = tilt.g; } }
$('#calBtn').onclick = () => { calibrate(); flashNote('Centred! This angle is now "still".'); };

function axes() {
  if (mode === 'stick') return stickV;
  if (tilt.b0 == null) return { x: 0, y: 0 };
  let db = tilt.b - tilt.b0, dg = tilt.g - tilt.g0;
  if (db > 180) db -= 360; if (db < -180) db += 360;
  const ang = (screen.orientation?.angle ?? window.orientation ?? 0) | 0;
  let x = dg, y = db; // portrait
  if (ang === 90) { x = db; y = -dg; } else if (ang === -90 || ang === 270) { x = -db; y = dg; } else if (ang === 180) { x = -dg; y = -db; }
  const shape = v => { const a = Math.abs(v); if (a < 3) return 0; return Math.sign(v) * Math.min(1, (a - 3) / 22); };
  return { x: shape(x), y: shape(y) };
}
function sendInput() {
  if (!net?.isOpen || !accepted) return;
  const a = axes();
  tapLevel *= 0.88;
  const s = shaking() ? Math.max(motionOk ? motionLevel : 0, tapLevel) : 0;
  net.fast({ t: 'i', seq: ++seq, x: +a.x.toFixed(3), y: +a.y.toFixed(3), s: +s.toFixed(2) });
}

function dash() {
  const now = performance.now();
  if (now < cdUntil || !net) return;
  const s = st; if (!(s.phase === 'play' || s.phase === 'lobby') || !s.alive) return;
  cdUntil = now + 1200; mood = 'dash'; moodUntil = now + 350;
  net.send({ t: 'dash' }); sfx.dash(); buzz(15);
}

/* whole screen is the dash button (players watch the TV, not the phone) */
const stage = $('#stage');
let stickId = null, stickO = null;
stage.addEventListener('pointerdown', e => {
  if (e.target.closest('button, #revenge')) return;
  if (st.controls === 'swing' && st.phase !== 'lobby') { // tap to swing; without motion, top half hits hard and bottom half hits soft
    const r = stage.getBoundingClientRect();
    sendSwing(motionOk ? 0.65 : e.clientY < r.top + r.height / 2 ? 0.92 : 0.5, false); return;
  }
  if (st.controls === 'shake' && st.phase !== 'lobby') { tapLevel = Math.min(1, tapLevel + 0.22); return; } // tapping fast also runs
  if (mode === 'stick' && e.clientX < ui.stick.getBoundingClientRect().right) {
    stickId = e.pointerId; stickO = { x: e.clientX, y: e.clientY };
    const r = stage.getBoundingClientRect();
    ui.knob.style.left = (e.clientX - r.left) + 'px'; ui.knob.style.top = (e.clientY - r.top) + 'px';
    stage.setPointerCapture?.(e.pointerId); return;
  }
  dash();
});
stage.addEventListener('pointermove', e => {
  if (e.pointerId !== stickId) return;
  const dx = e.clientX - stickO.x, dy = e.clientY - stickO.y, l = Math.hypot(dx, dy), R = 60;
  const k = l > R ? R / l : 1;
  stickV = { x: dx * k / R, y: dy * k / R };
  ui.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
});
function resetStick() {
  stickId = null; stickV = { x: 0, y: 0 };
  ui.knob.style.left = ui.knob.style.top = ui.knob.style.transform = '';
}
const endStick = e => { if (e.pointerId === stickId) resetStick(); };
stage.addEventListener('pointerup', endStick); stage.addEventListener('pointercancel', endStick);
stage.addEventListener('lostpointercapture', endStick);

$('#readyBtn').onclick = () => {
  if (mode === 'tilt' && needsPermission() && !motionOk && !motionAsk) askMotion();
  calibrate(); sfx.voice(me.voice); net?.send({ t: 'ready', v: !st.ready });
};
$('#startBtn').onclick = () => net?.send({ t: 'start' });
$('#againBtn').onclick = () => net?.send({ t: 'again' });
$('#lobbyBtn').onclick = () => net?.send({ t: 'lobby' });
ui.gameSel.onchange = () => { net?.send({ t: 'pick', id: ui.gameSel.value }); ui.gameSel.blur(); };
ui.addBot.onclick = () => net?.send({ t: 'bot' });
ui.emotes.onclick = e => { const b = e.target.closest('[data-e]'); if (b) { net?.send({ t: 'emote', e: +b.dataset.e }); sfx.pick(); buzz(10); } };

/* keyboard, for playing or testing on a laptop: arrows or WASD to roll, space to dash or run */
const keys = new Set();
function releaseControls() {
  keys.clear(); resetStick();
  sw.on = false; tilt.ok = false; tilt.b0 = null;
}
addEventListener('blur', releaseControls);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseControls(); });
const keyAxes = () => { stickV = { x: (keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0), y: (keys.has('ArrowDown') || keys.has('s') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') ? 1 : 0) }; };
addEventListener('keydown', e => {
  if ($('#health').open || menu.open || (e.target === $('#signal') && e.key === ' ') || !ui.pad.classList.contains('on') || e.target.tagName === 'SELECT') return;
  if (e.key === ' ') { e.preventDefault(); if (e.repeat) return; if (st.controls === 'swing' && st.phase !== 'lobby') sendSwing(e.shiftKey ? 0.92 : 0.6, false); else if (st.controls === 'shake' && st.phase !== 'lobby') tapLevel = Math.min(1, tapLevel + 0.22); else dash(); return; }
  if (!/^(Arrow|[wasd]$)/.test(e.key)) return;
  if (mode !== 'stick') { mode = 'stick'; applyMode(); }
  keys.add(e.key); keyAxes();
});
addEventListener('keyup', e => { if (keys.delete(e.key)) keyAxes(); });
stage.addEventListener('gesturestart', e => e.preventDefault());

/* ---------- avatar + cooldown ring ---------- */
const ag = ui.av.getContext('2d');
load('shells'); load('crown'); // the same egg as on the big screen, and the winner's card
let blink = 0;
function loop(t) {
  const now = performance.now(), a = axes();
  const m = now < moodUntil ? mood : (st.phase === 'play' || st.phase === 'countdown') && !st.alive ? 'out' : st.phase === 'matchEnd' && st.won ? 'win' : 'calm';
  blink -= 1 / 60; if (blink < -3) blink = 0.12;
  ag.clearRect(0, 0, 240, 240);
  drawEgg(ag, 120 + a.x * 14, 128 + a.y * 14, 82, st.role === 'rotten' && st.phase === 'play' ? '#9bd12e' : me.color, { mood: m, look: [a.x, a.y], blink: blink > 0, cracked: m === 'out' ? 1 : 0 });
  ui.meter.style.width = `${Math.round(Math.max(motionOk ? motionLevel : 0, tapLevel) * 100)}%`;
  const left = Math.max(0, cdUntil - now) / 1200;
  ui.ring.style.strokeDashoffset = String(289 * left);
  requestAnimationFrame(loop);
}

/* deep link with a code and a saved name: one tap to join */
if (cleanCode(qs.get('room')).length === 4) {
  $('#scanBtn').hidden = $('#joinHint').hidden = true;
  if (ui.name.value) $('#joinBtn').focus();
}

/* ---------- scan the QR code on the big screen ---------- */
const scan = { el: $('#scan'), video: $('#cam'), text: $('#scanText'), stream: null, timer: 0 };
const loadScript = src => new Promise((ok, no) => { const t = document.createElement('script'); t.src = src; t.onload = ok; t.onerror = no; document.head.append(t); });
function codeFrom(text) {
  let c = '';
  try { c = new URL(text).searchParams.get('room') || ''; } catch {}
  if (!c && /^[A-Za-z]{4}$/.test(String(text).trim())) c = text;
  c = cleanCode(c);
  return c.length === 4 ? c : null;
}
function stopScan() {
  scan.cancelled = true;
  clearInterval(scan.timer); scan.timer = 0;
  scan.stream?.getTracks().forEach(t => t.stop()); scan.stream = null;
  scan.video.srcObject = null; scan.el.hidden = true;
}
async function startScan() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return joinError('The camera only works on a secure (https) link. Type the 4-letter code instead.');
  if (scan.opening || scan.stream) return; // a double tap must not open a second camera that nothing ever closes
  ui.joinErr.hidden = true;
  scan.opening = true; scan.cancelled = false;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
  catch { scan.opening = false; return joinError('Camera access was blocked. Allow it in your browser settings, or type the 4-letter code.'); }
  scan.opening = false;
  if (scan.cancelled || document.hidden) { stream.getTracks().forEach(t => t.stop()); return; } // left or cancelled while the permission prompt was up
  scan.stream = stream;
  scan.el.hidden = false; scan.text.textContent = 'Point at the code on the big screen';
  scan.video.srcObject = scan.stream;
  try { await scan.video.play(); } catch {}
  let detector = null;
  if ('BarcodeDetector' in window) try { detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch {}
  if (!detector && !window.jsQR) { // iPhones have no built-in reader for web pages
    try { await loadScript('vendor/jsQR.js'); } catch { stopScan(); return joinError('Couldn\'t load the scanner. Type the 4-letter code instead.'); }
  }
  const cv = document.createElement('canvas'), cg = cv.getContext('2d', { willReadFrequently: true });
  let busy = false;
  scan.timer = setInterval(async () => {
    const v = scan.video;
    if (busy || !scan.stream || v.readyState < 2 || !v.videoWidth) return;
    busy = true;
    let text = null;
    try {
      if (detector) text = (await detector.detect(v))[0]?.rawValue;
      else {
        const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
        cg.drawImage(v, 0, 0, cv.width, cv.height);
        text = window.jsQR(cg.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height)?.data;
      }
    } catch {}
    busy = false;
    if (!text || !scan.stream) return;
    const code = codeFrom(text);
    if (!code) { scan.text.textContent = 'That isn\'t an Eggcade code. Try the one on the big screen.'; return; }
    stopScan(); buzz(30);
    ui.room.value = code;
    if (ui.name.value.trim()) $('#joinForm').requestSubmit(); else ui.name.focus();
  }, 160);
}
$('#scanBtn').onclick = startScan;
$('#scanCancel').onclick = stopScan;
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' && (scan.stream || scan.opening)) stopScan(); });

/* ---------- motion check: tap your name five times to show what the phone's sensors are reporting ---------- */
const diag = $('#diag'); let diagTaps = 0;
ui.me.addEventListener('pointerdown', e => { e.stopPropagation(); if (++diagTaps >= 5) diag.hidden = false; });
if (qs.has('debug')) diag.hidden = false;
setInterval(() => {
  if (diag.hidden) return;
  diag.textContent = `asked: ${motionAsk || 'no'} (${askLog || '-'}) · needs tap: ${needsPermission()} · https: ${window.isSecureContext} · tilt events: ${seen.ori} · shake events: ${seen.mot} · peak: ${seen.peak.toFixed(1)} · level: ${motionLevel.toFixed(2)} · mode: ${mode} · game: ${st.controls || '-'}`;
}, 300);
