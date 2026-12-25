// Party Mode: a short run of different games, points for every place, double points in the last one.
import { ORDER, GAMES } from './games/index.js';
import { shuffled } from './shared.js';
import { cover, portrait } from './illustrations.js';
import { sprite } from './icons.js';

export const LENGTHS = [3, 5, 8];
const POINTS = [10, 7, 5, 3, 2], CROWD = [10, 8, 7, 6, 5, 4, 3, 3, 2, 2], TEAM_LOSS = 4, NOBODY = 3;
const FINALES = ['rumble', 'crumbs', 'pepper']; // everyone for themselves, so the last game can turn the whole night
export const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');

// Choose the night's games. Games from the last party go to the back of the queue, so a rematch feels new.
export function planParty(length, people, recent = []) {
  const pool = ORDER.filter(id => people > 2 || id !== 'rotten'); // a secret needs at least three
  const finale = shuffled(FINALES).sort((a, b) => recent.includes(a) - recent.includes(b))[0];
  const queue = shuffled(pool.filter(id => id !== finale)).sort((a, b) => recent.includes(a) - recent.includes(b));
  const rest = queue.slice(0, length - 1);
  if (rest.length === 2 && rest.every(id => GAMES[id].teams)) rest[1] = queue.find(id => !GAMES[id].teams); // a short party has no room to keep them apart
  let run = rest;
  for (let i = 0; i < 100; i++) { // team games never come back to back
    run = shuffled(rest);
    if (!run.some((id, k) => k && GAMES[id].teams && GAMES[run[k - 1]].teams)) break;
  }
  return [...run, finale];
}

// Points for one game. Returns pid -> { place, gain }. Ties share a place and its points.
export function award(game, api, entrants, winners, times = 1) {
  const out = new Map(), won = p => winners.includes(p), rank = p => game.rank?.(api, p) ?? 0;
  const flat = !winners.length && new Set(entrants.map(rank)).size <= 1;
  for (const p of entrants) {
    const place = flat ? null : won(p) ? 1 : game.teams ? 2 :
      1 + entrants.filter(q => won(q) || (q !== p && rank(q) > rank(p))).length;
    out.set(p.pid, { place, gain: times * (flat ? NOBODY : game.teams && place > 1 ? TEAM_LOSS : (entrants.length > 8 ? CROWD : POINTS)[place - 1] ?? 1) });
  }
  return out;
}

/* ---------- the opening line-up ---------- */
export const TOUR = n => 1.3 + n * .5 + 1.9; // seconds
export function showTour(el, run) {
  el.className = 'tour'; el.hidden = false;
  el.innerHTML = `<h1>Party Mode</h1><p>${run.length} games. Points for every place. One champion.</p>
    <ol class="cards" data-n="${run.length}">${run.map((id, i) => `<li><div class="flip"><span class="back">${i + 1}</span><span class="face">${cover(id)}<b>${GAMES[id].name}</b></span></div>${i === run.length - 1 ? '<em>Double points</em>' : ''}</li>`).join('')}</ol>`;
}
export function tourAt(el, t, sfx) {
  el.querySelectorAll('li').forEach((li, i) => {
    if (t < 1.3 + i * .5 || li.classList.contains('up')) return;
    li.classList.add('up'); sfx.flip(i);
  });
}

/* ---------- the scoreboard between games ---------- */
export const BOARD = 7.6, LAST_BOARD = 5.2; // seconds
// rows: [{ name, color, before, gain, place }]. The numbers count up, then the rows trade places.
export function showBoard(el, { rows, run, done }) {
  const last = done >= run.length, final = done === run.length - 1, next = GAMES[run[done]];
  const byOld = [...rows].sort((a, b) => b.before - a.before), byNew = [...rows].sort((a, b) => b.before + b.gain - a.before - a.gain);
  const top = Math.max(1, ...rows.map(r => r.before + r.gain));
  el.className = `scores${last ? ' last' : ''}${rows.length > 8 ? ' crowd' : ''}`; el.hidden = false;
  el.innerHTML = `<h1>${last ? 'Final scores' : 'Scoreboard'}</h1>
    <ol class="track" aria-label="Game ${done} of ${run.length} finished">${run.map((id, i) => `<li class="${i < done ? 'done' : i === done ? 'now' : ''}">${sprite(id)}</li>`).join('')}</ol>
    <div class="split"><ul class="rows" style="--n:${rows.length}"></ul>
    ${last ? '' : `<aside class="${final ? 'final' : ''}"><p>${final ? 'Last game' : 'Up next'}</p><div>${cover(next.id)}</div><b>${next.name}</b>${final ? '<em>Double points</em>' : `<span>Game ${done + 1} of ${run.length}</span>`}</aside>`}</div>
    ${last ? '' : '<button id="skip" class="ghost">Next game</button>'}`;
  const list = el.querySelector('ul'), state = { top, byNew, rows: new Map(), stage: 0, tick: -1, passed: byNew[0] !== byOld[0] };
  for (const r of rows) {
    const li = document.createElement('li');
    li.style.setProperty('--c', r.color); li.style.setProperty('--i', byOld.indexOf(r));
    li.innerHTML = `<i class="pos"></i><b></b><span class="bar"><i></i></span><strong></strong><em>${r.gain ? '+' + r.gain : '0'}</em>`;
    li.querySelector('.pos').after(portrait(r.color));
    li.querySelector('b').textContent = r.name; // a player typed this: never as HTML
    list.append(li); state.rows.set(r, li);
  }
  boardAt(state, 0, null);
  return state;
}
export function boardAt(state, t, sfx) {
  const k = Math.max(0, Math.min(1, (t - 1) / 1.1)), tick = Math.floor(k * 10);
  if (sfx && k > 0 && tick !== state.tick && state.tick < 10) { state.tick = tick; sfx.count(tick); }
  for (const [r, li] of state.rows) {
    const now = Math.round(r.before + r.gain * k);
    if (li.now !== now) { li.now = now; li.querySelector('strong').textContent = now; li.querySelector('.bar i').style.width = `${now / state.top * 100}%`; }
    li.classList.toggle('gain', t > .45);
  }
  const place = r => 1 + state.byNew.filter(q => q.before + q.gain > r.before + r.gain).length;
  if (t >= 2.4 && state.stage < 1) {
    state.stage = 1; sfx?.swoosh();
    for (const [r, li] of state.rows) { li.style.setProperty('--i', state.byNew.indexOf(r)); li.querySelector('.pos').textContent = place(r); li.classList.toggle('lead', place(r) === 1); }
    if (state.passed) sfx?.cheer(); // a new leader
  }
  if (t >= 3.3 && state.stage < 2) { state.stage = 2; document.querySelector('#board aside')?.classList.add('in'); if (document.querySelector('#board aside')) sfx?.flip(5); }
}
