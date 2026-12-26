// Keeps a phone in its room. The big screen says something every second; a phone that hears nothing asks once, then dials again.
import { joinHost } from './net.js';
const HEAR = 4000, ASK = 2500, DIAL = 8000, NONE = 12000, GIVE_UP = 90000;
export function keepLinked({ room, pid, meta, msg, down, gone }) { // msg(m, back): every message, back is true for the first after a gap. gone(): nobody answers any more
  let net = null, ok = false, ever = false, timer, lostAt = 0, over = false;
  const soon = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); }, away = () => document.hidden && !over;
  function hangUp() { const n = net; net = null; ok = false; n?.destroy(); }
  function lost(kind) {
    if (over) return; const was = ok; hangUp(); lostAt ||= performance.now(); down(); if (away()) return clearTimeout(timer);
    const gap = performance.now() - lostAt; if (gap > (kind === 'no-room' && !ever ? NONE : GIVE_UP)) { stop(); return gone(); } soon(dial, was ? 250 : 1500);
  }
  function dial() {
    if (over || away()) return; hangUp(); lostAt ||= performance.now(); const n = net = joinHost(room, pid, meta()), mine = f => (...a) => { if (n === net && !over) f(...a); }; soon(mine(lost), DIAL);
    n.on('close', mine(lost)); n.on('error', mine(lost)); n.on('msg', mine(m => {
      if (!m || typeof m !== 'object') return; const back = !ok && m.t === 'st'; if (back) { ok = ever = true; lostAt = 0; } if (ok) soon(check, HEAR); if (m.t !== 'hb') msg(m, back);
    }));
  }
  function check(wait = ASK) { if (over || away()) return; if (!ok || !net?.isOpen) return dial(); net.send({ t: 'sync' }); soon(lost, wait); }
  const wake = () => { if (over) return; if (document.hidden) return clearTimeout(timer); if (!ok) lostAt = 0; check(1500); }; // time in a pocket does not count
  function stop() { over = true; clearTimeout(timer); hangUp(); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); removeEventListener('pageshow', shown); }
  const shown = e => { if (e.persisted) wake(); };
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake); addEventListener('pageshow', shown); dial();
  return { send: m => net?.send(m), fast: m => net?.fast(m), stop, get ok() { return ok; } };
}
export function keepBeating(net) { setInterval(() => net.broadcast({ t: 'hb' }), 1000); net.on('msg', (pid, m) => { if (m?.t === 'sync') net.send(pid, { t: 'hb' }); }); }
