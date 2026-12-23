// The phone: a torch you point at the TV.
import { joinHost, cleanCode, uid, keepAwake } from '../net.js';
import { Aim } from './aim.js';
import { COLORS } from '../shared.js';
import { wake, sfx } from './sound.js';

const $ = s => document.querySelector(s), root = document.documentElement.style, qs = new URLSearchParams(location.search), room = cleanCode(qs.get('room'));
const keep = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch {} } };
let pid = keep.get('heist-pid'); if (!pid) keep.set('heist-pid', pid = uid());
let net = null, linked = false, step = 'join', phase = 'lobby', mode = '', color = -1, held = false, caught = 0, order = 0, lit = 0, dead = false;
const aim = new Aim(); let last = null, lastAt = 0, seen = 0, dirty = false, fx = 0, fy = 0;

/* ---------- words on the screen ---------- */
const words = (h, p) => { if ($('#title').textContent !== h) $('#title').textContent = h; if ($('#text').textContent !== p) $('#text').textContent = p; };
function render() {
  document.body.dataset.step = step; root.setProperty('--on', step === 'torch' ? 1 : 0); $('#name').textContent = color < 0 ? 'Night Heist' : `${COLORS[color].name} torch`; $('#score').textContent = caught ? `${caught} caught` : '';
  $('#main').hidden = step === 'torch' && phase === 'night'; $('#finger').hidden = step !== 'join' && !(step === 'aim' && mode === 'tilt'); $('#center').hidden = !(step === 'torch' && mode === 'tilt');
  if (dead) { words(...dead); $('#main').textContent = 'Try again'; $('#main').hidden = false; $('#finger').hidden = $('#center').hidden = true; return; }
  if (step === 'join') $('#main').textContent = 'Turn on my torch';
  else if (!linked) { words('Finding the museum…', 'Keep this page open.'); $('#main').hidden = true; }
  else if (step === 'aim') { words('Point at the target', mode === 'tilt' ? 'Hold your phone like a TV remote, aim at the middle of the big screen, then tap.' : 'Slide your finger anywhere up here to move your light.'); $('#main').textContent = mode === 'tilt' ? "I'm pointing at it" : 'Got it'; }
  else if (phase === 'night') words(held ? 'Bright and narrow' : 'Hold to focus', held ? 'Catches faster, but harder to aim.' : 'Keep your light on a raccoon to catch it.');
  else { words(phase === 'morning' ? 'The lights are on' : "You're on duty", phase === 'morning' ? 'Look at the big screen.' : 'Try your light. Start when everyone is ready.'); $('#main').textContent = phase === 'morning' ? 'Another night' : 'Start the night'; }
}

/* ---------- connection ---------- */
let retry;
function connect() {
  if (!room) { dead = ['Scan the code on the TV', 'This page needs the code from the big screen.']; return render(); }
  net?.destroy(); const n = net = joinHost(room, pid, { torch: 1 }); clearTimeout(retry);
  const again = () => { if (n !== net) return; linked = false; render(); clearTimeout(retry); retry = setTimeout(connect, 1500); };
  retry = setTimeout(again, 14000);
  n.on('open', () => { clearTimeout(retry); if (step === 'torch') n.send({ t: 'on' }); });
  n.on('close', again); n.on('error', kind => { if (kind === 'no-room' && !linked) { misses++; if (misses > 4) { dead = ['That room has closed', 'Scan the code on the big screen again.']; return render(); } } again(); });
  n.on('msg', m => {
    if (m.t === 'you') { linked = true; misses = 0; color = m.c; caught = m.n || 0; root.setProperty('--c', COLORS[color].c); if (step === 'aim') n.send({ t: 'aiming' }); }
    else if (m.t === 'phase') { phase = m.p; if (m.p === 'night') caught = 0; }
    else if (m.t === 'lit') { lit = m.v; root.setProperty('--lit', lit); return; }
    else if (m.t === 'got') { caught = m.n; root.setProperty('--lit', 0); try { navigator.vibrate?.([30, 40, 90]); } catch {} sfx.saved(); }
    else if (m.t === 'full') { dead = ['All eight torches are taken', 'Watch this round, then try again.']; net.destroy(); }
    render();
  });
}
let misses = 0;

/* ---------- aiming ---------- */
const asks = () => typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
function onTurn(e) { if (e.alpha === null || e.beta === null) return; const now = performance.now(); if (!seen++) render(); last = e; if (step === 'torch' && mode === 'tilt') { aim.read(e, (now - lastAt) / 1000); fx = aim.x; fy = aim.y; dirty = true; } lastAt = now; }
async function tilt() { // must start inside the tap, or iPhones refuse to ask
  if (!window.isSecureContext) return false;
  if (asks()) { try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') return false; } catch { return false; } }
  addEventListener('deviceorientation', onTurn); for (let i = 0; i < 12 && !seen; i++) await new Promise(r => setTimeout(r, 60)); if (!seen) removeEventListener('deviceorientation', onTurn); return seen > 0;
}
function ready(how) { mode = how; step = 'aim'; connect(); render(); }
$('#main').onclick = async () => {
  wake(); if (dead) return location.reload();
  if (step === 'join') { keepAwake(); $('#main').disabled = true; const ok = await tilt(); $('#main').disabled = false; if (ok) ready('tilt'); else words('Motion is off on this phone', window.isSecureContext ? 'Aim with your finger, or close the browser, scan again and tap Allow.' : 'This link is not secure, so phones block it. Aim with your finger instead.'); }
  else if (step === 'aim') { if (mode === 'tilt') { if (!last) return; aim.center(last); } fx = fy = 0; step = 'torch'; net.send({ t: 'on' }); sfx.click(true); try { navigator.vibrate?.(18); } catch {} dirty = true; render(); }
  else net.send({ t: 'go' });
};
$('#finger').onclick = () => { wake(); keepAwake(); if (step === 'join') ready('finger'); else { mode = 'finger'; render(); } };
$('#center').onclick = () => { if (last) { aim.center(last); fx = fy = 0; dirty = true; sfx.click(true); net.send({ t: 'middle' }); } };
let from = null, stillFor = 0;
const pad = $('#pad'), hold = v => { if (held !== v) { held = v; $('#lamp').classList.toggle('press', v); root.setProperty('--hold', v ? 1 : 0); dirty = true; if (step === 'torch') render(); } };
pad.onpointerdown = e => { if (from) return; try { pad.setPointerCapture(e.pointerId); } catch {} from = { id: e.pointerId, x: e.clientX, y: e.clientY }; stillFor = performance.now(); if (step === 'torch' && mode === 'tilt') hold(true); };
pad.onpointermove = e => { if (!from || e.pointerId !== from.id || mode !== 'finger' || step !== 'torch') return; const dx = e.clientX - from.x, dy = e.clientY - from.y, w = Math.min(innerWidth, 460); fx = Math.max(-1, Math.min(1, fx + dx / w * 2.5)); fy = Math.max(-1, Math.min(1, fy - dy / w * 3.4)); from.x = e.clientX; from.y = e.clientY; if (Math.hypot(dx, dy) > 2.5) { stillFor = performance.now(); hold(false); } dirty = true; };
pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => { if (from && e.pointerId === from.id) { from = null; hold(false); } };
addEventListener('contextmenu', e => e.preventDefault());

/* ---------- send where the light points, up to 60 times a second ---------- */
let sent = 0;
function loop(now) {
  requestAnimationFrame(loop); if (mode === 'finger' && from && step === 'torch' && now - stillFor > 320) hold(true);
  if (step === 'torch' && linked && (dirty || now - sent > 250) && now - sent > 14) { net.fast({ t: 'i', s: ++order, x: +fx.toFixed(4), y: +fy.toFixed(4), f: held ? 1 : 0 }); sent = now; dirty = false; }
}
requestAnimationFrame(loop); render(); if (!room) connect();
