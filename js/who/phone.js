// The phone: point at a friend in secret, then throw tomatoes at whoever got the most fingers.
import { cleanCode, uid, keepAwake } from '../net.js';
import { keepLinked } from '../link.js';
import { cleanName } from './rules.js';
import { wake, sfx } from './sound.js';
import { crop, pack, post, okPhoto, look, shut } from './photo.js';
const $ = s => document.querySelector(s), room = cleanCode(new URLSearchParams(location.search).get('room')), store = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch {} } };
let pid = store.get('who-pid'); if (!pid) store.set('who-pid', pid = uid());
let net = null, linked = false, dead = null, joined = false, name = store.get('who-name') || '', st = null, endsAt = 0, choice = null, round = '', armed = null;
const buzz = p => { try { navigator.vibrate?.(p); } catch {} }, send = m => { net?.send(m); }, host = (what, more) => send({ t: 'host', do: what, ...more });

function connect() {
  if (!room) { dead = ['Scan the code on the TV', 'This page needs the code from the big screen.']; return render(); }
  net?.stop(); net = keepLinked({ room, pid, meta: () => ({ name }), down() { linked = false; render(); }, gone() { dead = ["Can't reach the big screen", 'Check that its page is open, then tap Try again.']; render(); }, msg(m) {
    if (m.t === 'full') { dead = ['This show is full', '16 people are playing already.']; net.stop(); net = null; return render(); } if (m.t === 'out') { dead = ['You’re out of the show', 'The host took you out. Tap Try again to come back.']; store.set('who-in', ''); net.stop(); net = null; return render(); } if (m.t === 'face') { if (Number.isInteger(m.c) && okPhoto(m.d)) { faces.set(m.c, m); mugs(); } return; } if (m.t !== 'st') return;
    const was = st; linked = true; st = m; endsAt = m.left === null ? 0 : performance.now() + m.left * 1000; const k = m.r ? `${m.r.kind}${m.r.q}` : ''; if (k !== round) { round = k; choice = null; } if (m.r?.pick !== null && m.r?.pick !== undefined) choice = m.r.pick;
    if (was?.phase !== m.phase) { if (m.phase === 'pick') buzz(40); if (m.phase === 'rest' && m.r.star) { buzz([200, 80, 200]); sfx.chosen(); } } render();
  } });
}

/* ---------- pieces ---------- */
const put = (e, t) => { if (e.textContent !== t) e.textContent = t; }, words = (h, p = '') => { put($('#title'), h); put($('#text'), p); $('#text').hidden = !p; }, faces = new Map(), real = c => { const v = st?.crew.find(p => p.c === c)?.v, f = faces.get(c); return v && f?.v === v ? f.d : null; }, dress = i => { const c = +i.dataset.c, d = real(c), u = d || `art/who/${c}.webp`; if (i.dataset.u !== u) { i.dataset.u = u; i.src = u; i.classList.toggle('real', !!d); } }, mugs = () => document.querySelectorAll('img[data-c]').forEach(dress);
const btn = (id, label, go, off) => { const b = $(id); b.hidden = !label; if (label) { put(b, label); b.onclick = () => { wake(); go(); }; } b.disabled = !!off; };
function el(tag, cls, text, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; e.append(...kids); return e; }
let key = '', follow = null; function pad(k, cls, build) { const b = $('#pad'); if (key !== k) { key = k; follow = null; b.className = cls; b.replaceChildren(...build()); } follow?.(); } // built once, then only touched up, so a tap is never lost
const none = () => pad('', '', () => []), pic = c => { const i = el('img'); i.dataset.c = c; dress(i); i.alt = ''; i.draggable = false; return i; };
function pick(o) { if (choice === o) return; choice = o; send({ t: 'pick', o }); sfx.picked(2); buzz(15); render(); }
function choices() {
  const r = st.r, k = `${r.kind}|${r.q}|${r.opts}|${st.crew.map(p => p.name)}`; pad(k, r.kind === 'duel' ? 'two faces' : `names n${r.opts.length > 12 ? 3 : r.opts.length > 8 ? 2 : 1}`, () => {
    const l = r.opts.map(o => { const p = st.crew.find(q => q.c === o), b = el('button', '', null, pic(o), el('b', o === st.me || (p?.name || '').length < 8 ? '' : p.name.length > 8 ? 'long xl' : 'long', o === st.me ? 'Me' : p?.name || '?')); b.onclick = () => { wake(); pick(o); }; b.o = o; return b; }); follow = () => { for (const b of l) b.setAttribute('aria-pressed', String(b.o === choice)); }; return l; });
}
const toss = () => pad('throw', 'throw', () => [[0, 'Tomato'], [1, 'Rose']].map(([love, t]) => { const b = el('button', love ? 'rose' : 'tomato', t); b.onpointerdown = e => { e.preventDefault(); wake(); const now = performance.now(); if (now - (b.at || 0) < 190) return; b.at = now; send({ t: 'throw', love: !!love }); buzz(12); love ? sfx.rose() : sfx.whoosh(); b.animate?.([{ transform: 'translateY(-14px) rotate(-3deg)' }, { transform: 'none' }], 170); }; return b; }));

/* ---------- what this phone shows now ---------- */
function render() {
  document.body.dataset.step = dead ? 'dead' : !joined ? 'join' : !linked ? 'link' : st.phase; $('#form').hidden = joined || !!dead; btn('#main'); btn('#other'); const f = $('#face'), hosting = linked && !dead && st.boss; f.hidden = !(joined && st); if (joined && st) { f.dataset.c = st.me; mugs(); keepFace(); } put($('#who'), joined && st ? st.crew.find(p => p.c === st.me)?.name || name : ''); $('#host').hidden = !hosting; if (!hosting && $('#sheet').open) $('#sheet').close(); if ($('#sheet').open) sheet();
  if (dead) { none(); words(...dead); return btn('#main', 'Try again', () => location.reload()); } if (!joined) return none(); if (!linked) { none(); return words(st ? 'Getting you back in…' : 'Finding the show…', 'Keep this page open.'); }
  const p = st.phase, r = st.r;
  if (st.hold) { none(); words('Paused', `${st.host} will carry on in a moment.`); if (hosting) btn('#main', 'Carry on', () => host('hold')); return; }
  if (p === 'lobby') { pad(`me${st.me}`, 'you', () => { const b = el('button', 'quiet'); b.onclick = pose; follow = () => put(b, real(st.me) || mine ? 'Take it again' : 'Use my real face'); return [pic(st.me), b]; }); words(real(st.me) ? 'Looking good' : 'This is you', hosting ? 'You’re also the host. Start when everybody is here.' : `${st.host} starts the show.`); if (hosting) btn('#main', st.enough ? 'Start the show' : 'Waiting for 3 people', () => host('go'), !st.enough); return; }
  if (p === 'how') { none(); words('Look up!', 'The TV explains the game in 20 seconds.'); if (hosting) btn('#main', 'We know, start', () => host('go')); return; }
  if (p === 'ask' || p === 'pick') { choices(); words(r.q, choice !== null ? 'Picked. You can still change it.' : r.kind === 'duel' ? 'Who will the room pick?' : 'Who will most people point at?'); if (hosting) btn('#other', 'Skip this question', () => host('skip')); return; }
  if (p === 'reveal') { none(); return words('Look up!', 'The fingers are coming out.'); }
  if (p === 'rest') { r.win.length && !r.star ? toss() : none(); words(r.star ? `“${r.title}”` : r.win.length ? `${r.win.join(' and ')}!` : 'Nobody agrees', r.star ? 'The room has spoken. Stand there and take it.' : !r.win.length ? 'You know each other so well.' : r.ok ? 'You called it. Throw something!' : 'Throw something!'); if (hosting) btn('#main', 'Next question', () => host('go')); return; }
  if (p === 'over') { if (!st.crowned) { none(); return words('Look up!', 'Somebody is about to be famous.'); } st.star || !st.win.length ? none() : toss(); words(st.star ? 'You’re the most wanted!' : st.win.length ? `Get ${st.win.join(' and ')}!` : 'Everybody behaved', st.star ? st.fate ? `Your punishment: ${st.fate}` : `${st.fingers} fingers. Impressive.` : `${st.fingers} ${st.fingers === 1 ? 'finger' : 'fingers'} pointed at you tonight.`); if (hosting) { btn('#main', 'Play again', () => host('go')); btn('#other', 'Change the setup', () => host('end')); } }
}

/* ---------- the selfie ---------- */
let mine = null, sent = 0, shot = null; const cam = $('#cam'), eye = $('#eye');
function keepFace() { if (mine && linked && !st.crew.find(p => p.c === st.me)?.v && performance.now() - sent > 5000) { sent = performance.now(); post(send, mine); } } // the TV page was loaded again and has forgotten it
function frame(c) { shot = c; $('#still').hidden = !c; eye.hidden = !!c; if (c) $('#still').src = c.toDataURL('image/jpeg', .9); put($('#snap'), c ? 'Use it' : 'Take it'); put($('#nope'), c ? 'Again' : 'Cancel'); $('#snap').disabled = false; put($('#say'), c ? 'That’s going on the TV.' : 'Fill the oval. A silly face works best.'); }
async function pose() { wake(); frame(null); $('#snap').disabled = true; if (!cam.open) cam.showModal(); const ok = await look(eye); if (ok === null || !cam.open) return; if (ok) { $('#snap').disabled = false; return; } put($('#say'), 'The camera is blocked here. Take the photo with the camera app instead.'); put($('#snap'), 'Open the camera app'); $('#snap').disabled = false; eye.hidden = true; }
$('#snap').onclick = () => { wake(); if (shot) { mine = pack(shot); sent = performance.now(); post(send, mine); sfx.good(); buzz(20); cam.close(); return; } if (eye.hidden) return $('#file').click(); if (!eye.videoWidth) return; sfx.tap(); const c = crop(eye, eye.videoWidth, eye.videoHeight); shut(); frame(c); };
$('#nope').onclick = () => { if (shot) pose(); else cam.close(); }; cam.onclose = () => { shut(); eye.srcObject = null; render(); };
$('#file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const u = URL.createObjectURL(f); try { const i = new Image(); i.src = u; await i.decode(); if (!cam.open) cam.showModal(); frame(crop(i, i.naturalWidth, i.naturalHeight)); } catch { put($('#say'), 'That picture did not work. Try another one.'); } finally { URL.revokeObjectURL(u); } };
document.addEventListener('visibilitychange', () => { if (document.hidden && cam.open && !shot && !eye.hidden) cam.close(); }); $('#face').onclick = () => { if (joined && linked) pose(); };

/* ---------- the host's drawer ---------- */
function sheet() {
  const t = $('#tools'), k = JSON.stringify([st.phase === 'lobby', st.set, st.hold, st.crew, armed]); if (t.dataset.k === k) return; t.dataset.k = k; const b = (label, go, on) => { const e = el('button', 'opt', label); if (on !== undefined) e.setAttribute('aria-pressed', String(!!on)); e.type = 'button'; e.onclick = () => { wake(); go(); }; return e; }, sure = (id, label, go) => b(armed === id ? 'Sure?' : label, () => { if (armed === id) { armed = null; go(); } else { armed = id; sheet(); setTimeout(() => { if (armed === id) { armed = null; if ($('#sheet').open) sheet(); } }, 3000); } });
  t.replaceChildren(...(st.phase === 'lobby' ? [el('div', 'pick', null, el('b', '', 'Length'), ...[['short', '5'], ['normal', '8'], ['long', '12']].map(([v, l]) => b(l, () => host('set', { k: 'length', v }), st.set.length === v))), el('div', 'pick', null, el('b', '', 'Cheeky questions'), b('Off', () => host('set', { k: 'bold', v: false }), !st.set.bold), b('On', () => host('set', { k: 'bold', v: true }), st.set.bold))] : [el('div', 'pick', null, b(st.hold ? 'Carry on' : 'Pause', () => { host('hold'); $('#sheet').close(); }), sure('end', 'End the show', () => { host('end'); $('#sheet').close(); }))]));
  $('#folk').replaceChildren(...st.crew.filter(p => p.c !== st.me).map(p => el('li', '', null, pic(p.c), el('b', '', p.name), sure(`g${p.c}`, 'Make host', () => host('give', { c: p.c })), sure(`o${p.c}`, 'Take out', () => host('out', { c: p.c })))));
}
$('#host').onclick = () => { wake(); armed = null; $('#tools').dataset.k = ''; sheet(); $('#sheet').showModal(); }; $('#shut').onclick = () => $('#sheet').close(); $('#sheet').onclick = e => { if (e.target === $('#sheet')) $('#sheet').close(); };
addEventListener('contextmenu', e => e.preventDefault());
$('#name').value = name; $('#form').onsubmit = e => { e.preventDefault(); wake(); name = cleanName($('#name').value); if (!name) { $('#name').focus(); return words('What should we call you?', 'Your name goes on the big screen.'); } store.set('who-name', name); store.set('who-in', room); keepAwake(); document.activeElement?.blur(); joined = true; connect(); render(); };
setInterval(() => { const s = linked && endsAt && !st.hold ? Math.max(0, Math.ceil((endsAt - performance.now()) / 1000)) : 0; put($('#time'), s ? `${s}s` : ''); $('#time').classList.toggle('late', s <= 5); }, 200);
if (room && name && store.get('who-in') === room) { joined = true; keepAwake(); connect(); } // the page was loaded again: straight back in
render(); if (!room) connect(); if (new URLSearchParams(location.search).has('local')) window.__point = { get st() { return st; }, send, get choice() { return choice; } };
