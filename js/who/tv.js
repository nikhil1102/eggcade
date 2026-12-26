// The big screen: seats the friends, asks, points, and lets everybody throw things.
import { keepAwake } from '../net.js';
import { keepBeating } from '../link.js';
import { door } from './door.js';
import { loaded, tooSlow } from '../screen.js';
import { createStage, DYES } from './stage.js';
import { Game, LEAST, MOST, TIME, LENGTHS, cleanName, mixed } from './rules.js';
import { LINES, FATE } from './questions.js';
import * as sound from './sound.js';
import { Tray, open, pack, thumb } from './photo.js';
const { sfx } = sound, $ = s => document.querySelector(s), put = (e, t) => { if (e.textContent !== t) e.textContent = t; }, any = l => l[Math.random() * l.length | 0], list = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`;
let st; try { st = createStage($('#view')); } catch (e) { console.error(e); $('#sorry').hidden = false; throw e; }
const { code, net } = door, S = st.S, seats = Array(MOST).fill(null), photos = Array(MOST).fill(null), set = { length: 'normal', bold: false }, used = new Set();
let game = null, phase = 'lobby', cues = [], clock = 0, lead = null, hold = false, second = -1, how = -1, met = false, tally = null, crowned = 0, fate = '', aka = '';
const here = () => seats.map((s, i) => s?.here ? i : -1).filter(i => i >= 0), seatOf = pid => seats.findIndex(s => s?.pid === pid), nameOf = i => seats[i]?.name || '', boss = () => seats[lead]?.here ? lead : here()[0] ?? null, fill = (t, i) => t.replaceAll('{a}', nameOf(i));

/* ---------- people ---------- */
net.on('ready', () => { document.body.dataset.net = 'on'; });
net.on('error', () => { if (document.body.dataset.net !== 'on') $('#hint').textContent = 'Looking for the internet. Phones can join once it is back.'; });
const small = () => { const n = t => here().filter(i => seats[i].side === t).length; return n(1) < n(0) ? 1 : 0; }; // the emptier half of the stage
net.on('join', (pid, meta) => {
  let i = seatOf(pid); if (i < 0) { i = seats.findIndex(s => !s); if (i < 0) i = seats.findIndex((s, k) => !s.here && !game?.seats.has(k)); if (i < 0) return net.send(pid, { t: 'full' }); seats[i] = { pid, side: small() }; }
  const s = seats[i]; let n = cleanName(meta?.name) || `Guest ${i + 1}`; for (let k = 2; seats.some((o, j) => o && j !== i && o.name === n); k++) n = `${cleanName(meta?.name).slice(0, 8)} ${k}`; Object.assign(s, { name: n, here: true }); lead ??= i;
  if (game) game.seats.has(i) ? game.back(i) : game.add(i); settle(); tellAll(); photos.forEach((p, c) => { if (p) net.send(pid, { t: 'face', c, v: p.v, d: p.d }); });
});
let shots = 0;
async function pose(i, m) { // a selfie arrives in slices. It lives in this page only, as long as its owner has the seat
  const s = seats[i], pid = s.pid; if (m.n === 0) { photos[i] = null; st.wear(i, null); return tellAll(); } const d = (s.tray ||= new Tray()).take(m); if (!d || shots > 400) return; const v = ++shots; s.shot = v;
  let c; try { c = await open(d); } catch { return; } if (seats[i]?.pid !== pid || s.shot !== v) return; const p = photos[i] = { pid, v, d: thumb(c), big: pack(c) }; st.wear(i, c); sfx.pop(5); net.broadcast({ t: 'face', c: i, v, d: p.d }); tellAll();
}
function gone(i) { if (i < 0 || !seats[i]) return; seats[i].here = false; if (game) game.leave(i); else { seats[i] = null; if (lead === i) lead = here()[0] ?? null; } settle(); tellAll(); }
net.on('leave', pid => gone(seatOf(pid)));
net.on('msg', (pid, m) => {
  const i = seatOf(pid), s = seats[i]; if (!s || !m || typeof m !== 'object') return;
  if (m.t === 'pic') pose(i, m);
  else if (m.t === 'pick' && game && !hold) { const n = game.round?.picks.size; if (game.pick(i, m.o)) { if (game.round.picks.size > n) sfx.picked(n); st.dolls[i].vy = Math.max(st.dolls[i].vy, 1.8); tell(i); paint(); } }
  else if (m.t === 'throw' && game && !hold) { const now = performance.now(); if (now - (s.threw || 0) < 180 || !game.throw(i) || (phase === 'over' && !crowned)) return; s.threw = now; st.toss(any(game.target), !!m.love); }
  else if (m.t === 'host' && i === boss()) command(m);
});
function command(m) { // only the host's phone, or somebody at this screen
  if (m.do === 'go') advance(); else if (m.do === 'set' && !game) { if (m.k === 'length' && Object.hasOwn(LENGTHS, m.v)) set.length = m.v; else if (m.k === 'bold') set.bold = !!m.v; else return; sfx.tap(); }
  else if (m.do === 'skip' && game?.skip()) pump(); else if (m.do === 'hold' && game) { hold = !hold; if (hold) sound.drum(false); } else if (m.do === 'end' && game) return lobby(); else if (m.do === 'give' && seats[m.c]?.here) lead = m.c;
  else if (m.do === 'out' && seats[m.c] && m.c !== boss()) { const pid = seats[m.c].pid; net.send(pid, { t: 'out' }); gone(m.c); if (seats[m.c]) seats[m.c].pid = null; setTimeout(() => net.drop(pid), 300); return; } else return; tellAll();
}
function advance() { if (hold) { hold = false; return tellAll(); } if (!game || phase === 'over') return start(); if (how >= 0) return begin(); if (game.carryOn()) pump(); }
function tell(i) {
  const s = seats[i]; if (!s?.here) return; const g = game, r = g?.round, inIt = ['ask', 'pick', 'reveal', 'rest'].includes(phase), done = phase === 'rest', m = { t: 'st', me: i, phase: how >= 0 ? 'how' : phase, boss: i === boss(), host: nameOf(boss()), hold, left: g && phase === 'pick' ? Math.max(0, g.left) : null, crew: here().map(c => ({ c, name: nameOf(c), v: photos[c]?.v || 0 })) };
  if (!g) Object.assign(m, { set, enough: here().length >= LEAST }); if (r && inIt) { m.r = { kind: r.kind, q: r.text, opts: r.options, pick: r.picks.get(i) ?? null }; if (done) Object.assign(m.r, { star: r.winners.includes(i), title: r.title, win: r.winners.map(nameOf), ok: r.right.length ? r.right.includes(r.picks.get(i)) : null }); }
  if (phase === 'over') Object.assign(m, { crowned: crowned > 0, fate: crowned > 1 ? fate : '', win: crowned ? g.wanted.l.map(nameOf) : [], star: crowned > 0 && g.wanted.l.includes(i), titles: g.stats.get(i)?.titles || [], fingers: g.stats.get(i)?.fingers || 0 }); net.send(s.pid, m);
}
function tellAll() { seats.forEach((_, i) => tell(i)); paint(); }
function settle() { // who stands where. Two groups that face the middle
  photos.forEach((p, i) => { if (p && p.pid !== seats[i]?.pid) { photos[i] = null; st.wear(i, null); } });
  st.seat([0, 1].map(t => seats.map((s, i) => s && s.side === t && (s.here || game?.seats.has(i)) && s.pid ? i : -1).filter(i => i >= 0)));
}
S.onLand = i => sfx.land(i);

/* ---------- the show ---------- */
const cue = (at, f) => { cues.push({ at: clock + at, f }); cues.sort((a, b) => a.at - b.at); };
function start() {
  const l = here(); if (l.length < LEAST) return; sound.wake(); seats.forEach((s, i) => { if (s && (!s.here || !s.pid)) seats[i] = null; }); l.forEach((i, k) => { seats[i].side = k % 2; });
  st.dolls.forEach(st.wash); game = new Game(l, { ...set, used }); crowned = 0; settle(); cues = []; met ? begin() : lesson();
}
function lesson() { // half a minute that replaces a page of rules
  met = true; how = 0; phase = 'how'; tellAll(); const l = here(), a = any(l), b = any(l.filter(i => i !== a)), step = (at, n, f) => cue(at, () => { how = n; paint(); sfx.whoosh(); f?.(); });
  st.look(null); step(.1, 1, () => { S.wantClose = 0; }); step(4.4, 2, () => { S.wantDark = .75; S.focus = a; st.look(a, [a]); for (let k = 0; k < 4; k++) cue(.5 + k * .28, () => { st.point(a, k, 4); sfx.pop(k); }); cue(2, () => { st.point(b, 0, 1); sfx.pop(0); }); });
  step(9.4, 3, () => { st.drop([a]); }); step(14, 4, () => { st.drop(); st.bring([a]); S.wantClose = 1; S.wantDark = .3; for (let k = 0; k < 14; k++) cue(.8 + k * .2, () => st.toss(a, k % 5 === 4)); }); cue(18.6, begin);
}
function begin() { how = -1; cues = []; reset(); st.dolls.forEach(st.wash); game.start(); pump(); }
function lobby() { sound.drum(false); game = null; phase = 'lobby'; hold = false; how = -1; cues = []; reset(); seats.forEach((s, i) => { if (s && (!s.here || !s.pid)) seats[i] = null; }); if (!seats[lead]) lead = here()[0] ?? null; st.dolls.forEach(st.wash); settle(); tellAll(); }
function reset() { sound.drum(false); st.drop(); st.bring([]); st.mood('calm'); st.look(null); Object.assign(S, { wantDark: 0, wantClose: 0, focus: null, sweep: false, clap: 0 }); tally = null; }
function pump() { if (!game) return; let hit = false; while (game.events.length) { const e = game.events.shift(); phase = game.phase; if (e !== game.phase) continue; hit = true; cues = []; scenes[e]?.(); } if (hit) tellAll(); else paint(); }
let line = '', gags = [];
const joke = (l, i) => { const o = l.filter(x => !gags.includes(x)), q = any(o.length ? o : l); gags.push(q); if (gags.length > 12) gags.shift(); return fill(q, i); };
const scenes = {
  ask() { reset(); const r = game.round; sfx.ask(); if (r.kind === 'duel') { st.bring(r.options); S.wantDark = .25; st.mood('smug', r.options); } },
  reveal() {
    const r = game.round; S.wantDark = 1; S.sweep = true; sound.drum(true, 6); let t = 1; tally = new Map(); const end = f => { cue(t, () => { sound.drum(false); S.sweep = false; f(); tellAll(); }); };
    const hush = more => { cue(t + more, () => { game.revealed(); pump(); }); };
    const n = r.votes, top = r.top, l = [...n].filter(([, v]) => v), low = mixed(l.filter(([, v]) => v < top)).sort((a, b) => a[1] - b[1]), high = mixed(l.filter(([, v]) => v === top)); let k = 0; const poke = (i, j, m) => { const q = k++; cue(t, () => { st.point(i, j, m); tally.set(i, j + 1); sfx.pop(q); st.look(i, [i]); paint(); }); };
    for (const [i, v] of low) { for (let j = 0; j < v; j++) { poke(i, j, v); t += .26; } t += .22; } t += .3; for (let j = 0; j < top; j++) for (const [i] of high) { poke(i, j, top); t += j === top - 1 ? .5 : .32; } t += 1;
    if (!r.right.length) return end(() => { r.shown = true; line = joke(LINES.none); st.mood('calm'); st.look(null); S.wantDark = .3; cue(.9, () => st.drop()); sfx.crickets(); t = 0; hush(1.6); });
    end(() => { const w = r.winners; r.shown = true; st.drop(w); S.wantDark = .35; S.wantClose = 1; S.focus = w.length === 1 ? w[0] : null; st.look(null); st.look(w[0], w); line = w.length > 1 ? joke(LINES.tie) : r.unanimous ? joke(LINES.all) : r.self ? joke(LINES.self, w[0]) : r.second === r.top - 1 && r.kind === 'who' ? joke(LINES.close, w[0]) : joke(LINES.big, w[0]);
      if (r.kind === 'duel') { const o = r.options.filter(i => !w.includes(i)); st.mood('happy', w); st.mood('smug', o); sfx.rim(); cue(1, () => st.drop()); t = 0; return hush(1.8); } st.mood('shock', w); st.mood('happy', here().filter(i => !w.includes(i))); sfx.sting(); cue(.35, () => { st.drop(); st.bring(w); }); t = 0; hush(1.5); });
  },
  rest() { const w = game.round.winners; S.wantDark = .1; st.mood('sorry', w); st.mood('happy', here().filter(i => !w.includes(i))); if (w.length) sfx.aww(); }, // everybody laughs until the host has had enough
  over() { // the whole evening was a count of fingers
    reset(); crowned = 0; const { l } = game.wanted, names = [...new Set(l.flatMap(i => game.stats.get(i).titles))]; aka = mixed(names).slice(0, 3).map(t => `“${t}”`).join(', '); fate = any(FATE); S.wantDark = 1; S.sweep = true; sound.drum(true, 4);
    cue(3.6, () => { sound.drum(false); crowned = 1; S.sweep = false; S.wantDark = .12; S.wantClose = l.length ? 1 : 0; S.focus = l.length === 1 ? l[0] : null; st.bring(l); st.look(l[0], l); sfx.sting(); sfx.win(); S.clap = 5; st.mood('happy'); st.mood('shock', l); st.confetti(120); cue(1.5, () => st.confetti(80)); tellAll(); if (l.length) cue(3.4, () => { crowned = 2; sfx.stamp(); st.kick(st.dolls[l[0]], 0, 3); st.mood('hurt', l); st.confetti(60); for (let k = 0; k < 8; k++) cue(.4 + k * .16, () => st.toss(any(l), k % 3 === 2)); tellAll(); }); });
  },
};

/* ---------- words ---------- */
const HOW = ['', ['The TV asks a question', 'Like: who would bargain for 20 minutes to save 10 rupees?'], ['Secretly point at somebody', 'Tap a name on your phone. Nobody finds out it was you.'], ['Then the fingers come out', 'Whoever gets the most is stuck with it.'], ['Laugh, and throw tomatoes', 'At the end, the one with the most fingers gets a punishment.']];
const li = (html, ...kids) => { const e = document.createElement('li'); if (html) e.className = html; e.append(...kids); return e; }, tag = (t, x, c) => { const e = document.createElement(t); e.textContent = x; if (c) e.className = c; return e; };
const count = r => r.winners.length > 1 ? `${r.top} ${r.top === 1 ? 'finger' : 'fingers'} each` : r.top === r.picks.size ? `All ${r.top} fingers` : `${r.top} of ${r.picks.size} fingers`;
let painted = '';
function wanted() { // the last picture of the evening
  const on = phase === 'over' && crowned > 0 && game.wanted.l.length > 0; $('#board').hidden = on; $('#poster').hidden = !on; if (!on) return; const { n, l } = game.wanted, k = JSON.stringify([l, l.map(i => photos[i]?.v), n, aka, crowned > 1 && fate, l.map(nameOf)]); if ($('#poster').dataset.k === k) return; $('#poster').dataset.k = k;
  const [, , mugs, name, count, also, box] = $('#poster').children; mugs.replaceChildren(...l.map(i => { const e = new Image(); e.src = photos[i]?.big || `art/who/${i}.webp`; e.alt = ''; if (photos[i]) e.className = 'real'; return e; })); put(name, list(l.map(nameOf))); name.className = name.textContent.length > 12 ? 'long' : ''; put(count, `${n} ${n === 1 ? 'finger' : 'fingers'} pointed their way`); put(also, aka ? `Also known as ${aka}` : ''); also.hidden = !aka; box.hidden = crowned < 2; put(box.lastElementChild, fate);
}
function paint() {
  wanted();
  const g = game, r = g?.round, n = here().length, bossy = nameOf(boss()); document.body.dataset.phase = phase; document.body.classList.toggle('near', S.wantClose > .9); $('#lobby').hidden = !!g; $('#card').hidden = !g; $('#held').hidden = !hold; $('#go').disabled = n < LEAST; if (document.body.dataset.net === 'on' || n) if (!$('#qr').hidden) put($('#hint'), n < LEAST ? `Scan to join. ${n ? `${LEAST - n} more to start.` : 'You need at least 3 people.'}` : `${n} people in. ${bossy} can start the show.`);
  const nx = $('#next'); nx.hidden = !g || phase === 'reveal'; put(nx, hold ? 'Carry on' : how >= 0 ? 'Got it' : phase === 'over' ? 'Play again' : phase === 'rest' ? 'Next' : 'Hurry up'); marks(); if (!g) return;
  let s = '', h = '', p = '', items = []; const w = r?.winners?.map(nameOf) || []; const best = r && g.at === g.kinds.length ? 'Last question' : `Question ${g.at} of ${g.kinds.length}`;
  if (how >= 0) { [h, p] = HOW[how] || HOW[1]; s = `How it works, ${Math.max(1, how)} of 4`; }
  else if (['ask', 'pick'].includes(phase)) { s = best; h = r.text; p = r.kind === 'who' ? 'Point at the one everybody else will point at.' : `${nameOf(r.options[0])} or ${nameOf(r.options[1])}? Go with the room.`; }
  else if (phase === 'reveal') { s = best; if (!r.shown) { h = r.text; p = 'The fingers are out…'; } else if (!r.right.length) { h = 'Nobody agrees'; p = line; } else { s = count(r); h = list(w); p = line; if (r.title) items = [li('title', tag('b', r.title))]; } }
  else if (phase === 'rest') { s = w.length ? count(r) : best; h = w.length ? list(w) : 'Nobody agrees'; p = line; if (w.length) items = [li('title', tag('b', r.title))]; }
  else if (phase === 'over') { if (!crowned) { s = `${g.kinds.length} questions later`; h = 'And tonight’s most wanted is…'; } else { s = 'Tonight’s most wanted'; h = 'Nobody. You all behaved.'; } }
  const key = JSON.stringify([phase, how, h, p, s, items.map(x => x.textContent)]); if (key === painted) return; const fresh = !painted.includes(JSON.stringify(h)); painted = key; const [sm, hh, pp, ul] = $('#card').children; put(sm, s); put(hh, h); put(pp, p); pp.hidden = !p; ul.replaceChildren(...items); hh.className = h.length > 62 ? 'long' : h.length > 44 ? 'mid' : h.length < 16 ? 'huge' : ''; if (fresh) { hh.style.animation = 'none'; void hh.offsetWidth; hh.style.animation = ''; }
}
const names = new Map();
function marks() { // the name under every doll
  const live = new Set(), g = game, r = g?.round, picking = ['ask', 'pick'].includes(phase) && how < 0; seats.forEach((s, i) => { if (!s?.name || !st.dolls[i].here) return; live.add(i); let e = names.get(i); if (!e) { e = document.createElement('div'); e.append(document.createElement('b'), document.createElement('i')); $('#tags').append(e); names.set(i, e); } put(e.firstChild, s.name); const n = phase === 'rest' ? 0 : tally?.get(i), late = picking && r.picks.has(i); put(e.lastChild, n ? String(n) : ''); e.className = `${s.here ? '' : 'away '}${n ? 'hit ' : ''}${late ? 'done ' : ''}${r?.kind === 'duel' && r.options.includes(i) && ['ask', 'pick', 'reveal'].includes(phase) ? 'mid ' : ''}${!g && i === boss() ? 'boss' : ''}`; }); for (const [i, e] of names) if (!live.has(i)) { e.remove(); names.delete(i); }
}
function follow() { const w = innerWidth, h = innerHeight; for (const [i, e] of names) { const d = st.dolls[i], up = S.stage.has(i) || d.home.y > .9, [x, y] = st.spot2d(i, up ? d.photo ? 2.84 : 2.62 : -.16); e.style.transform = `translate(${(x * w).toFixed(1)}px,${(y * h).toFixed(1)}px) translate(-50%,${up ? '-50%' : '0'})`; } }

/* ---------- every frame ---------- */
let last = 0, first = 0; st.onSplat = k => k === 'rose' ? sfx.rose() : sfx.splat();
function step(dt) {
  clock += dt; while (cues.length && cues[0].at <= clock) cues.shift().f(); if (!game || how >= 0) return; if (['ask', 'pick'].includes(phase)) { game.tick(dt); pump(); }
  const on = phase === 'pick', s = Math.max(0, Math.ceil(game.left)), c = $('#clock'); c.hidden = !on; if (on) { put(c, String(s)); c.style.setProperty('--k', Math.max(0, game.left / TIME[phase])); c.classList.toggle('late', s <= 5); if (s !== second && s <= 5 && s > 0) sfx.tick(s <= 3); second = s; }
}
function tick(t) { requestAnimationFrame(tick); const real = (t - last) / 1000 || .016, dt = Math.min(.05, real); last = t; if (!hold) step(Math.min(.25, real)); if ($('#clock').hidden === false && phase !== 'pick') $('#clock').hidden = true; st.frame(dt, Math.min(1, real)); follow(); if (++first === 40) loaded(); if (S.slow && phase === 'lobby') tooSlow(code); }
$('#go').onclick = () => { sound.wake(); start(); }; $('#next').onclick = () => { sound.wake(); advance(); };
const SPEAKER = ['<path d="M4 9v6h4l5 4V5L8 9Z"/><path d="M16.5 8.5q3 3.5 0 7M19 6q5 6 0 12"/>', '<path d="M4 9v6h4l5 4V5L8 9Z"/><path d="m17 9.5 5 5m0-5-5 5"/>'], speaker = () => { $('#sound').innerHTML = `<svg viewBox="0 0 24 24">${SPEAKER[+sound.isMuted()]}</svg>`; $('#sound').setAttribute('aria-label', sound.isMuted() ? 'Turn sound on' : 'Mute'); $('#loud').hidden = sound.awake() || sound.isMuted(); };
const wake = () => { sound.wake(); keepAwake(); setTimeout(speaker, 200); }; let still; addEventListener('pointermove', () => { document.body.classList.add('mouse'); clearTimeout(still); still = setTimeout(() => document.body.classList.remove('mouse'), 4000); }); addEventListener('pointerdown', wake); addEventListener('keydown', wake); $('#sound').onclick = () => { sound.wake(); sound.mute(!sound.isMuted()); speaker(); }; $('#loud').onclick = () => sfx.tap(); speaker(); $('#full').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); };
paint(); requestAnimationFrame(tick); door.begin(); keepBeating(net); if (new URLSearchParams(location.search).has('local')) window.__who = { net, seats, photos, st, start, begin, lobby, pump, step, set, get game() { return game; }, get phase() { return phase; }, get how() { return how; }, get boss() { return boss(); }, get hold() { return hold; }, get tally() { return tally; } };
