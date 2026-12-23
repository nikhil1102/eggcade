"""Night Heist: phones as torches on the big screen, the rules of a night, and the home server."""
import importlib.util, mimetypes, threading, unittest, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

def serve(route):
    path = ROOT / route.request.url.split("//", 1)[1].split("/", 1)[1].split("?")[0]
    if not path.is_file(): return route.fulfill(status=404)
    route.fulfill(body=path.read_bytes(), content_type="text/javascript" if path.suffix == ".js" else mimetypes.guess_type(path)[0] or "application/octet-stream")

class Heist(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(channel="chromium", args=["--enable-gpu", "--ignore-gpu-blocklist"])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close(); cls.pw.stop()

    def setUp(self):
        self.cx = self.browser.new_context(viewport={"width": 960, "height": 540}); self.cx.route("**/*", serve); self.errors = []
        self.tv = self.page("heist.html?local=1&room=ABCD"); self.tv.wait_for_function("window.__heist")

    def tearDown(self):
        self.cx.close(); self.assertEqual(self.errors, [])

    def page(self, url, **size):
        p = self.cx.new_page(); p.on("pageerror", lambda e: self.errors.append(str(e)))
        if size: p.set_viewport_size(size)
        p.goto("http://localhost/" + url); return p

    def phone(self, alpha=40, beta=15, on=True):
        p = self.page("torch.html?local=1&room=ABCD", width=390, height=760)
        p.evaluate("sessionStorage.removeItem('heist-pid')"); p.reload()
        p.evaluate("([a, b]) => { window.o = [a, b, 0]; setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: o[0], beta: o[1], gamma: o[2] })), 16); }", [alpha, beta])
        if on:
            p.click("#main"); p.wait_for_function("document.querySelector('#title').textContent === 'Point at the target'"); p.click("#main")
            p.wait_for_function("document.body.dataset.step === 'torch'")
        return p

    def lit(self, n): self.tv.wait_for_function("n => __heist.torches.filter((t, i) => t.on && !t.ghost).length === n", arg=n)

    # Runs the night without drawing. aim: 'chase' follows the nearest raccoon, 'still' leaves the torches lying there.
    RUN = """([seconds, aim]) => { const h = __heist; h.hold = true; window.simTime ||= 100; let i = 0; for (; i < seconds * 60 && h.phase === 'night'; i++) { simTime += 1 / 60;
        const all = h.night.raccoons.filter(r => r.state !== 'caught' && Math.abs(r.x) < 9.5); if (aim === 'chase') h.torches.forEach((t, k) => { const r = all[k % Math.max(1, all.length)]; if (t.on && r) { const p = h.stage.project(r.x, .75, r.z); t.tx = p[0] * 2 - 1; t.ty = 1 - p[1] * 2; } });
        h.step(1 / 60, simTime); } return i / 60; }"""

    def test_first_phone_takes_over_from_the_idle_beams(self):
        p = self.phone(); self.lit(1)
        self.assertEqual(self.tv.evaluate("[__heist.torches[0].on, __heist.torches.some(t => t.ghost && t.on)]"), [True, False])
        self.assertEqual(p.inner_text("#name"), "Tomato torch")
        self.assertIn("Tomato", self.tv.inner_text("#crew"))

    def test_pointing_the_phone_moves_the_light(self):
        p = self.phone(); self.lit(1)
        p.evaluate("o = [30, 21, 0]"); self.tv.wait_for_function("Math.abs(__heist.torches[0].tx - .5) < .04 && Math.abs(__heist.torches[0].ty - .49) < .04")
        p.click("#center"); self.tv.wait_for_function("Math.abs(__heist.torches[0].tx) < .02 && Math.abs(__heist.torches[0].ty) < .02")

    def test_holding_the_phone_like_a_camera_works_too(self):
        p = self.phone(beta=88); self.lit(1)
        p.evaluate("o = [30, 88, 0]"); self.tv.wait_for_function("Math.abs(__heist.torches[0].tx - .5) < .05")

    def test_hold_to_focus(self):
        p = self.phone(); self.lit(1); box = p.locator("#pad").bounding_box()
        p.mouse.move(box["x"] + 150, box["y"] + 150); p.mouse.down(); self.tv.wait_for_function("__heist.torches[0].wantFocus === 1")
        p.mouse.up(); self.tv.wait_for_function("__heist.torches[0].wantFocus === 0")

    def test_finger_aiming_without_motion(self):
        p = self.phone(on=False); p.click("#finger"); p.wait_for_function("document.querySelector('#title').textContent === 'Point at the target'"); p.click("#main"); self.lit(1)
        box = p.locator("#pad").bounding_box(); x, y = box["x"] + 100, box["y"] + 200
        p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x + 78, y, steps=5); self.tv.wait_for_function("__heist.torches[0].tx > .4 && Math.abs(__heist.torches[0].ty) < .05"); p.mouse.up()

    def test_eight_torches_then_full(self):
        phones = [self.phone() for _ in range(8)]; self.lit(8)
        self.assertEqual(len({p.inner_text("#name") for p in phones}), 8)
        ninth = self.phone(on=False); ninth.click("#main"); ninth.wait_for_function("document.querySelector('#title').textContent === 'All eight torches are taken'")

    def test_a_phone_that_drops_out_gets_its_torch_back(self):
        a, b = self.phone(), self.phone(); self.lit(2); b.reload(); self.lit(1)
        b.evaluate("setInterval(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 1, beta: 1, gamma: 1 })), 16)")
        b.click("#main"); b.wait_for_function("document.querySelector('#title').textContent === 'Point at the target'"); b.click("#main"); self.lit(2)
        self.assertEqual(b.inner_text("#name"), "Blueberry torch")

    def test_nonsense_from_a_phone_is_ignored(self):
        self.phone(); self.lit(1)
        self.tv.evaluate("""() => { const c = new BroadcastChannel('eggcade-v1-ABCD'), from = __heist.seats[0].pid; for (const m of [null, 5, {}, { t: 'i', s: 1e6, x: 'a', y: 0 }, { t: 'i', s: 1e6, x: NaN, y: 0 }, { t: 'i', s: 1.5, x: 1, y: 1 }, { t: '__proto__' }]) c.postMessage({ from, to: 'host', kind: 'msg', m }); }""")
        self.tv.wait_for_timeout(200); self.assertEqual(self.tv.evaluate("[__heist.torches[0].tx, __heist.torches[0].ty].every(v => Math.abs(v) < .02)"), True)

    def test_a_whole_night(self):
        a, b = self.phone(), self.phone(); self.lit(2); b.click("#main"); self.tv.wait_for_function("__heist.phase === 'night'"); a.wait_for_function("document.querySelector('#title').textContent === 'Hold to focus'")
        self.tv.evaluate(self.RUN, [100, "chase"]); self.assertEqual(self.tv.evaluate("__heist.phase"), "morning")
        safe, catches = self.tv.evaluate("[__heist.night.safe, __heist.night.catches]"); self.assertGreater(sum(catches), 3); self.assertGreater(safe, 3)
        self.tv.wait_for_selector("#morning:not([hidden])"); self.assertIn(f"{safe} of 8 treasures safe, {sum(catches)} raccoons caught.", self.tv.inner_text("#morning"))
        self.tv.click("#again"); self.assertEqual(self.tv.evaluate("[__heist.phase, __heist.night.safe]"), ["night", 8])
        self.assertTrue(self.tv.evaluate("__heist.loot.every(l => l.group.visible && l.group.position.distanceTo(l.home) < .001)"))

    def test_a_torch_left_on_the_sofa_catches_nobody(self):
        self.phone(); self.lit(1); self.tv.evaluate("__heist.start()"); self.tv.evaluate(self.RUN, [100, "still"])
        self.assertLessEqual(sum(self.tv.evaluate("__heist.night.catches")), 1); self.assertLess(self.tv.evaluate("__heist.night.safe"), 4)

    def test_raccoons_never_walk_through_things(self):
        bad = self.tv.evaluate("""async () => { const { Night } = await import('./js/heist/night.js'), { SOLID } = await import('./js/heist/plan.js'); let bad = 0, seen = 0;
          for (let k = 0; k < 12; k++) { const n = new Night({ guards: 6, length: 90 }); while (!n.over) { n.step(1 / 30, []); for (const r of n.raccoons) { seen++; if (!Number.isFinite(r.x + r.z) || SOLID.some(o => o.r ? Math.hypot(r.x - o.x, r.z - o.z) < o.r + .3 : Math.abs(r.x - o.x) < o.w / 2 + .3 && Math.abs(r.z - o.z) < o.d / 2 + .3)) bad++; } } } return [bad, seen > 1000]; }""")
        self.assertEqual(bad, [0, True])

    def test_columns_block_the_light(self):
        self.assertEqual(self.tv.evaluate("import('./js/heist/night.js').then(m => [m.sees([-5.45, 1.3, 12], [-5.45, .7, -5]), m.sees([-1, 1.3, 12], [-1, .7, 4]), m.sees([0, 1.35, 12.6], [0, 1.15, -4.7])])"), [False, True, True])

    def test_home_page_leads_here_and_back(self):
        for w, h in ((1440, 900), (390, 844)):
            with self.subTest(size=(w, h)):
                p = self.page("index.html", width=w, height=h); p.locator("#heist").scroll_into_view_if_needed()
                p.wait_for_function("document.querySelector('#heist img').naturalWidth > 0")
                self.assertTrue(p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
                self.assertTrue(p.evaluate("(() => { const r = document.querySelector('#heist .btn').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()"))
                p.click("#heist .btn"); p.wait_for_function("window.__heist"); self.assertTrue(p.url.endswith("/heist.html"))
                self.assertEqual(p.get_attribute("nav a", "href"), "./"); p.close()

    def test_screen_fits(self):
        for w, h in ((960, 540), (1280, 720), (1920, 1080), (1024, 768)):
            self.tv.set_viewport_size({"width": w, "height": h})
            with self.subTest(size=(w, h)):
                self.assertTrue(self.tv.evaluate("['#lobby', '#lobby h1', '#go', '#qr'].every(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top > innerHeight * .55 && r.bottom <= innerHeight; })"))

    def test_home_server_shares_only_the_game(self):
        spec = importlib.util.spec_from_file_location("heist_serve", ROOT / "tools/heist/serve.py"); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
        s = m.bind("127.0.0.1", [0]); threading.Thread(target=s.serve_forever, daemon=True).start()
        def code(path):
            try: return urllib.request.urlopen(f"http://127.0.0.1:{s.server_port}/{path}").status
            except urllib.error.HTTPError as e: return e.code
        try:
            for path in ("", "heist.html", "torch.html", "js/net.js", "css/heist.css"): self.assertEqual(code(path), 200, path)
            for path in (".git/config", "README.md", "js/", "js/../.git/config", "tests/test_heist.py", "%2e%2e/", "css/%2e%2e/.gitignore", "docs/launch/"): self.assertEqual(code(path), 404, path)
        finally: s.shutdown(); s.server_close()

if __name__ == "__main__": unittest.main()
