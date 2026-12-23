// The big screen: joins the phones, runs the night and puts on the show.
import * as T from '../../vendor/three.module.min.js';
import { createHost, newCode, cleanCode, keepAwake } from '../net.js';
import { COLORS } from '../shared.js';
import { createStage, TORCHES } from './stage.js';
import { makeRaccoon, poseRaccoon } from './raccoon.js';
import { box, rod, put, tube, mesh, picture } from './kit.js';
import { Night } from './night.js';
import { TREASURES } from './plan.js';
import * as sound from './sound.js';
const { sfx } = sound;

const $ = s => document.querySelector(s), qs = new URLSearchParams(location.search), PI = Math.PI;
const icon = d => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`;
const ICONS = { art: icon('M2 4h20v16H2Zm3 3v10h14V7Zm1.6 9 3.6-5 2.7 3.4 2-2.1 3.6 3.7Zm9.4-7.4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Z'), crown: icon('m2 6 5 4.4L12 3l5 7.4L22 6l-2 12H4Zm2.3 13.2h15.4V21H4.3Z'), gem: icon('M6.5 3h11L22 9 12 21.5 2 9Zm.6 2L5 8h3.6L10 5Zm5 0-1.5 3h4.2ZM5 10l5 6.7L8.400 10Zm5.600 0L12 16.900 13.600 10Z'), vase: icon('M8 2h8v2l-1.500 1.500v2C18 9 19 11.500 18.500 14.500 18 17.500 16 19.500 15.500 22h-7C8 19.500 6 17.500 5.500 14.500 5 11.500 6 9 9.500 7.500v-2L8 4Z'), cat: icon('M8 2l2.500 2h3L16 2l.6 5.200c0 1.900-1 2.900-2 3.500 2.500 2 3.900 5 3.900 8.300v3h-13v-3c0-3.300 1.400-6.300 3.900-8.300-1-.6-2-1.600-2-3.500Z') };
const SPEAKER = ['<path d="M4 9v6h4l5 4V5L8 9Z"/><path d="M16.500 8.500q3 3.500 0 7M19 6q5 6 0 12"/>', '<path d="M4 9v6h4l5 4V5L8 9Z"/><path d="m17 9.500 5 5m0-5-5 5"/>'];

let stage; try { stage = createStage($('#view')); } catch (e) { console.error(e); $('#sorry').hidden = false; throw e; }
const { museum, torches } = stage;

/* ---------- people and their torches ---------- */
const seats = Array(TORCHES).fill(null); // { pid, name, here, order, mouse }
const code = cleanCode(qs.get('room')) || newCode(), net = createHost(code);
const crew = () => seats.filter(s => s && s.here), phones = () => crew().filter(s => !s.mouse);
let phase = 'lobby', night = null, clock = 0, over = 0, lastTick = 0;
function reseat() { const on = seats.map((s, i) => s && s.here && torches[i].on ? i : -1).filter(i => i >= 0); stage.seat(on); paintCrew(); }
function lightUp(i, on = true) { const t = torches[i]; if (t.on === on && !t.ghost) return; t.on = on; t.ghost = false; if (on) { t.tint.set(COLORS[i].c); t.power = 0; t.x = t.tx = 0; t.y = t.ty = 0; } reseat(); if (on) t.from.copy(t.home); sfx.click(on, t.home.x / 9); if (on) sfx.join(i); }
net.on('ready', () => { document.body.dataset.net = 'on'; paintCode(); });
net.on('error', () => { if (document.body.dataset.net !== 'on') $('#how').textContent = 'Looking for the internet. Phones can join once it is back.'; });
net.on('join', pid => {
  let i = seats.findIndex(s => s?.pid === pid); if (i < 0) { i = seats.findIndex(s => !s || s.mouse); if (i < 0) i = seats.findIndex(s => !s.here); }
  if (i < 0) return net.send(pid, { t: 'full' });
  dropMouse(); const was = seats[i]?.pid === pid ? seats[i] : null; seats[i] = { pid, here: true, order: 0, aiming: false }; if (!was && night) night.catches[i] = 0;
  net.send(pid, { t: 'phase', p: phase }); net.send(pid, { t: 'you', c: i, n: phase === 'lobby' ? 0 : night?.catches[i] || 0 }); reseat();
});
net.on('leave', pid => { const i = seats.findIndex(s => s?.pid === pid); if (i < 0) return; seats[i].here = seats[i].aiming = false; lightUp(i, false); reseat(); });
const unit = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : null;
net.on('msg', (pid, m) => {
  const i = seats.findIndex(s => s?.pid === pid), s = seats[i]; if (!s || !m || typeof m !== 'object') return; const t = torches[i];
  if (m.t === 'i') { const x = unit(m.x), y = unit(m.y); if (x === null || y === null || !Number.isInteger(m.s) || (m.s <= s.order && s.order - m.s < 600)) return; s.order = m.s; t.tx = x * 1.02; t.ty = y * 1.02; t.wantFocus = m.f ? 1 : 0; }
  else if (m.t === 'aiming') s.aiming = true; else if (m.t === 'on') { s.aiming = false; lightUp(i); } else if (m.t === 'middle') sfx.click(true, 0);
  else if (m.t === 'go' && t.on) { if (phase === 'lobby') start(); else if (phase === 'morning' && over > 2.5) start(); }
});
// One person, no phone: the mouse is a torch too.
function dropMouse() { const i = seats.findIndex(s => s?.mouse); if (i >= 0) { lightUp(i, false); seats[i] = null; } }
function mouse(e, press) { if (e.pointerType === 'touch' && !press && !e.buttons) return; if (phones().length) return; let i = seats.findIndex(s => s?.mouse); if (i < 0) { i = seats[3] ? seats.findIndex(s => !s) : 3; if (i < 0) return; seats[i] = { pid: '', mouse: true, here: true, order: 0 }; lightUp(i); } const t = torches[i]; t.tx = e.clientX / innerWidth * 2 - 1; t.ty = 1 - e.clientY / innerHeight * 2; if (press !== undefined) t.wantFocus = press ? 1 : 0; }
addEventListener('pointermove', e => mouse(e)); $('#view').onpointerdown = e => { sound.wake(); mouse(e, true); }; addEventListener('pointerup', () => { const i = seats.findIndex(s => s?.mouse); if (i >= 0) torches[i].wantFocus = 0; });

function paintCrew() { $('#crew').innerHTML = seats.map((s, i) => s && !s.mouse ? `<li class="${torches[i].on ? '' : 'off'}" style="--c:${COLORS[i].c}"><i></i>${COLORS[i].name}</li>` : '').join(''); $('#hint').hidden = phones().length > 0; }
function paintCode() {
  const base = qs.get('phones') || location.href, url = new URL('torch.html', base); url.searchParams.set('room', code); if (qs.has('local')) url.searchParams.set('local', '1');
  if (/^(localhost|127\.|\[::1\])/.test(url.hostname) && !qs.has('local')) { $('#how').textContent = 'Phones can\'t reach this address. Open the game with "Play Night Heist" to let them join.'; $('#qr').hidden = true; return; }
  const q = qrcode(0, 'M'); q.addData(url.href); q.make(); const n = q.getModuleCount(), c = $('#qr'), g = c.getContext('2d'), z = 8; c.width = c.height = (n + 6) * z; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#0b0d14'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 3) * z, (y + 3) * z, z, z);
  $('#code').innerHTML = `Room <b>${code}</b>`; $('#code').dataset.url = url.href;
}

/* ---------- actors: a raccoon, its cage and its "!" are made once and reused ---------- */
const bang = picture(128, 192, (g, w, h) => { g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#1a0f04'; g.fillStyle = '#ffd23f'; for (const f of ['stroke', 'fill']) { g.beginPath(); g.moveTo(40, 24); g.lineTo(88, 24); g.lineTo(76, 116); g.lineTo(52, 116); g.closePath(); g[f](); g.beginPath(); g.arc(64, 156, 17, 0, 7); g[f](); } });
function makeCage() {
  const p = [put(new T.TorusGeometry(.68, .045, 8, 40), { at: [0, .05, 0], turn: [PI / 2, 0, 0] }), put(new T.TorusGeometry(.68, .035, 8, 40), { at: [0, 1.5, 0], turn: [PI / 2, 0, 0] }), rod(.02, .02, 10, { at: [0, 7.3, 0] }, 6), put(new T.TorusGeometry(.11, .03, 8, 20), { at: [0, 2.24, 0] }), rod(.67, .67, .03, { at: [0, .02, 0] }, 32)];
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI, c = Math.cos(a) * .68, s = Math.sin(a) * .68; p.push(rod(.022, .022, 1.5, { at: [c, .78, s] }, 8), tube([[c, 1.5, s], [c * .86, 1.82, s * .86], [c * .45, 2.06, s * .45], [0, 2.14, 0]], .02, {}, 10, 6)); }
  return mesh(p, museum.m.brass);
}
const actors = Array.from({ length: 9 }, () => {
  const a = makeRaccoon(), mark = new T.Sprite(new T.SpriteMaterial({ map: bang, depthTest: false, transparent: true })), cage = makeCage();
  mark.layers.set(1); mark.scale.set(0, 0, 1); a.root.visible = cage.visible = mark.visible = false; stage.scene.add(a.root, cage, mark); return Object.assign(a, { mark, cage, id: 0, pop: 0, foot: 0, blink: 0 });
});
const actor = id => actors.find(a => a.id === id);
const loot = museum.loot.map(l => ({ ...l, carrier: null, fly: 1, from: new T.Vector3(), size: l.art === undefined ? .82 : .5 }));
const items = $('#loot'); TREASURES.forEach(t => { const li = document.createElement('li'); li.innerHTML = ICONS[t.id] || ICONS.art; li.title = t.name; items.append(li); });

const say = (() => { let off; return (text, bad = false, long = 2.4) => { const p = $('#say'); p.textContent = text; p.className = bad ? 'on bad' : 'on'; clearTimeout(off); off = setTimeout(() => p.className = '', long * 1000); }; })();
function mark(x, y, z, text, color) { const [u, v] = stage.project(x, y, z), b = document.createElement('b'); b.textContent = text; b.style.cssText = `left:${Math.max(.08, Math.min(.92, u)) * 100}%;top:${Math.max(.2, v) * 100}%;--c:${color}`; $('#marks').append(b); setTimeout(() => b.remove(), 1500); }
const tell = (i, m) => { const s = seats[i]; if (s?.here && !s.mouse) net.send(s.pid, m); };

/* ---------- phases ---------- */
function setPhase(p) { phase = document.body.dataset.phase = p; seats.forEach((s, i) => tell(i, { t: 'phase', p })); }
function clearHall() { actors.forEach(a => { a.id = 0; a.root.visible = a.cage.visible = a.mark.visible = false; }); loot.forEach(l => { l.carrier = null; stage.scene.attach(l.group); l.group.visible = true; l.group.position.copy(l.home); l.group.rotation.set(0, 0, 0); l.group.scale.setScalar(1); l.fly = 1; }); }
function practice() { clearHall(); night = new Night({ guards: 1, length: 1e9 }); }
function lobby() { setPhase('lobby'); $('#morning').hidden = true; stage.state.wantLights = 0; sound.music(true, .3); practice(); }
function start() {
  if (!crew().some(s => !s.mouse || torches[seats.indexOf(s)].on)) return say('Turn on a torch first');
  if (document.activeElement) document.activeElement.blur(); sound.wake(); clearHall(); $('#morning').hidden = true; over = 0; lastTick = 0; stage.state.wantLights = 0; night = new Night({ guards: Math.max(1, crew().length) }); setPhase('night'); sfx.lights(); sound.tension(0); sound.music(true, .5); say('Something is moving in the dark…', false, 3.2);
}
function finish(e) {
  setPhase('morning'); over = .001; stage.state.wantLights = 1; stage.state.alarm = 0; sfx.lights(); sound.tension(0); sound.music(false); seats.forEach((s, i) => tell(i, { t: 'lit', v: 0 }));
  $('#say').className = ''; const all = e.safe === TREASURES.length, sum = e.catches.reduce((a, b) => a + b, 0), box = $('#morning'), rank = seats.map((s, i) => ({ s, i, n: e.catches[i] })).filter(r => r.s).sort((a, b) => b.n - a.n);
  box.querySelector('h1').textContent = all ? 'Not one thing missing!' : e.safe >= 6 ? 'The museum is safe' : e.safe >= 3 ? 'They got away with a few' : e.safe ? 'The raccoons did well' : 'They took everything';
  box.querySelector('p').textContent = `${e.safe} of ${TREASURES.length} treasures safe, ${sum} raccoon${sum === 1 ? '' : 's'} caught.`;
  box.querySelector('ol').innerHTML = rank.map(r => `<li style="--c:${COLORS[r.i].c}"><i></i>${r.s.mouse ? 'Your torch' : COLORS[r.i].name}<b>${r.n}</b></li>`).join('');
  setTimeout(() => { if (phase === 'morning') { box.hidden = false; sfx.bravo(e.safe >= 5); } }, 2300);
}
function happen(e) {
  const r = e.r, pan = r ? Math.max(-1, Math.min(1, r.x / 9)) : 0, a = r && actor(r.id);
  if (e.kind === 'spotted') { if (a) a.pop = 1; sfx.squeak(pan); }
  else if (e.kind === 'take') { const l = loot[e.loot]; if (a) { l.carrier = a; a.hold.add(l.group); } sfx.lift(pan); if (phase === 'night') { items.children[e.loot].className = 'carried'; stage.state.alarm = 1; sfx.alarm(); say(`${l.name} is on the move!`, true); } }
  else if (e.kind === 'saved') { home(loot[e.loot]); if (phase === 'night') { sfx.saved(); say(`${loot[e.loot].name} is safe`); } }
  else if (e.kind === 'stolen') { const l = loot[e.loot]; l.group.visible = false; if (phase === 'night') { items.children[e.loot].className = 'gone'; say(`${l.name} is gone`, true); sfx.bravo(false); } else setTimeout(() => { if (phase === 'lobby' && night.loot[e.loot].where === 'gone') { night.loot[e.loot].where = 'home'; l.group.visible = true; home(l, true); } }, 2500); }
  else if (e.kind === 'caught') { sfx.drop(pan); const n = night.catches[e.who]; mark(r.x, 1.9, r.z, ['Gotcha!', 'Busted!', 'Caught!', 'Nice light!'][n % 4], COLORS[e.who].c); if (phase === 'night') tell(e.who, { t: 'got', n }); else tell(e.who, { t: 'lit', v: 0 }); if (a) a.clang = false; }
  else if (e.kind === 'end') finish(e);
}
function home(l, now) { stage.scene.attach(l.group); l.carrier = null; l.from.copy(l.group.position); l.fly = now ? 1 : 0; if (now) { l.group.position.copy(l.home); l.group.rotation.set(0, 0, 0); l.group.scale.setScalar(1); } const i = loot.indexOf(l); if (phase !== 'lobby') items.children[i].className = ''; }

/* ---------- one frame ---------- */
const eye = new T.Vector3();
function show(dt, time) {
  let prize = null;
  for (const r of night.raccoons) { if (!actor(r.id)) { const a = actors.find(a => !a.id); if (a) { a.id = r.id; a.root.visible = true; a.clang = a.lifted = false; a.foot = a.pop = 0; } } }
  for (const a of actors) {
    if (!a.id) continue; const r = night.raccoons.find(r => r.id === a.id);
    if (!r) { a.id = 0; a.root.visible = a.cage.visible = a.mark.visible = false; continue; }
    const pan = Math.max(-1, Math.min(1, r.x / 9)); let y = 0;
    if (r.state === 'caught') { // down comes the cage, up go both
      const t = r.timer; if (!prize || t < prize.timer) prize = r; a.cage.visible = true; const fall = Math.min(1, t / .36); let cy = 9 * (1 - fall * fall); if (fall === 1) cy = Math.abs(Math.sin((t - .36) * 15)) * .16 * Math.exp(-(t - .36) * 7);
      if (fall === 1 && !a.clang) { a.clang = true; sfx.cage(pan); stage.state.shake = 1; } if (t > 1.9) { if (!a.lifted) { a.lifted = true; sfx.hoist(pan); } y = cy = (t - 1.9) ** 2 * 4.6; }
      a.cage.position.set(r.x, cy, r.z); a.cage.rotation.y = y * .12; r.heading += (Math.atan2(-r.x, 16 - r.z) - r.heading) * Math.min(1, dt * 5);
    } else a.cage.visible = false;
    a.root.position.set(r.x, y, r.z); a.root.rotation.y = r.heading; poseRaccoon(a, { state: r.state, speed: r.speed, carry: r.carry >= 0 }, dt, time);
    a.pop = Math.max(0, a.pop - dt * 1.15); const k = a.pop > 0 ? Math.min(1, (1 - a.pop) * 9) * (1 + .35 * Math.exp(-(1 - a.pop) * 9)) * Math.min(1, a.pop * 6) : 0; a.mark.visible = k > .01; a.mark.scale.set(.5 * k, .75 * k, 1); a.mark.position.set(r.x, 2.15 + (r.carry >= 0 ? .75 : 0), r.z);
    // eyes in the dark
    eye.set(stage.camera.position.x - r.x, 0, stage.camera.position.z - r.z).normalize(); const facing = Math.max(0, Math.sin(r.heading) * eye.x + Math.cos(r.heading) * eye.z); a.blink -= dt; if (a.blink < -.13) a.blink = 1.4 + Math.random() * 3; let near = 0; for (const t of torches) if (t.lit > .1) near = Math.max(near, 1 - Math.hypot(t.hit.x - r.x, (t.hit.z - r.z) * .6) / 6);
    const s = a.blink < 0 || stage.state.lights > .5 || r.light > .05 || r.state === 'caught' ? 0 : facing ** 2 * (.32 + 1.5 * Math.max(0, near)); a.shine.color.setRGB(s * .72, s * 1.05, s * .5);
    if (r.speed > .3) { a.foot += dt * (r.speed > 2.4 ? 11 : 5.4); if (a.foot > 1) { a.foot %= 1; if (Math.abs(r.x) < 10.5) sfx.step(pan, r.speed > 2.4); } }
  }
  const s = stage.star, glow = prize && prize.timer > .3 ? 13 * Math.min(1, (prize.timer - .3) * 7) * Math.min(1, Math.max(0, 2.9 - prize.timer) * 2) * (1 - stage.state.lights) : 0; s.intensity = glow; if (glow) s.position.set(prize.x + .5, 2.5, prize.z + 1.5);
  for (const l of loot) {
    if (l.carrier) { const big = l.art !== undefined, k = 1 - Math.exp(-dt * 10); l.group.position.lerp(eye.set(0, big ? 1.95 : 1.62, big ? .12 : .1), k); l.group.scale.lerp(eye.setScalar(l.size), k); const want = big ? Math.atan2(Math.sin(-l.carrier.root.rotation.y), Math.cos(-l.carrier.root.rotation.y)) * .86 : 0; l.group.rotation.set(big ? -.08 : 0, want, Math.sin(time * 9) * .05); } // pictures are held up facing the room
    else if (l.fly < 1) { l.fly = Math.min(1, l.fly + dt * 1.25); const k = 1 - (1 - l.fly) ** 3; l.group.position.lerpVectors(l.from, l.home, k); l.group.position.y += Math.sin(l.fly * PI) * 1.4; l.group.rotation.set(0, (1 - k) * PI * 4, 0); l.group.scale.setScalar(l.size + (1 - l.size) * k); }
  }
}
let last = 0, idle = 0, litAt = 0;
function step(dt, time) {
  // nobody here yet: two lonely beams wander about
  const wander = !torches.some((t, i) => t.on && seats[i]); if (wander !== !!idle) { idle = wander ? 1 : 0; if (!wander) for (const t of torches) if (t.ghost) { t.ghost = t.on = false; } }
  if (wander && phase === 'lobby') { [7, 6].forEach((i, n) => { const t = torches[i]; if (!t.on) { t.on = t.ghost = true; t.tint.set(n ? '#ffcf7a' : '#8fc4ff'); t.home.set(n ? 5 : -5, 1.35, 12.6); t.from.copy(t.home); } t.tx = Math.sin(time * (.23 + n * .06) + n * 2) * .72; t.ty = Math.sin(time * (.31 - n * .05) + n) * .3 - (n ? .12 : -.06); t.wantFocus = 0; }); }
  const beams = torches.map(t => ({ on: t.on && !t.ghost && t.power > .6, pos: t.lamp.position.toArray(), dir: t.dir.toArray(), cos: Math.cos(t.angle * .94), focus: t.focus }));
  if (phase === 'morning') { over += dt; night.dawn(dt); } else night.step(dt, beams);
  for (const e of night.events.splice(0)) happen(e);
  show(dt, time); stage.update(dt, time);
  if (time - litAt > .1) { litAt = time; seats.forEach((s, i) => { if (!s?.here || s.mouse) return; const v = +Math.max(0, ...night.raccoons.filter(r => r.on?.includes(i) && r.state !== 'caught').map(r => r.light)).toFixed(2); if (v !== s.lit) { s.lit = v; tell(i, { t: 'lit', v }); } }); }
  if (phase === 'night') { const n = Math.ceil(night.left); if (n !== clock) { clock = n; $('#clock').textContent = `${n / 60 | 0}:${String(n % 60).padStart(2, '0')}`; $('#clock').className = n <= 10 ? 'late' : ''; if (n === 20) { sound.tension(1); say('Almost morning. Hold on!'); } if (n <= 5 && n > 0) sfx.tick(n === 1); } }
  const who = phase === 'morning' ? -1 : seats.findIndex(s => s?.here && s.aiming), aimAt = $('#target'); aimAt.hidden = who < 0; if (who >= 0) { aimAt.style.setProperty('--c', COLORS[who].c); aimAt.lastElementChild.textContent = `${COLORS[who].name}: point here, then tap`; }
}
let hold = false; function frame(ms) { requestAnimationFrame(frame); if (hold) return; const time = ms / 1000, dt = Math.min(.05, time - last || .016), real = time - last; last = time; step(dt, time); stage.draw(real); }

/* ---------- buttons ---------- */
const soundIcon = () => { $('#sound').innerHTML = `<svg viewBox="0 0 24 24">${SPEAKER[+sound.isMuted()]}</svg>`; }; soundIcon();
$('#go').onclick = start; $('#again').onclick = start; $('#back').onclick = lobby; $('#sound').onclick = () => { sound.wake(); sound.mute(!sound.isMuted()); soundIcon(); };
$('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
addEventListener('pointerdown', () => { sound.wake(); if (phase === 'lobby') sound.music(true, .3); }, { once: true });
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey || e.target.closest?.('button')) return; if ((e.key === ' ' || e.key === 'Enter') && (phase === 'lobby' || (phase === 'morning' && over > 2.5))) { e.preventDefault(); start(); } else if (e.key === 'f') $('#full').click(); else if (e.key === 'm') $('#sound').click(); else if (e.key === 'Escape' && phase === 'night') lobby(); });
keepAwake(); practice(); paintCrew();
actors.forEach(a => { a.root.visible = a.cage.visible = a.mark.visible = true; }); stage.update(.016, 0); stage.compile(); stage.draw(0); actors.forEach(a => { a.root.visible = a.cage.visible = a.mark.visible = false; }); // warm everything up so nothing stutters later
requestAnimationFrame(frame);
window.__heist = { stage, seats, torches, actors, loot, code, start, lobby, step, get night() { return night; }, get phase() { return phase; }, set hold(v) { hold = v; } };
