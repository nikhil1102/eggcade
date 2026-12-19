"""Exercise the local game using Chromium. Uses simulated signaling unless --live-signaling is requested."""
import argparse
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ORIGIN = 'https://nikhil1102.github.io'
BASE = ORIGIN + '/eggcade/'


def traffic(phone):
    # Sum both controller channels, sampling only the phone end of each pair.
    return phone.evaluate("""async () => {
        let bytes=0, links=0, relays=0, rtt=[];
        for (const pc of livePeers) {
          if (pc.connectionState !== 'connected') continue;
          const stats = await pc.getStats();
          for (const t of stats.values()) {
            if (t.type !== 'transport' || !t.selectedCandidatePairId) continue;
            const pair=stats.get(t.selectedCandidatePairId);
            if (!pair) continue;
            links++;
            bytes += pair.bytesSent + pair.bytesReceived;
            for (const id of [pair.localCandidateId,pair.remoteCandidateId]) {
              if(stats.get(id)?.candidateType==='relay') relays++;
            }
            if(Number.isFinite(pair.currentRoundTripTime)) rtt.push(pair.currentRoundTripTime*1000);
          }
        }
        return {bytes,links,relays,rtt,now:performance.now()};
    }""")


def measure(host, phones, seconds, direct):
    from statistics import median
    if len(phones)==1:
        host.click('#bot')
    host.click('#start')
    host.wait_for_function("__game.phase==='play'",timeout=15000)
    for p in phones:
        p.keyboard.down('d')
    before = [traffic(p) for p in phones]
    for i in range(seconds):
        host.wait_for_timeout(1000)
        for p in phones:
            p.keyboard.up('d' if i%2==0 else 'a')
            p.keyboard.down('a' if i%2==0 else 'd')
    after = [traffic(p) for p in phones]
    rates, delays = [], []
    for a,b in zip(before,after):
        for sample in (a,b):
            if sample['links'] != 2 or sample['relays'] != (0 if direct else 4):
                raise RuntimeError('Expected two stable channels with the requested routes')
        rates.append((b['bytes']-a['bytes'])*1000/(b['now']-a['now']))
        delays.extend(b['rtt'])
    print('Per phone bytes/s (min, mean, max)',round(min(rates)),round(sum(rates)/len(rates)),round(max(rates)))
    print('Selected paths',sum(x['links'] for x in after),'relay endpoints',sum(x['relays'] for x in after))
    if delays:
        print('Sampled RTT ms (median, max)',round(median(delays)),round(max(delays)))
    host.wait_for_function('n=>__game.players.size===n && [...__game.players.values()].every(p=>p.connected)',arg=max(2,len(phones)),timeout=3000)


def run(endpoint, count, direct, seconds=0, live=False):
    if not direct:
        parts = urlsplit(endpoint)
        if (parts.scheme != 'https' or not parts.hostname or parts.username or
                parts.password or parts.path != '/ice' or parts.query or parts.fragment):
            raise ValueError('Provide only the public HTTPS Worker URL ending in /ice')
    net = (ROOT / 'js/net.js').read_text()
    if not direct:
        import json
        start = net.index('const TURN_ENDPOINT = ')
        end = net.index(';', start)
        net = net[:start] + 'const TURN_ENDPOINT = ' + json.dumps(endpoint) + net[end:]

    def route(r):
        url = r.request.url
        if not direct and url == endpoint:
            return r.continue_()
        if not url.startswith(BASE):
            return r.abort()
        path = (ROOT / urlsplit(url[len(BASE):]).path).resolve()
        if ROOT not in path.parents or not path.is_file():
            return r.abort()
        if path == ROOT / 'js/net.js':
            return r.fulfill(body=net, content_type='text/javascript')
        r.fulfill(body=path.read_bytes(), content_type=mimetypes.guess_type(str(path))[0])

    signaling = (ROOT / 'tests/signaling.js').read_text()
    if live:
        signaling = signaling.split('window.WebSocket = class')[0]
        if 'window.WebSocket' in signaling:
            raise RuntimeError('Signaling test fixture changed')
    if not direct:
        signaling = signaling.replace('iceServers: []', "iceTransportPolicy: 'relay'")
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(service_workers='block')
        ctx.route('**/*', route)
        ctx.add_init_script(signaling + """
          window.livePeers=[];
          window.RTCPeerConnection=class extends RTCPeerConnection {
            constructor(config) { super(config); livePeers.push(this); }
          };
          window.channels=[];
          const create=RTCPeerConnection.prototype.createDataChannel;
          RTCPeerConnection.prototype.createDataChannel=function(...args) {
            const channel=create.apply(this,args);
            window.channels.push(channel);
            return channel;
          };
        """)
        host = ctx.new_page()
        host.goto(BASE+'host.html?play')
        host.wait_for_function('!!window.__joinUrl', timeout=10000)
        phones = []
        expected = 'Direct' if direct else 'TURN relay'
        for i in range(count):
            p = ctx.new_page()
            phones.append(p)
            p.set_viewport_size({'width':375,'height':667})
            p.goto(host.evaluate('window.__joinUrl'))
            p.fill('#name', 'Player'+str(i))
            p.click('#joinBtn')
            p.wait_for_selector('#signal', timeout=16000)
            p.wait_for_function("document.querySelector('#wait').hidden",timeout=16000)
            p.click('#signal')
            p.wait_for_function("route => document.querySelector('#healthReport').innerText.includes(route)",
                                arg=expected, timeout=9000)
            print(i+1, expected, p.inner_text('#healthSummary'),flush=True)
            p.click('#closeHealth')
            p.keyboard.down('d')
            host.wait_for_function("name => [...__game.players.values()].some(v=>v.name===name && v.in.x===1)",
                                   arg='Player'+str(i),timeout=5000)
            p.keyboard.up('d')
        host.wait_for_function('n=>__game.players.size===n && [...__game.players.values()].every(p=>p.connected)',arg=count)
        host.evaluate('[...__game.players.values()][0].score=2')
        p = phones[0]
        p.evaluate("channels.filter(c=>c.readyState==='open').forEach(c=>c.close())")
        p.wait_for_selector('#wait',timeout=2500)
        p.wait_for_function("document.querySelector('#wait').hidden",timeout=26000)
        p.click('#signal')
        p.wait_for_function("route=>document.querySelector('#healthSummary').innerText.includes('Reconnected') && document.querySelector('#healthReport').innerText.includes(route)",arg=expected,timeout=9000)
        print(p.inner_text('#healthSummary'),flush=True)
        p.click('#closeHealth')
        p.keyboard.down('a')
        host.wait_for_function('''n=>__game.players.size===n && [...__game.players.values()].every(p=>p.connected)
            && [...__game.players.values()].some(p=>p.name==='Player0' && p.score===2 && p.in.x===-1)''',
            arg=count,timeout=6000)
        print('PASS: movement, seat count, recovery and score')
        p.keyboard.up('a')
        if seconds:
            measure(host, phones, seconds, direct)
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--endpoint', help='Public Worker URL ending in /ice')
    mode.add_argument('--direct', action='store_true', help='Offline baseline with no relay')
    parser.add_argument('--phones', type=int, choices=range(1,9), default=1)
    parser.add_argument('--measure', type=int, choices=range(0,121), default=0, metavar='SECONDS',
                        help='Sample gameplay traffic for up to 120 seconds. Uses quota in relay mode.')
    parser.add_argument('--live-signaling', action='store_true', help='Use the public PeerJS room service')
    args = parser.parse_args()
    run(args.endpoint, args.phones, args.direct, args.measure, args.live_signaling)
