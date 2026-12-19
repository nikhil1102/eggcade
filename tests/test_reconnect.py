"""Phone recovery using the bundled PeerJS client and real browser data channels."""
from test_eggcade import BASE, ROOT
import re
import test_eggcade
import unittest


class Recovery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        test_eggcade.Eggcade.setUpClass.__func__(cls)

    @classmethod
    def tearDownClass(cls):
        test_eggcade.Eggcade.tearDownClass.__func__(cls)

    def setUp(self):
        test_eggcade.Eggcade.setUp(self)
        signal = (ROOT / "tests" / "signaling.js").read_text()
        self.context.add_init_script(signal.replace(
            "super({ ...config,", "window.lastIce = config.iceServers; super({ ...config,") + """
          const OriginalSocket=WebSocket;
          window.dials=0;
          const create=RTCPeerConnection.prototype.createDataChannel;
          window.channels=[];
          RTCPeerConnection.prototype.createDataChannel=function(...args){
            const ch=create.apply(this,args);
            window.channels.push(ch);
            return ch;
          };
          window.WebSocket=class extends OriginalSocket{
            constructor(url){super(url);window.dials++;}
          };""")

    tearDown = test_eggcade.Eggcade.tearDown
    host = test_eggcade.Eggcade.host
    join = test_eggcade.Eggcade.join

    def test_brief_silence_preserves_working_channel(self):
        h=self.host(local=False)
        p=self.join(h)
        p.wait_for_selector('#addBotBtn')
        h.evaluate("""() => {
          const send=RTCDataChannel.prototype.send;
          RTCDataChannel.prototype.send=function(...args){
            if(!window.quiet)return send.apply(this,args);
          };
          window.quiet=true;
        }""")
        p.wait_for_timeout(5600)
        h.evaluate('window.quiet=false')
        p.wait_for_function("document.querySelector('#wait').hidden")
        self.assertEqual(p.evaluate('dials'),1)
        p.click('#addBotBtn')
        h.wait_for_function('__game.players.size===2')

    def test_lost_room_has_deadline_then_retry_recovers_seat(self):
        h=self.host(local=False)
        p=self.join(h)
        p.wait_for_selector('#addBotBtn')
        h.evaluate("[...__game.players.values()][0].score=2")
        p.evaluate("window.offline=true")
        p.evaluate("channels.filter(c=>c.readyState==='open').forEach(c=>c.close())")
        p.wait_for_selector('#wait')
        p.wait_for_selector('#joinErr',timeout=28500)
        self.assertEqual(p.input_value('#room'),h.text_content('#code'))
        self.assertEqual(p.input_value('#name'),'Sam')
        p.evaluate("window.offline=false")
        p.click('#joinBtn')
        p.wait_for_function("document.querySelector('#wait').hidden")
        h.wait_for_function("__game.players.size===1 && [...__game.players.values()][0].connected")
        self.assertEqual(h.evaluate("[...__game.players.values()][0].score"),2)

    def test_room_setup_does_not_hang_on_silent_socket(self):
        p=self.context.new_page()
        p.add_init_script("""window.realSocket=WebSocket;
          window.WebSocket=class { close(){} send(){} };""")
        p.goto(BASE+'host.html?play')
        p.wait_for_selector('#retryRoom',timeout=10500)
        self.assertTrue(p.is_visible('#soloFallback'))
        p.evaluate("() => { window.WebSocket=window.realSocket; }")
        p.click('#retryRoom')
        p.wait_for_function('!!window.__joinUrl')
        self.assertTrue(p.is_hidden('#retryRoom'))

    def test_open_but_silent_fast_channel_falls_back_to_control(self):
        h = self.host(local=False)
        p = self.join(h)
        p.wait_for_function("channels.some(c => !c.ordered && c.readyState === 'open')")
        p.evaluate("window.fastChannel = channels.find(c => !c.ordered && c.readyState === 'open'); fastChannel.send = () => {}")
        p.wait_for_function("fastChannel.readyState === 'closed'")
        seq = h.evaluate("[...__game.players.values()][0].lastSeq || 0")
        h.wait_for_function("seq => [...__game.players.values()][0].lastSeq > seq + 5", arg=seq)
        self.assertEqual(p.evaluate("dials"), 1)

    def test_wake_keeps_live_channel(self):
        h = self.host(local=False)
        p = self.join(h)
        p.wait_for_selector('#addBotBtn')
        p.evaluate("""() => {
            Object.defineProperty(document, 'hidden', {value:true, configurable:true});
            document.dispatchEvent(new Event('visibilitychange'));
            delete document.hidden;
            document.dispatchEvent(new Event('visibilitychange'));
            window.dispatchEvent(new Event('online'));
        }""")
        p.wait_for_timeout(2800)
        self.assertEqual(p.evaluate("dials"), 1)
        p.click('#addBotBtn')
        h.wait_for_function('__game.players.size===2')

    def configure_relay(self):
        script, n = re.subn(r"const TURN_ENDPOINT = '[^']*'", "const TURN_ENDPOINT = 'https://example.org/ice'",
                            (ROOT / 'js/net.js').read_text())
        assert n == 1, 'TURN_ENDPOINT setting not found in js/net.js'
        self.context.route('**/js/net.js', lambda r: r.fulfill(body=script, content_type='text/javascript'))

    def test_relay_configuration_reaches_both_peers(self):
        self.configure_relay()
        self.context.route('https://example.org/ice', lambda r: r.fulfill(
            headers={'Access-Control-Allow-Origin': '*'},
            json={'ttl': 600, 'iceServers': [{'urls': 'turn:relay.example.org:3478',
                                             'username': 'user', 'credential': 'temporary'}]}))
        h = self.host(local=False)
        p = self.join(h)
        p.wait_for_selector('#addBotBtn')
        for page in (h, p):
            self.assertEqual(page.evaluate("window.lastIce[1].urls"), "turn:relay.example.org:3478")

    def test_failed_relay_service_allows_direct_join(self):
        self.configure_relay()
        h = self.host(local=False)
        p = self.join(h)
        p.wait_for_selector('#addBotBtn')
        self.assertEqual(p.evaluate("window.lastIce.length"), 1)

    def test_health_counts_rejoin_and_copies_only_aggregates(self):
        h = self.host(local=False)
        p = self.join(h, "PrivateNick")
        p.wait_for_selector('#addBotBtn')
        p.evaluate("""() => {
          Object.defineProperty(navigator,'clipboard',{value:{
            writeText: async text => { window.copied = text; }
          }});
          channels.filter(c=>c.readyState==='open').forEach(c=>c.close());
        }""")
        p.wait_for_function("dials >= 2 && document.querySelector('#wait').hidden")
        p.click('#signal')
        p.wait_for_function("document.querySelector('#healthReport').textContent.includes('Direct')", timeout=7500)
        p.click('#copyHealth')
        report = p.evaluate('window.copied')
        self.assertIn('Joined  1/1', report)
        self.assertIn('Reconnected  1/1', report)
        self.assertNotIn('PrivateNick', report)
        self.assertNotIn(h.text_content('#code'), report)
        self.assertNotIn(p.evaluate("sessionStorage.getItem('yolk-pid')"), report)
        self.assertNotIn('http', report)
        for width, height in [(320, 568), (667, 375), (390, 844)]:
            p.set_viewport_size({'width': width, 'height': height})
            for selector in ['#health', '#healthReport', '#pad header']:
                self.assertTrue(p.eval_on_selector(selector, 'e => e.scrollWidth <= e.clientWidth'))
        p.click('#closeHealth')
        p.keyboard.down('d')
        h.wait_for_function('[...__game.players.values()][0].in.x === 1')
        p.keyboard.up('d')
        p.click('#addBotBtn')
        h.wait_for_function('__game.players.size===2')

    def test_health_retry_cannot_extend_deadline(self):
        p = self.context.new_page()
        p.add_init_script('window.offline=true')
        p.goto(BASE+'play.html?room=ABCD')
        p.click('#joinBtn')
        p.wait_for_selector('#wait')
        p.wait_for_timeout(4000)
        p.click('#retryBtn')
        p.wait_for_selector('#joinErr', timeout=12000)
        p.click('#join [data-health]')
        text = p.inner_text('#health')
        self.assertIn('0/1', text)
        self.assertIn('Room service unreachable', text)
        self.assertEqual(p.inner_text('#healthReport dt:has-text("Waits timed out") + dd'), '1')
        p.reload()
        p.click('#join [data-health]')
        self.assertIn('No attempts yet', p.inner_text('#health'))
