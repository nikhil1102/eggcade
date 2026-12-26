// The whole game without any pictures: which question comes, who picked whom, and who collects the most fingers.
import { DID, WHO, WHO_BOLD, DUEL } from './questions.js';
export const LEAST = 3, MOST = 16, LENGTHS = { short: 5, normal: 8, long: 12 };
export const TIME = { ask: 4.5, pick: 30 };
export const cleanName = v => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 10);
export const mixed = (l, rand = Math.random) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ORDER = ['who', 'who', 'duel', 'who', 'who', 'duel', 'who', 'who', 'duel', 'who', 'who', 'duel'];

export class Game {
  constructor(people, { length = 'normal', bold = false, used = new Set(), rand = Math.random } = {}) { // people: the seats that play
    Object.assign(this, { rand, used, bold, seats: new Set(people), gone: new Set(), at: 0, round: null, events: [], phase: null, left: Infinity });
    this.kinds = ORDER.slice(0, LENGTHS[length] || 8); this.stats = new Map(); for (const i of people) this.meet(i);
  }
  meet(i) { if (!this.stats.has(i)) this.stats.set(i, { fingers: 0, star: 0, titles: [] }); }
  get here() { return [...this.seats].filter(i => !this.gone.has(i)); }
  add(i) { this.seats.add(i); this.gone.delete(i); this.meet(i); }
  leave(i) { this.gone.add(i); this.check(); }
  back(i) { this.gone.delete(i); }
  set(phase, left = TIME[phase] ?? Infinity) { this.phase = phase; this.left = left; this.events.push(phase); }

  /* ---------- questions ---------- */
  draw(list, text = q => q[0]) { let l = list.filter(q => !this.used.has(text(q))); if (!l.length) { for (const q of list) this.used.delete(text(q)); l = list; } const q = l[Math.floor(this.rand() * l.length)]; this.used.add(text(q)); return q; }
  star(n = 1, from = this.here) { const l = mixed(from, this.rand).sort((a, b) => this.stats.get(a).star - this.stats.get(b).star).slice(0, n); for (const i of l) this.stats.get(i).star++; return l; } // everybody gets a turn in the middle
  start() { this.next(); }
  next() { this.at < this.kinds.length ? this.ask(this.kinds[this.at++]) : this.set('over'); }
  ask(kind) {
    if (this.here.length < 2) kind = 'who'; // nobody left to compare with
    const r = { kind, picks: new Map(), title: '', options: []}; const x = this.rand(), pool = this.bold && x < .4 ? WHO_BOLD : this.rand() < .6 ? DID : WHO;
    if (kind === 'who') { [r.text, r.title] = this.draw(pool); r.options = this.here; } else { [r.text, r.title] = this.draw(DUEL); r.options = mixed(this.star(2), this.rand); }
    this.round = r; this.set('ask');
  }
  skip() { // the host does not like this one
    if (!['ask', 'pick'].includes(this.phase)) return false; this.ask(this.round.kind); return true;
  }
  pick(i, what) { const r = this.round; if (!r || !['ask', 'pick'].includes(this.phase) || !this.seats.has(i) || !r.options.includes(what)) return false; r.picks.set(i, what); this.check(); return true; }
  check() { if (this.phase === 'pick' && this.here.every(i => this.round.picks.has(i))) this.left = Math.min(this.left, 1.2); }

  /* ---------- the answer ---------- */
  count() {
    const r = this.round, n = new Map(); r.options.forEach(o => n.set(o, 0)); for (const [, o] of r.picks) n.set(o, (n.get(o) || 0) + 1); r.votes = n; const top = Math.max(0, ...n.values()), first = [...n].filter(([, v]) => v === top).map(([o]) => o);
    r.top = top; r.right = !top || (top === 1 && first.length > 1 && r.kind === 'who') ? [] : first;
    r.winners = r.right;
    for (const [, o] of r.picks) this.stats.get(o).fingers++;
    for (const w of r.winners) this.stats.get(w).titles.push(r.title); r.unanimous = r.right.length === 1 && top > 2 && top === r.picks.size && r.kind === 'who'; r.self = r.kind === 'who' && r.right.length === 1 && r.picks.get(r.right[0]) === r.right[0]; r.second = Math.max(0, ...[...n].filter(([o]) => !r.right.includes(o)).map(([, v]) => v));
  }
  tick(dt) { this.left -= dt; if (this.left <= 0) this.timeUp(); }
  timeUp() { const p = this.phase; if (p === 'ask') { this.set('pick'); this.check(); } else if (p === 'pick') { this.count(); this.set('reveal'); } }
  revealed() { if (this.phase !== 'reveal') return; this.set('rest'); } // called by the screen when its show is over
  get target() { return this.phase === 'rest' ? this.round.winners : this.phase === 'over' ? this.wanted.l : []; } // who the tomatoes are for
  throw(i) { return this.seats.has(i) && this.target.length > 0 && !this.target.includes(i); }
  carryOn() { const p = this.phase; if (p === 'ask' || p === 'pick') this.left = 0, this.timeUp(); else if (p === 'rest') this.next(); else return false; return true; }

  get wanted() { const n = Math.max(0, ...this.here.map(i => this.stats.get(i).fingers)); return { n, l: n ? this.here.filter(i => this.stats.get(i).fingers === n).slice(0, 3) : [] }; } // the star of the evening
}
