// Transport layer. Production: PeerJS (WebRTC data channels, direct on the LAN).
// Test: ?local=1 uses BroadcastChannel so host + phones can run as tabs on one machine.
// Both expose the same tiny API so game code never knows which one it is on.

const PREFIX = 'eggcade-v1-';
export const LOCAL = new URLSearchParams(location.search).has('local');

// Optional deployment setting. This HTTPS endpoint supplies relay credentials.
// Keep the provider secret on the server. See README for the response format.
const TURN_ENDPOINT = 'https://eggcade-relay.eggcade.workers.dev/ice'; // tools/relay; set to '' to turn the relay off

function peerOptions() {
  if (!TURN_ENDPOINT) return { options: { debug: 0 } };
  const config = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
  let controller;
  let refresh, stopped = false;
  async function update() {
    controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    try {
      if (new URL(TURN_ENDPOINT).protocol !== 'https:') throw Error();
      const response = await fetch(TURN_ENDPOINT, {
        signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'
      });
      if (!response.ok) throw Error();
      const { iceServers, ttl, refreshSeconds } = await response.json();
      const refreshAfter = ttl == null ? refreshSeconds : ttl * 0.75;
      const relays = iceServers.filter(s => s.username && s.credential &&
        [s.urls].flat().some(url => /^turns?:/.test(url)));
      if (!relays.length || !Number.isFinite(refreshAfter) || refreshAfter < 45) throw Error();
      // Validate before replacing the last usable config.
      const test = new RTCPeerConnection({ iceServers: relays });
      test.close();
      config.iceServers = [config.iceServers[0], ...relays];
      return Math.min(refreshAfter, 3600);
    } catch {
      if (!stopped) console.warn('Relay setup failed. Trying direct connections.');
      return 30;
    } finally { clearTimeout(timer); }
  }
  async function load() {
    const seconds = await update();
    if (!stopped) refresh = setTimeout(load, seconds * 1000);
  }
  return {
    options: { debug: 0, config }, ready: load(),
    stop() { stopped = true; controller.abort(); clearTimeout(refresh); }
  };
}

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
    this.settings ||= peerOptions();
    const { ready, options } = this.settings;
    const peer = new Peer(PREFIX + this.code, options);
    this.peer = peer;
    let retry, watchdog;
    const clear = () => {
      clearTimeout(watchdog);
      clearTimeout(retry);
      retry = null;
    };
    const watch = () => {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (this.peer !== peer || peer.open) return;
        // Stop only signaling. Existing controller data channels can still be healthy.
        if (!peer.destroyed && !peer.disconnected) peer.disconnect();
        recover();
      }, 8000);
    };
    const reconnect = () => {
      if (this.peer !== peer || peer.open) return;
      clear();
      if (peer.destroyed) return this.start();
      if (!peer.disconnected) return watch();
      watch();
      peer.reconnect();
    };
    const recover = () => {
      if (retry || this.peer !== peer) return;
      clearTimeout(watchdog);
      this.emit('error', 'network');
      retry = setTimeout(reconnect, 2000);
    };
    this.retryNow = reconnect;
    watch();
    peer.on('open', async () => {
      if (this.peer !== peer) return;
      clear(); this.tries = 0;
      if (ready) await ready;
      if (this.peer === peer && peer.open) this.emit('ready', this.code);
    });
    peer.on('connection', c => this.attach(c));
    peer.on('disconnected', recover);
    peer.on('error', err => {
      if (this.peer !== peer) return;
      if (err.type === 'unavailable-id') {
        // After a host refresh the signalling server can hold the old id for a few seconds.
        this.peer = null; clear(); peer.destroy();
        if (++this.tries < 6) setTimeout(() => this.start(), 1500);
        else this.emit('error', 'id-taken');
      } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed') {
        recover();
      } else if (err.type !== 'peer-unavailable') {
        console.warn('peer error', err.type);
      }
    });
  }
  attach(c) {
    const { pid, ch } = c.metadata || {};
    if (typeof pid !== 'string' || !/^[a-z0-9]{1,32}$/.test(pid) || !['ctl', 'fast'].includes(ch)) return c.close();
    c.on('open', () => {
      const old = this.conns.get(pid);
      if (ch === 'fast') {
        if (!old || old.ctl.peer !== c.peer) return c.close();
        old.fast?.close();
        old.fast = c;
        return;
      }
      // Install the new pair first so a late close cannot evict a rejoined phone.
      this.conns.set(pid, { ctl: c });
      old?.fast?.close(); old?.ctl.close();
      this.emit('join', pid, c.metadata.meta || {});
    });
    c.on('data', m => {
      if (this.conns.get(pid)?.[ch] !== c || (ch === 'fast' && m?.t !== 'i')) return;
      this.emit('msg', pid, m);
    });
    c.on('close', () => {
      const rec = this.conns.get(pid);
      if (rec && rec[ch] === c) {
        delete rec[ch];
        if (ch === 'ctl') { this.conns.delete(pid); rec.fast?.close(); this.emit('leave', pid); }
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
    // A short-lived transport ID avoids another HTTP round trip on each retry.
    // The session pid, not this ID, owns the seat and score.
    const { ready, stop, options } = peerOptions();
    this.stop = stop;
    this.peer = new Peer(PREFIX + 'phone-' + uid() + uid(), options);
    this.peer.on('open', async () => {
      if (ready) await ready;
      this.dial();
    });
    this.peer.on('error', err => {
      if (err.type === 'peer-unavailable' && !this.isOpen) this.emit('error', 'no-room');
      else if (!this.isOpen) this.emit('error', 'network');
    });
  }
  dial() {
    if (this.dead) return;
    this.emit('signaled');
    const id = PREFIX + this.code;
    this.ctl = this.peer.connect(id, { reliable: true, serialization: 'json', metadata: { pid: this.pid, ch: 'ctl', meta: this.meta } });
    if (!this.ctl) return this.emit('error', 'network');
    this.ctl.on('open', () => {
      this.isOpen = true; this.emit('open');
      this.fastc = this.peer.connect(id, { reliable: false, serialization: 'json', metadata: { pid: this.pid, ch: 'fast' } });
      this.fastc?.on('error', () => {}); // inputs fall back to the control channel
    });
    this.ctl.on('data', m => this.emit('msg', m));
    this.ctl.on('close', () => { if (this.isOpen) { this.isOpen = false; this.emit('close'); } });
    this.ctl.on('error', () => {});
  }
  send(m) { if (this.ctl?.open) try { this.ctl.send(m); } catch {} }
  useControl() {
    this.fastc?.close();
    this.fastc = null;
  }
  fast(m) { const c = this.fastc?.open ? this.fastc : this.ctl; if (c?.open) try { c.send(m); } catch {} }
  destroy() { this.dead = true; this.stop?.(); try { this.peer.destroy(); } catch {} }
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
    this.bc.postMessage({ from: pid, to: 'host', kind: 'hello', meta });
    this.leave = () => this.bc.postMessage({ from: pid, to: 'host', kind: 'bye' });
    addEventListener('pagehide', this.leave);
  }
  send(m) { this.bc.postMessage({ from: this.pid, to: 'host', kind: 'msg', m }); }
  fast(m) { this.send(m); }
  destroy() {
    if (!this.bc) return;
    removeEventListener('pagehide', this.leave);
    this.leave(); this.bc.close(); this.bc = null;
  }
}

/* ---------------- helpers ---------------- */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // no I, L, O: easy to read aloud and type
export const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
export const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
export const uid = () => Math.random().toString(36).slice(2, 10);

let lock;
export async function keepAwake() {
  document.addEventListener('visibilitychange', keepAwake);
  if (document.hidden || (lock && !lock.released) || !navigator.wakeLock) return;
  try { lock = await navigator.wakeLock.request('screen'); } catch {}
}
