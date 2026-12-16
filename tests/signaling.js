// Keep PeerJS and Chromium's real WebRTC implementation. Signal only between
// tabs in this browser context, without connecting to public TURN servers.
window.RTCPeerConnection = class extends RTCPeerConnection {
  constructor(config) { super({ ...config, iceServers: [] }); }
};

window.WebSocket = class {
  constructor(url) {
    this.id = new URL(url).searchParams.get('id');
    this.channel = new BroadcastChannel('signal');
    this.channel.onmessage = ({ data }) => {
      if (data.dst === this.id) this.onmessage?.({ data: JSON.stringify(data) });
    };
    setTimeout(() => {
      if (this.readyState === 3) return;
      if (window.offline) {
        this.close();
        this.onclose?.();
        return;
      }
      this.readyState = 1;
      this.onopen?.();
      this.onmessage?.({ data: JSON.stringify({ type: 'OPEN' }) });
    }, 20);
  }
  send(payload) {
    const message = JSON.parse(payload);
    if (message.dst) this.channel.postMessage({ ...message, src: this.id });
  }
  close() { this.channel.close(); this.readyState = 3; }
};

const originalFetch = window.fetch;
window.fetch = async (url, ...options) => {
  if (!String(url).includes('/id?')) return originalFetch(url, ...options);
  if (window.offline) throw Error('offline');
  return new Response(crypto.randomUUID());
};
