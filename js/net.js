// Transport layer. Production: PeerJS (WebRTC data channels, direct on the LAN).
// Test: ?local=1 uses BroadcastChannel so host + phones can run as tabs on one machine.
// Both expose the same tiny API so game code never knows which one it is on.

const PREFIX = 'eggcade-v1-';
export const LOCAL = new URLSearchParams(location.search).has('local');

class Emitter {
  constructor() { this.h = {}; }
  on(e, f) { (this.h[e] ||= []).push(f); return this; }
  emit(e, ...a) { (this.h[e] || []).forEach(f => { try { f(...a); } catch (err) { console.error(err); } }); }
}

/* ---------------- Host ---------------- */
// events: ready(code) · join(pid, meta) · msg(pid, msg) · leave(pid) · error(kind)
export function createHost(code) {
  return LOCAL ? new LocalHost(code) : new PeerHost(code);
}

class PeerHost extends Emitter {
  constructor(code) {
    super();
    this.code = code; this.conns = new Map(); // pid -> {ctl, fast}
    this.tries = 0;
    this.start();
  }
  start() {
    const peer = new Peer(PREFIX + this.code, { debug: 0 });
    this.peer = peer;
    peer.on('open', () => { this.tries = 0; this.emit('ready', this.code); });
    peer.on('connection', c => this.attach(c));
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => peer.reconnect(), 1000); });
    peer.on('error', err => {
      if (err.type === 'unavailable-id') {
        // After a host refresh the signalling server can hold the old id for a few seconds.
        peer.destroy();
        if (++this.tries < 6) setTimeout(() => this.start(), 1500);
        else this.emit('error', 'id-taken');
      } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
        this.emit('error', 'network');
      } else if (err.type !== 'peer-unavailable') {
        console.warn('peer error', err.type);
      }
    });
  }
  attach(c) {
    const { pid, ch } = c.metadata || {};
    if (!pid) return c.close();
    c.on('open', () => {
      const rec = this.conns.get(pid) || {};
      if (rec[ch] && rec[ch] !== c) try { rec[ch].close(); } catch {}
      rec[ch] = c; this.conns.set(pid, rec);
      if (ch === 'ctl') this.emit('join', pid, c.metadata.meta || {});
    });
    c.on('data', m => this.emit('msg', pid, m));
    c.on('close', () => {
      const rec = this.conns.get(pid);
      if (rec && rec[ch] === c) {
        delete rec[ch];
        if (ch === 'ctl') { this.conns.delete(pid); this.emit('leave', pid); }
      }
    });
    c.on('error', () => {});
  }
  send(pid, m) { const c = this.conns.get(pid)?.ctl; if (c?.open) try { c.send(m); } catch {} }
  broadcast(m) { for (const pid of this.conns.keys()) this.send(pid, m); }
  drop(pid) { const r = this.conns.get(pid); r?.ctl?.close(); r?.fast?.close(); }
}

class LocalHost extends Emitter {
  constructor(code) {
    super();
    this.code = code; this.peers = new Set();
    this.bc = new BroadcastChannel(PREFIX + code);
    this.bc.onmessage = e => {
      const { from, to, kind, m, meta } = e.data;
      if (to !== 'host') return;
      if (kind === 'hello') { this.peers.add(from); this.bc.postMessage({ to: from, kind: 'welcome' }); this.emit('join', from, meta || {}); }
      else if (kind === 'bye') { if (this.peers.delete(from)) this.emit('leave', from); }
      else if (this.peers.has(from)) this.emit('msg', from, m);
    };
    setTimeout(() => this.emit('ready', code), 50);
  }
  send(pid, m) { if (this.peers.has(pid)) this.bc.postMessage({ to: pid, kind: 'msg', m }); }
  broadcast(m) { for (const p of this.peers) this.send(p, m); }
  drop(pid) { this.bc.postMessage({ to: pid, kind: 'kick' }); this.peers.delete(pid); }
}

/* ---------------- Phone ---------------- */
// events: open · msg(m) · close · error(kind)   methods: send(m) reliable, fast(m) unordered
export function joinHost(code, pid, meta) {
  return LOCAL ? new LocalPhone(code, pid, meta) : new PeerPhone(code, pid, meta);
}

class PeerPhone extends Emitter {
  constructor(code, pid, meta) {
    super();
    Object.assign(this, { code, pid, meta, isOpen: false, dead: false });
    this.peer = new Peer({ debug: 0 });
    this.peer.on('open', () => this.dial());
    this.peer.on('disconnected', () => { if (!this.peer.destroyed) setTimeout(() => this.peer.reconnect(), 1000); });
    this.peer.on('error', err => {
      if (err.type === 'peer-unavailable') this.emit('error', 'no-room');
      else if (['network', 'server-error', 'socket-error'].includes(err.type)) this.emit('error', 'network');
    });
  }
  dial() {
    if (this.dead) return;
    const id = PREFIX + this.code;
    this.ctl = this.peer.connect(id, { reliable: true, serialization: 'json', metadata: { pid: this.pid, ch: 'ctl', meta: this.meta } });
    this.fastc = this.peer.connect(id, { reliable: false, serialization: 'json', metadata: { pid: this.pid, ch: 'fast' } });
    this.ctl.on('open', () => { this.isOpen = true; this.emit('open'); });
    this.ctl.on('data', m => this.emit('msg', m));
    this.ctl.on('close', () => { if (this.isOpen) { this.isOpen = false; this.emit('close'); } });
    this.ctl.on('error', () => {});
    this.fastc.on('error', () => {});
  }
  redial() { try { this.ctl?.close(); this.fastc?.close(); } catch {} this.isOpen = false; if (this.peer.open) this.dial(); else this.peer.reconnect(); }
  send(m) { if (this.ctl?.open) try { this.ctl.send(m); } catch {} }
  fast(m) { const c = this.fastc?.open ? this.fastc : this.ctl; if (c?.open) try { c.send(m); } catch {} }
  destroy() { this.dead = true; try { this.peer.destroy(); } catch {} }
}

class LocalPhone extends Emitter {
  constructor(code, pid, meta) {
    super();
    Object.assign(this, { code, pid, meta, isOpen: false });
    this.bc = new BroadcastChannel(PREFIX + code);
    this.bc.onmessage = e => {
      const { to, kind, m } = e.data;
      if (to !== pid) return;
      if (kind === 'welcome') { if (!this.isOpen) { this.isOpen = true; this.emit('open'); } }
      else if (kind === 'kick') { this.isOpen = false; this.emit('close'); }
      else if (kind === 'msg') this.emit('msg', m);
    };
    this.redial();
    addEventListener('pagehide', () => this.bc.postMessage({ from: pid, to: 'host', kind: 'bye' }));
  }
  redial() { this.bc.postMessage({ from: this.pid, to: 'host', kind: 'hello', meta: this.meta }); }
  send(m) { this.bc.postMessage({ from: this.pid, to: 'host', kind: 'msg', m }); }
  fast(m) { this.send(m); }
  destroy() { this.bc.postMessage({ from: this.pid, to: 'host', kind: 'bye' }); this.bc.close(); }
}

/* ---------------- helpers ---------------- */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L, O: easy to read aloud and type
export const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
export const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
export const uid = () => Math.random().toString(36).slice(2, 10);

export async function keepAwake() {
  let lock = null;
  const get = async () => { try { if (document.visibilityState === 'visible' && 'wakeLock' in navigator) lock = await navigator.wakeLock.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') get(); });
  await get();
}
