"""Who Would?: a TV and pretend phones in one browser. Run: python3 -B tests/test_who.py"""
import mimetypes, unittest
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent.parent
def serve(route):
    u = urlparse(route.request.url); path = ROOT / u.path.lstrip("/")
    if u.hostname != "localhost": return route.abort()
    if not path.is_file(): return route.fulfill(status=404)
    route.fulfill(body=path.read_bytes(), content_type="text/javascript" if path.suffix in (".js", ".mjs") else mimetypes.guess_type(path)[0] or "application/octet-stream")

class Who(unittest.TestCase):
    @classmethod
    def setUpClass(cls): cls.pw = sync_playwright().start(); cls.browser = cls.pw.chromium.launch(channel="chromium", args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
    @classmethod
    def tearDownClass(cls): cls.browser.close(); cls.pw.stop()
    def setUp(self):
        self.errors = []; self.cx = self.browser.new_context(viewport={"width": 1280, "height": 720}); self.cx.route("**/*", serve); self.tv = self.page("who.html?local=1&room=ABCD"); self.tv.wait_for_function("window.__who")
    def tearDown(self): self.cx.close(); self.assertEqual(self.errors, [])
    def page(self, url, **size):
        p = self.cx.new_page(); p.on("pageerror", lambda e: self.errors.append(str(e)))
        if size: p.set_viewport_size(size)
        p.goto("http://localhost/" + url); return p
    def phone(self, name, width=390, height=760):
        p = self.page("point.html?local=1&room=ABCD", width=width, height=height); p.evaluate("sessionStorage.clear()"); p.reload(); p.fill("#name", name); p.click("#form button"); p.wait_for_function("window.__point?.st"); return p
    def begin(self, *names): # straight past the lesson
        self.phones = [self.phone(n) for n in names]; self.tv.evaluate("__who.start(); __who.begin()"); self.phase("ask")
    def phase(self, name, time=15000): self.tv.wait_for_function("n => __who.phase === n", arg=name, timeout=time)
    def hurry(self, name): self.tv.evaluate("n => { for (let i = 0; i < 900 && __who.phase !== n; i++) __who.step(.05); }", name); self.phase(name)
    def ask(self, kind): self.tv.evaluate("k => { const g = __who.game; g.events = []; g.ask(k); __who.pump(); }", kind)
    def seat(self, p): return p.evaluate("__point.st.me")

    def test_a_whole_show_from_the_hosts_phone(self):
        self.phones = [self.phone(n) for n in ("Priya", "Rahul", "Neha", "Arjun")]; h = self.phones[0]; h.bring_to_front(); h.click("#host"); h.click("#tools button:has-text('5')"); h.click("#shut"); h.click("#main:has-text('Start the show')"); h.click("#main:has-text('We know')"); seen = 0
        while seen < 20:
            h.wait_for_function("['ask', 'pick', 'over'].includes(__point.st.phase)")
            if h.evaluate("__point.st.phase") == "over": break
            self.hurry("pick")
            for p in self.phones: p.wait_for_function("__point.st.phase === 'pick'"); p.evaluate("document.querySelector('#pad button').click()")
            self.hurry("reveal"); self.assertEqual(self.tv.evaluate("Math.max(...__who.game.round.votes.values())"), 4); self.hurry("rest"); self.tv.evaluate("() => { for (let i = 0; i < 50; i++) __who.step(.05); }"); h.wait_for_function("__point.st.phase === 'rest'"); h.click("#main:has-text('Next question')"); h.wait_for_function("__point.st.phase !== 'rest'"); seen += 1
        self.assertEqual(seen, 5); self.tv.evaluate("() => { for (let i = 0; i < 90; i++) __who.step(.05); }"); h.wait_for_function("__point.st.crowned"); self.assertEqual(self.tv.evaluate("[...__who.game.stats.values()].reduce((n, s) => n + s.fingers, 0)"), 20); self.assertIn("most wanted", self.tv.inner_text("#card").lower()); h.click("#main:has-text('Play again')"); self.phase("ask")

    def test_only_the_host_is_obeyed_and_nonsense_changes_nothing(self):
        self.begin("Priya", "Rahul", "Neha"); a, b, c = self.phones; b.evaluate("for (const m of ['go', 'skip', 'hold', 'end', 'out', 'give']) __point.send({ t: 'host', do: m, c: 0 })")
        b.evaluate("for (const m of [{ t: 'pick', o: 99 }, { t: 'pick' }, { t: 'pick', o: '0' }, { t: 'throw', love: 1 }, { t: '__proto__' }, 5]) __point.send(m)"); self.tv.wait_for_timeout(250)
        self.assertEqual(self.tv.evaluate("[__who.phase, __who.hold, __who.boss, __who.game.round.picks.size, __who.seats.filter(Boolean).length]"), ["ask", False, 0, 0, 3])
        a.evaluate("__point.send({ t: 'host', do: 'give', c: 1 })"); self.tv.wait_for_function("__who.boss === 1"); b.wait_for_selector("#host:not([hidden])"); self.assertFalse(a.is_visible("#host")); old = self.tv.evaluate("__who.game.round.text"); b.evaluate("__point.send({ t: 'host', do: 'skip' })"); self.tv.wait_for_function("t => __who.game.round.text !== t", arg=old)
        b.goto("about:blank"); self.tv.wait_for_function("__who.boss === 0") # the host left: somebody else can carry on

    def test_phones_never_learn_who_pointed_at_whom(self):
        self.begin("Priya", "Rahul", "Neha", "Arjun"); a = self.phones[0]; self.ask("who"); self.hurry("pick")
        for i, p in enumerate(self.phones): p.wait_for_function("__point.st.phase === 'pick'"); p.evaluate("n => document.querySelectorAll('#pad button')[n].click()", [1, 1, 1, 3][i])
        self.tv.wait_for_function("__who.phase === 'reveal'"); a.wait_for_function("__point.st.phase === 'reveal'"); r = a.evaluate("__point.st.r"); self.assertEqual(sorted(r), ["kind", "opts", "pick", "q"]) # no result before the TV shows it
        self.hurry("rest"); a.wait_for_function("__point.st.phase === 'rest'"); r = a.evaluate("__point.st"); self.assertEqual(r["r"]["win"], ["Rahul"]); self.assertNotIn("picks", str(r)); self.assertNotIn("votes", str(r)); self.assertTrue(self.phones[1].evaluate("__point.st.r.star"))

    def test_the_laugh_lasts_until_the_host_says_so(self):
        self.begin("Priya", "Rahul", "Neha"); self.ask("who"); self.hurry("pick")
        for p in self.phones: p.wait_for_function("__point.st.phase === 'pick'"); p.evaluate("document.querySelectorAll('#pad button')[1].click()")
        self.hurry("rest"); a, b, c = self.phones; b.wait_for_function("__point.st.phase === 'rest'"); self.assertFalse(b.is_visible(".tomato")); self.assertEqual(self.tv.evaluate("[__who.game.throw(1), __who.game.throw(0)]"), [False, True])
        self.tv.evaluate("() => { window.hits = 0; __who.st.onSplat = () => { hits++; }; }"); a.bring_to_front(); a.wait_for_selector(".tomato"); a.dispatch_event(".tomato", "pointerdown"); self.tv.bring_to_front(); self.tv.wait_for_function("hits === 1")
        self.tv.evaluate("() => { for (let i = 0; i < 1200; i++) __who.step(.05); }"); self.assertEqual(self.tv.evaluate("__who.phase"), "rest"); self.assertFalse(c.is_visible("#main")); a.bring_to_front(); a.click("#main:has-text('Next question')"); self.phase("ask")

    def test_the_end_punishes_whoever_got_the_most_fingers(self):
        self.begin("Priya", "Rahul", "Neha"); self.tv.evaluate("() => { const g = __who.game; Object.assign(g.stats.get(1), { fingers: 9, titles: ['Haha ok', 'Slice of violence'] }); g.stats.get(0).fingers = 4; g.at = g.kinds.length; g.set('rest'); g.next(); __who.pump(); }"); b = self.phones[1]; b.wait_for_function("__point.st.phase === 'over'"); self.assertEqual(b.evaluate("[__point.st.crowned, __point.st.star, __point.st.win.length]"), [False, False, 0]) # not before the TV
        self.tv.evaluate("() => { for (let i = 0; i < 160; i++) __who.step(.05); }"); b.wait_for_function("__point.st.fate"); t = self.tv.inner_text("#card"); self.assertIn("Rahul", t); self.assertIn("9 fingers", t); self.assertIn("Haha ok", t); self.assertIn(b.evaluate("__point.st.fate"), t); self.assertIn("most wanted", b.inner_text("#title"))

    def test_a_reload_comes_straight_back_and_late_people_join_in(self):
        self.begin("Priya", "Rahul", "Neha"); b = self.phones[1]; me = self.seat(b); b.evaluate("document.querySelector('#pad button').click()"); self.tv.wait_for_function("__who.game.round.picks.size === 1"); b.reload(); b.wait_for_function("window.__point?.st"); self.assertEqual([self.seat(b), b.evaluate("__point.choice !== null")], [me, True])
        late = self.phone("Late"); self.assertEqual(self.tv.evaluate("__who.game.here.length"), 4); self.ask("who"); late.wait_for_function("n => __point.st.r?.opts.includes(n)", arg=self.seat(late))

    def test_sixteen_fit_on_a_small_phone_and_the_seventeenth_waits(self):
        a = self.phone("Priya", 320, 568); self.tv.evaluate("() => { window.bc = new BroadcastChannel('eggcade-v1-ABCD'); for (let i = 0; i < 15; i++) bc.postMessage({ from: 'x' + i, to: 'host', kind: 'hello', meta: { name: 'Karthikeya' } }); }"); self.tv.wait_for_function("__who.seats.filter(Boolean).length === 16")
        late = self.page("point.html?local=1&room=ABCD", width=390, height=760); late.fill("#name", "Late"); late.click("#form button"); late.wait_for_function("document.querySelector('#title').textContent === 'This show is full'"); late.close()
        self.tv.evaluate("__who.start(); __who.begin()"); self.ask("who"); self.hurry("pick"); a.wait_for_function("document.querySelectorAll('#pad button').length === 16"); box = a.evaluate("() => { const m = document.querySelector('main'), l = [...document.querySelectorAll('#pad button')].map(b => b.getBoundingClientRect()); return [m.scrollWidth <= m.clientWidth, Math.min(...l.map(r => r.height)), Math.min(...l.map(r => r.left)), Math.max(...l.map(r => r.right)), m.scrollHeight - m.clientHeight, [...document.querySelectorAll('#pad b')].every(b => b.scrollWidth <= b.clientWidth + 1)]; }")
        self.assertTrue(box[0]); self.assertGreaterEqual(box[1], 40); self.assertGreaterEqual(box[2], 0); self.assertLessEqual(box[3], 320); self.assertTrue(box[5]); a.locator("#pad button").last.scroll_into_view_if_needed(); a.locator("#pad button").last.click(); self.tv.wait_for_function("__who.game.round.picks.size === 1"); self.assertEqual(len(set(self.tv.evaluate("__who.seats.map(s => s.name)"))), 16)

    def test_every_question_fits_on_the_board(self):
        self.begin("Priya", "Rahul", "Karthikeya"); bad = self.tv.evaluate("""async () => { const q = await import('./js/who/questions.js'), g = __who.game, card = document.querySelector('#card'), board = document.querySelector('#board'), out = []; for (const [t, w] of [...q.DID, ...q.WHO, ...q.WHO_BOLD, ...q.DUEL]) { if (!t.startsWith('Who') || !t.endsWith('?')) out.push(t); g.events = []; g.ask('who'); g.round.text = t; __who.pump(); const r = board.getBoundingClientRect(); if (r.bottom > innerHeight * .41 || card.scrollWidth > card.clientWidth) out.push([t, r.bottom / innerHeight]); } return out; }"""); self.assertEqual(bad, [])

    def test_pause_stops_the_clock(self):
        self.begin("Priya", "Rahul", "Neha"); self.hurry("pick"); a = self.phones[0]; a.evaluate("__point.send({ t: 'host', do: 'hold' })"); self.tv.wait_for_function("__who.hold"); self.tv.bring_to_front(); t = self.tv.evaluate("__who.game.left"); self.tv.wait_for_timeout(600); self.assertEqual(self.tv.evaluate("__who.game.left"), t); a.bring_to_front(); a.click("#main:has-text('Carry on')"); self.tv.wait_for_function("!__who.hold")

    def test_rules_never_stick(self):
        self.assertEqual(self.tv.evaluate("""async () => { const { Game } = await import('./js/who/rules.js'); let bad = 0; for (let g = 0; g < 2000; g++) { const n = 3 + g % 14, G = new Game([...Array(n).keys()], { length: ['short', 'normal', 'long'][g % 3], bold: !!(g % 2) }); G.start(); let k = 0; while (G.phase !== 'over' && k++ < 400) { if (Math.random() < .02 && G.here.length > 1) G.leave(G.here[0]); if (Math.random() < .02 && G.gone.size) G.back([...G.gone][0]); if (G.phase === 'pick') for (const i of G.here) if (Math.random() < .9) G.pick(i, G.round.options[Math.random() * G.round.options.length | 0]); G.phase === 'reveal' ? G.revealed() : G.carryOn(); } if (G.phase !== 'over') bad++; } return bad; }"""), 0)

if __name__ == "__main__": unittest.main()
