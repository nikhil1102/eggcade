// Opens the room and shows the join code straight away. The heavy 3D loads after that, so a slow screen can still be joined.
import { createHost, newCode, cleanCode } from './net.js';
const qs = new URLSearchParams(location.search), $ = s => document.querySelector(s);
export function openDoor(page, cant) {
  const code = cleanCode(qs.get('room')) || newCode(), net = createHost(code), early = []; let open = false;
  for (const e of ['ready', 'join', 'leave', 'msg', 'error']) net.on(e, (...a) => { if (!open) early.push([e, a]); });
  const url = new URL(page, qs.get('phones') || location.href); url.searchParams.set('room', code); if (qs.has('local')) url.searchParams.set('local', '1');
  if (/^(localhost|127\.|\[::1\])/.test(url.hostname) && !qs.has('local')) { $('#qr').hidden = true; cant(); }
  else {
    const q = qrcode(0, 'M'); q.addData(url.href); q.make(); const n = q.getModuleCount(), c = $('#qr'), g = c.getContext('2d'), z = 8; c.width = c.height = (n + 6) * z; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#0b0d14'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 3) * z, (y + 3) * z, z, z);
    const b = document.createElement('b'); b.textContent = code; $('#code').replaceChildren('Room ', b); $('#code').dataset.url = url.href;
  }
  return { code, net, begin() { open = true; for (const [e, a] of early.splice(0)) net.emit(e, ...a); } }; // whoever came early is let in now
}
export const afterPaint = f => { let done = false; const go = () => { if (!done) { done = true; f(); } }; requestAnimationFrame(() => setTimeout(go, 30)); setTimeout(go, 400); };
