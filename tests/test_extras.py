"""Party extras: secret missions and revenge. Both are off by default."""
import unittest

import test_eggcade
from test_eggcade import BASE


class Extras(unittest.TestCase):
    setUpClass = classmethod(test_eggcade.Eggcade.setUpClass.__func__)
    tearDownClass = classmethod(test_eggcade.Eggcade.tearDownClass.__func__)
    setUp = test_eggcade.Eggcade.setUp
    tearDown = test_eggcade.Eggcade.tearDown
    host = test_eggcade.Eggcade.host
    join = test_eggcade.Eggcade.join

    UNTIL = "window.until = (phase, max = 900) => { for (let t = 0; t < max && __game.phase !== phase; t += .1) __game.run(.1); return __game.phase === phase; };"
    OUT = """name => { const x = __game, p = [...x.players.values()].find(p => p.name === name); until('play'); p.x = -470; p.y = 0; x.run(1.2); return p.outAt !== undefined && x.phase === 'play'; }"""

    def ready(self, bots=0, game="party", **extras):
        h = self.host()
        h.evaluate(self.UNTIL)
        h.evaluate("""([n, game, on]) => { const x = __game; for (let i = 0; i < n; i++) x.addBot(); x.setPicked(game); Object.assign(x.extras, on); }""", [bots, game, extras])
        return h

    def test_both_are_off_until_someone_turns_them_on(self):
        h = self.host()
        self.assertEqual(h.evaluate("({...__game.extras})"), {"missions": False, "revenge": False})
        self.assertEqual(h.inner_text("#extraBtn"), "Extras")
        h.click("#extraBtn")
        self.assertEqual(h.locator("#extras [aria-checked=false]").count(), 2)
        h.click("#extras [data-x=missions]")
        h.focus("#extras [data-x=revenge]")
        h.keyboard.press("Enter")
        self.assertEqual(h.evaluate("({...__game.extras})"), {"missions": True, "revenge": True})
        h.click("#extras [data-x=revenge]")
        h.keyboard.press("Escape")
        self.assertFalse(h.evaluate("document.querySelector('#extras').open"))
        self.assertEqual(h.inner_text("#extraBtn"), "Extras: 1")
        h.reload()
        h.wait_for_function("!!window.__joinUrl")
        self.assertEqual(h.evaluate("({...__game.extras})"), {"missions": False, "revenge": False})

    def test_nothing_changes_while_they_are_off(self):
        h = self.ready(4)
        phone = self.join(h)
        r = h.evaluate("""() => { const x = __game, seen = new Set(); x.startMatch(); let food = 0;
          for (let t = 0; t < 1500 && x.phase !== 'matchEnd'; t += .1) { x.run(.1); seen.add(x.phase); food += x.food.length + x.slicks.length; }
          return { seen: [...seen], food, jobs: [...x.players.values()].filter(p => x.missionOf(p) || p.secret || p.bonus).length }; }""")
        self.assertEqual(sorted(r["seen"]), ["board", "countdown", "matchEnd", "play", "roundEnd", "tour"])
        self.assertEqual((r["food"], r["jobs"]), (0, 0))
        self.assertTrue(phone.is_hidden("#peekBar") and phone.is_hidden("#revenge"))

    def test_a_mission_reaches_only_its_own_phone_and_only_while_held(self):
        h = self.ready(2, missions=True)
        h.evaluate("""() => { window.sent = []; const post = BroadcastChannel.prototype.postMessage;
          BroadcastChannel.prototype.postMessage = function (m) { sent.push(JSON.stringify(m)); return post.call(this, m); }; }""")
        sam, lee = self.join(h), self.join(h, "Lee")
        lee.wait_for_selector("#me:text('Lee')")
        h.evaluate("__game.startMatch(); until('countdown')")
        jobs = h.evaluate("Object.fromEntries([...__game.players.values()].filter(p => !p.bot).map(p => [p.name, [p.pid, __game.missionOf(p).text]]))")
        for phone, name in ((sam, "Sam"), (lee, "Lee")):
            phone.bring_to_front()
            phone.wait_for_selector("#peek")
            self.assertNotIn(jobs[name][1], phone.content())
            box = phone.locator("#peek").bounding_box()
            phone.mouse.move(box["x"] + 40, box["y"] + 20)
            phone.mouse.down()
            self.assertEqual(phone.inner_text("#mission strong"), jobs[name][1])
            phone.mouse.up()
            self.assertTrue(phone.is_hidden("#mission"))
            self.assertNotIn(jobs[name][1], phone.content())
            phone.focus("#peek")
            phone.keyboard.down(" ")
            self.assertEqual(phone.inner_text("#mission strong"), jobs[name][1])
            phone.keyboard.up(" ")
            self.assertTrue(phone.is_hidden("#mission"))
        # nothing on the big screen gives a mission away, and no message carries somebody else's
        self.assertFalse(h.evaluate("j => Object.values(j).some(([, text]) => document.body.textContent.includes(text))", jobs))
        leaks = h.evaluate("""jobs => { const all = Object.values(jobs), bad = []; let own = 0;
          // two phones can be dealt the same job, so ask whether the phone it went to holds that job
          for (const s of sent) for (const text of new Set(all.map(j => j[1]))) if (s.includes(JSON.stringify(text).slice(1, -1))) { const { to } = JSON.parse(s); if (all.some(j => j[0] === to && j[1] === text)) own++; else bad.push(s); }
          return { bad, own }; }""", jobs)
        self.assertEqual(leaks["bad"], [])
        self.assertGreater(leaks["own"], 0)

    def test_the_phone_waits_for_the_big_screen_to_tell(self):
        h = self.ready(3, missions=True)
        phone = self.join(h)
        h.evaluate("__game.startMatch(); until('secrets')")
        phone.wait_for_selector("#big:text('Did you do it?')")
        rows = h.locator("#board .rows li")
        self.assertEqual(rows.count(), 4)
        phone.wait_for_selector("#big:text-matches('Mission (done|failed)')", timeout=6000)
        self.assertGreater(h.locator("#board .rows .told").count(), 0)

    def test_missions_can_be_done_and_the_points_add_up(self):
        for n in (2, 5, 8):
            with self.subTest(players=n):
                h = self.ready(n, missions=True, revenge=True)
                r = h.evaluate("""() => { const x = __game, bad = []; let games = 0, ok = 0; x.startMatch();
                  const total = new Map([...x.players.keys()].map(id => [id, 0]));
                  for (let t = 0; t < 2500 && x.phase !== 'matchEnd'; t += .05) {
                    const was = x.phase; x.run(.05); const real = [...x.players.values()].filter(p => !p.temp);
                    if (was !== 'play' && x.phase === 'play') for (const p of real) { const j = x.missionOf(p);
                      if (!j) bad.push('no job in ' + x.game.id); else if (j.target && (j.target === p || j.target.temp || (x.game.teams && j.target.team === p.team))) bad.push('unfair ' + j.text); }
                    if (was === 'secrets' && x.phase === 'board') { games++; for (const p of real) { ok += p.secret.ok; if (p.bonus !== (p.secret.ok ? 3 : 0)) bad.push('bonus'); total.set(p.pid, total.get(p.pid) + p.gain + p.bonus); if (total.get(p.pid) !== p.score) bad.push('sum'); } } }
                  return { bad, games, ok, end: x.phase }; }""")
                self.assertEqual((r["bad"], r["games"], r["end"]), ([], 5, "matchEnd"))
                h.close()

    def test_missions_stay_out_of_single_games(self):
        h = self.ready(3, "rumble", missions=True)
        h.evaluate("__game.startMatch(); until('play')")
        self.assertFalse(h.evaluate("[...__game.players.values()].some(p => __game.missionOf(p))"))

    def test_names_in_missions_are_text(self):
        h = self.ready(2, missions=True)
        self.join(h, "<b>x</b>").wait_for_selector("#me")
        h.evaluate("__game.startMatch(); until('secrets'); __game.run(3)")
        self.assertIn("<b>x</b>", h.locator("#board .rows").inner_text())

    def test_an_egg_that_is_out_throws_from_its_phone(self):
        h = self.ready(3, "rumble", revenge=True)
        phone = self.join(h)
        h.evaluate("__game.startMatch()")
        self.assertTrue(phone.is_hidden("#revenge"))
        self.assertTrue(h.evaluate(self.OUT, "Sam"))
        phone.bring_to_front()
        phone.wait_for_selector("#revenge")
        self.assertFalse(phone.evaluate("document.querySelector('#pad').classList.contains('dead')"))
        self.assertTrue(phone.is_visible("#emoteBar"))
        phone.click("#revenge [data-k=butter]")
        phone.click("#map")
        phone.click("#map")  # still waiting: this one must not count
        h.wait_for_function("__game.food.filter(f => f.by.name === 'Sam').length > 0 || __game.slicks.length > 0")
        food = h.evaluate("__game.food.filter(f => f.by.name === 'Sam').map(f => [f.kind, Math.hypot(f.x, f.y) < 30])")
        self.assertIn(food, ([["butter", True]], []))
        phone.wait_for_selector("#revengeText:text('Next throw in')")

    def test_the_big_screen_checks_every_throw(self):
        h = self.ready(4, "rumble", revenge=True)
        r = h.evaluate("""async out => { const { throwFood } = await import('./js/extras.js'), x = __game, P = [...x.players.values()], p = P[0], v = { w: 520, h: 512 };
          x.startMatch(); until('play'); const go = m => throwFood(p, m, x.api, x.game, v, p.name, '#fff'), good = { k: 'tomato', x: 0, y: 0 };
          const alive = go(good); p.x = -470; p.y = 0; x.run(.05); const early = go(good); p.bot = false; p.connected = true; p.seen = 1e15; x.run(1);
          const bad = [{ k: 'bomb', x: 0, y: 0 }, { k: 'tomato', x: NaN, y: 0 }, { k: 'tomato', x: Infinity, y: 0 }, { k: 'tomato', x: '0', y: 0 }, { k: 'tomato' }, { k: 'constructor', x: 0, y: 0 }, { k: 'tomato', x: [1], y: {} }].map(go);
          const first = go({ k: 'tomato', x: 40, y: -9 }), f = x.food.at(-1), inside = Math.hypot(f.x, f.y) <= 430, second = go(good);
          x.extras.revenge = false; p.throwAt = 0; const off = go(good); x.extras.revenge = true;
          x.toLobby(); const lobby = go(good); return { alive, early, bad, first, inside, second, off, lobby, left: x.food.length }; }""")
        self.assertEqual(r, {"alive": False, "early": False, "bad": [False] * 7, "first": True, "inside": True, "second": False, "off": False, "lobby": False, "left": 0})

    def test_a_slow_tv_still_arms_the_phone(self):
        h = self.ready(3, "rumble", revenge=True)
        phone = self.join(h)
        h.evaluate("__game.startMatch(); until('play'); window.requestAnimationFrame = () => 0")
        h.evaluate("const s = [...__game.players.values()].find(p => p.name === 'Sam'); s.x = -470; s.y = 0; __game.run(.2)")
        h.wait_for_timeout(1100)  # the clock on the wall has moved on, the game has not
        self.assertTrue(phone.is_hidden("#revenge"))
        h.evaluate("__game.run(1)")
        phone.wait_for_selector("#revenge")

    def test_tomato_pushes_and_butter_slides(self):
        h = self.ready(3, "rumble", revenge=True)
        r = h.evaluate("""async () => { const { food, slicks, gripOf, clearFood } = await import('./js/extras.js'), x = __game, P = [...x.players.values()]; x.startMatch(); until('play');
          for (const p of P) { p.bot = false; p.connected = true; p.seen = p.goneAt = 1e15; }
          const [a, b, by] = P; a.x = 60; a.y = 0; b.x = -200; b.y = 0; by.x = 0; by.y = 250; for (const p of P) p.vx = p.vy = 0;
          food.push({ kind: 'tomato', by, name: 'x', color: '#fff', t: 1.04, x: 20, y: 0, sx: 0, sy: 600, spin: 0 }); x.run(.05);
          const push = a.vx, calm = Math.hypot(b.vx, b.vy); a.vx = 0; const before = gripOf(b);
          food.push({ kind: 'butter', by, name: 'x', color: '#fff', t: 1.04, x: b.x, y: b.y, sx: 0, sy: 600, spin: 0 }); x.run(.05); const on = gripOf(b), still = Math.hypot(b.vx, b.vy);
          b.x = 200; b.y = -250; x.run(4.8); return { push, calm, before, on, still, gone: slicks.length }; }""")
        self.assertGreater(r["push"], 120)
        self.assertLess(r["push"], 320)
        self.assertEqual((r["calm"], r["before"], r["still"], r["gone"]), (0, 1, 0, 0))
        self.assertLess(r["on"], .5)

    def test_revenge_never_stalls_a_round(self):
        for game in ("rumble", "pepper"):
            for n in (3, 8):
                with self.subTest(game=game, players=n):
                    h = self.ready(n, game, revenge=True)
                    r = h.evaluate("""() => { const x = __game; let thrown = 0, left = 0, long = 0;
                      for (let k = 0; k < 6; k++) { x.toLobby(); x.startMatch(); until('play'); let t = 0, was = 0; while (x.phase === 'play' && t < 200) { x.run(.05); t += .05; if (x.food.length > was) thrown++; was = x.food.length; } left += x.food.length + x.slicks.length; long += t >= 200; }
                      return { thrown: thrown > 0, left, long }; }""")
                    self.assertEqual(r, {"thrown": True, "left": 0, "long": 0})
                    h.close()

    def test_phone_screens_fit(self):
        h = self.ready(3, "rumble", revenge=True)
        phone = self.join(h)
        h.evaluate("__game.startMatch()")
        self.assertTrue(h.evaluate(self.OUT, "Sam"))
        phone.wait_for_selector("#revenge")
        h.evaluate("window.requestAnimationFrame = () => 0")  # hold the match here while the sizes are checked
        phone.bring_to_front()
        for w, hh in ((390, 844), (375, 667), (360, 600), (320, 568), (844, 390), (740, 360), (667, 375)):
            phone.set_viewport_size({"width": w, "height": hh})
            with self.subTest(size=(w, hh)):
                r = phone.evaluate("""() => { const pad = document.querySelector('#pad'), b = s => document.querySelector(s).getBoundingClientRect(), foot = b('#emoteBar'), map = b('#map');
                  const inside = [...document.querySelectorAll('#revenge *, #emoteBar button')].every(e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; });
                  const text = [...document.querySelectorAll('.ammo button')].every(e => e.scrollWidth <= e.clientWidth + 1);
                  return { inside, text, scroll: pad.scrollHeight <= pad.clientHeight + 1, map: map.width > 150, round: Math.abs(map.width - map.height) < 1 }; }""")
                self.assertEqual(r, {"inside": True, "text": True, "scroll": True, "map": True, "round": True})

    def test_big_screen_fits_extras_and_missions(self):
        h = self.ready(8, missions=True)
        h.evaluate("document.querySelector('#extraBtn').click()")
        for w, hh in ((960, 540), (1024, 600), (1280, 720), (1920, 1080), (3840, 2160)):
            h.set_viewport_size({"width": w, "height": hh})
            with self.subTest(size=(w, hh)):
                r = h.evaluate("(() => { const e = document.querySelector('#extras'), r = e.getBoundingClientRect(); return [r.top >= 0, r.bottom <= innerHeight, e.scrollHeight <= e.clientHeight + 1]; })()")
                self.assertEqual(r, [True, True, True])
        h.click("#extras [data-x=revenge]")
        h.click("#extraDone")
        for w, hh in ((960, 540), (1280, 720), (1920, 1080)):
            h.set_viewport_size({"width": w, "height": hh})
            with self.subTest(size=(w, hh), screen="lobby"):
                self.assertTrue(h.evaluate("(() => { const b = [...document.querySelectorAll('.row button')]; return b.every(e => e.scrollWidth <= e.clientWidth && Math.abs(e.offsetTop - b[0].offsetTop) < 2); })()"))
        h.evaluate("__game.startMatch(); until('secrets'); __game.run(6)")
        h.evaluate("document.querySelectorAll('.secrets .rows b').forEach(b => b.textContent = 'Sir Scrambles W'); document.querySelectorAll('.secrets .rows span').forEach(b => b.textContent = 'Stay in longer than Sir Scrambles W')")
        for w, hh in ((960, 540), (1280, 720), (1920, 1080), (3840, 2160)):
            h.set_viewport_size({"width": w, "height": hh})
            with self.subTest(size=(w, hh), screen="missions"):
                r = h.evaluate("(() => { const e = document.querySelector('#board'), cut = [...e.querySelectorAll('.rows span')].filter(s => s.scrollHeight > s.parentElement.clientHeight || s.scrollWidth > s.clientWidth + 1).length; const o = document.querySelector('#quit').getBoundingClientRect(), hit = [...e.querySelectorAll('.rows li')].some(l => { const r = l.getBoundingClientRect(); return r.bottom > o.top && r.left < o.right; }); return [e.scrollHeight <= e.clientHeight + 1, cut, hit, e.querySelector('.rows li').offsetHeight > 30]; })()")
                self.assertEqual(r, [True, 0, False, True])


if __name__ == "__main__":
    unittest.main()
