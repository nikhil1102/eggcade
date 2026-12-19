// This page only. Keep numbers and fixed categories, never raw ICE reports or player data.
const dialog = document.querySelector('#health');
const copy = document.querySelector('#copyHealth');
const labels = {
  service: 'Room service unreachable', screen: 'Screen did not answer',
  'no-room': 'Room not found', full: 'Room full', startup: 'Browser setup failed'
};
const history = [], samples = [];
let current, hiddenAt, route = '—', generation = 0, interval, fallbacks = 0;
const elapsed = () => (hiddenAt ?? performance.now()) - current.start;
const seconds = ms => (ms / 1000).toFixed(2) + ' s';

export function begin(reconnect) {
  if (current) return;
  current = { reconnect, start: performance.now(), limit: reconnect ? 24000 : 14000 };
  hiddenAt = document.hidden ? current.start : null;
  render();
}
export function remaining() {
  return Math.max(0, current.limit - elapsed());
}
document.addEventListener('visibilitychange', () => {
  if (!current) return;
  if (document.hidden) hiddenAt ??= performance.now();
  else if (hiddenAt != null) {
    current.start += performance.now() - hiddenAt;
    hiddenAt = null;
  }
});
export function finish(result, timeout = false) {
  if (!current) return;
  history.push({ reconnect: current.reconnect, ms: elapsed(), result, timeout });
  if (history.length > 100) history.shift();
  current = null;
  render();
}

export function stopSampling() {
  generation++;
  clearInterval(interval);
}
export function monitor(peer, local) {
  stopSampling();
  samples.length = 0;
  route = local ? 'Local test' : '—';
  render();
  if (!peer?.getStats) return;
  const id = generation;
  async function sample() {
    if (document.hidden) return;
    try {
      const stats = await peer.getStats();
      if (id !== generation || document.hidden) return;
      let pair;
      for (const item of stats.values()) {
        if (item.type === 'transport' && item.selectedCandidatePairId) {
          pair = stats.get(item.selectedCandidatePairId);
          break;
        }
        if (item.type === 'candidate-pair' && item.nominated && item.state === 'succeeded') pair = item;
      }
      if (!pair) return;
      const types = [pair.localCandidateId, pair.remoteCandidateId].map(key => stats.get(key)?.candidateType);
      route = types.includes('relay') ? 'TURN relay' : types.every(Boolean) ? 'Direct' : '—';
      if (Number.isFinite(pair.currentRoundTripTime)) {
        samples.push(Math.round(pair.currentRoundTripTime * 1000));
        if (samples.length > 60) samples.shift();
      }
      render();
    } catch { /* Missing browser stats must never interrupt play. */ }
  }
  sample();
  interval = setInterval(sample, 5000);
}
export function inputFallback() {
  fallbacks++;
  render();
}

function median(values) {
  if (!values.length) return '—';
  values.sort((a,b) => a - b);
  const i = Math.floor(values.length / 2);
  return seconds((values[i] + values[values.length - 1 - i]) / 2);
}
function render() {
  if (!dialog.open) return;
  const done = history.filter(h => h.result !== 'cancel');
  const rows = [];
  for (const reconnect of [false, true]) {
    const all = done.filter(h => h.reconnect === reconnect);
    const ok = all.filter(h => h.result === 'ok');
    const rate = all.length ? ok.length + '/' + all.length + ' · ' + (100 * ok.length / all.length).toFixed(1) + '%' : '—';
    rows.push([reconnect ? 'Reconnected' : 'Joined', rate],
              [reconnect ? 'Median reconnect' : 'Median join', median(ok.map(h => h.ms))]);
  }
  rows.push(['Waits timed out', done.filter(h => h.timeout).length],
            ['Cancelled', history.length - done.length],
            ['Input fallbacks', fallbacks],
            ['Last control route', route],
            ['Round trip · last / peak', samples.length ? samples.at(-1) + ' / ' + Math.max(...samples) + ' ms' : '—']);
  for (const [key, label] of Object.entries(labels)) {
    const count = done.filter(h => h.result === key).length;
    if (count) rows.push([label, count]);
  }
  const last = history.at(-1);
  const summary = current ? (current.reconnect ? 'Reconnecting…' : 'Joining…') :
    !last ? 'No attempts yet' : last.result === 'ok' ?
    (last.reconnect ? 'Reconnected in ' : 'Joined in ') + seconds(last.ms) :
    labels[last.result] || 'Cancelled';
  document.querySelector('#healthSummary').textContent = summary;
  const report = document.querySelector('#healthReport');
  report.replaceChildren();
  for (const [label, value] of rows) {
    const term = document.createElement('dt'), data = document.createElement('dd');
    term.textContent = label;
    data.textContent = value;
    report.append(term, data);
  }
  copy.onclick = async () => {
    const text = ['Eggcade · Controller', summary, ...rows.map(row => row.join('  '))].join('\n');
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Copied'; }
    catch { copy.textContent = 'Select the figures to copy'; }
  };
}
for (const button of document.querySelectorAll('[data-health]')) {
  button.onclick = () => {
    copy.textContent = 'Copy report';
    dialog.showModal();
    render();
  };
}
document.querySelector('#closeHealth').onclick = () => dialog.close();
