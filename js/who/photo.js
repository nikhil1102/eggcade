// Selfies: taken on the phone, sent in slices, checked and redrawn on the big screen. Nothing is stored anywhere.
const SLICE = 11000, MOST = 7, OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
export const FACE_W = 288, FACE_H = 338; // a little taller than wide, like a face
export const okPhoto = d => typeof d === 'string' && d.length > 200 && d.length < SLICE * MOST && OK.test(d);
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export function crop(src, w, h, zoom = .94, W = FACE_W, H = FACE_H) { // the middle of any picture, in the shape of a face
  const c = canvas(W, H), k = Math.min(w / W, h / H) * zoom, sw = W * k, sh = H * k; c.getContext('2d').drawImage(src, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, W, H); return c;
}
export function pack(c, most = SLICE * 4) { let q = .8, d; do d = c.toDataURL('image/jpeg', q); while (d.length > most && (q -= .12) > .2); return d; }
export const thumb = c => { const t = canvas(112, 131); t.getContext('2d').drawImage(c, 0, 0, 112, 131); return pack(t, SLICE); };
let n = 0;
export function post(send, d) { const parts = Math.ceil(d.length / SLICE), id = ++n; for (let i = 0; i < parts; i++) send({ t: 'pic', id, i, n: parts, d: d.slice(i * SLICE, (i + 1) * SLICE) }); }
export class Tray { // one photo at a time from each phone; anything odd is dropped
  take(m) {
    if (!Number.isInteger(m.id) || !Number.isInteger(m.i) || !Number.isInteger(m.n) || m.n < 1 || m.n > MOST || typeof m.d !== 'string' || m.d.length > SLICE) return null;
    if (m.i === 0) Object.assign(this, { id: m.id, n: m.n, parts: [] }); if (this.id !== m.id || this.n !== m.n || m.i !== this.parts?.length) { this.id = null; return null; }
    this.parts.push(m.d); if (this.parts.length < m.n) return null; this.id = null; const d = this.parts.join(''); this.parts = []; return okPhoto(d) ? d : null;
  }
}
export async function open(d) { const i = new Image(); i.src = d; await i.decode(); if (i.naturalWidth > 1200 || i.naturalHeight > 1200) throw Error('too big'); return crop(i, i.naturalWidth, i.naturalHeight, 1); }

/* ---------- the camera, only on the phone ---------- */
let stream = null, turn = 0;
export async function look(video) { const mine = ++turn; shut(); turn = mine; if (!navigator.mediaDevices?.getUserMedia) return false; let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } } }); } catch { return false; } if (mine !== turn) { s.getTracks().forEach(t => t.stop()); return null; } stream = s; video.srcObject = s; try { await video.play(); } catch {} return true; }
export function shut() { turn++; stream?.getTracks().forEach(t => t.stop()); stream = null; }
