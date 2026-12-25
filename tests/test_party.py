"""Party Mode, music, phone sounds and the ways out of a match."""
import unittest

import test_eggcade
from test_eggcade import BASE


class Party(unittest.TestCase):
    setUpClass = classmethod(test_eggcade.Eggcade.setUpClass.__func__)
    tearDownClass = classmethod(test_eggcade.Eggcade.tearDownClass.__func__)
    setUp = test_eggcade.Eggcade.setUp
    tearDown = test_eggcade.Eggcade.tearDown
    host = test_eggcade.Eggcade.host
    join = test_eggcade.Eggcade.join

    UNTIL = "window.until = (phase, max = 900) => { for (let t = 0; t < max && __game.phase !== phase; t += .1) __game.run(.1); return __game.phase === phase; };"
    # Count the sounds a page starts, by the oscillators it creates.
    COUNT_SOUND = """window.__osc = 0; const make = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () { __osc++; return make.call(this); };"""

    def party_host(self, bots=0):
        h = self.host()
        h.evaluate(self.UNTIL)
        h.evaluate("n => { __game.setPicked('party'); for (let i = 0; i < n; i++) __game.addBot(); }", bots)
        return h

    def test_lobby_opens_on_party_mode(self):
        h = self.context.new_page()
        h.goto(BASE + "host.html?local=1")
        h.wait_for_function("!!window.__joinUrl")
        h.click("#open")
        self.assertTrue(h.is_visible("[data-g=party].on"))
        self.assertEqual(h.inner_text("#target"), "5 games")
        h.click("#target")
        self.assertEqual(h.inner_text("#target"), "8 games")

    def test_plan_is_varied_and_ends_on_a_free_for_all(self):
        h = self.host()
        bad = h.evaluate("""async () => {
          const { planParty } = await import('./js/party.js'), { GAMES } = await import('./js/games/index.js');
          const bad = [];
          for (const people of [2, 3, 8, 12]) for (const n of [3, 5, 8]) for (let i = 0; i < 60; i++) {
            const run = planParty(n, people), want = Math.min(n, people > 2 ? 8 : 7);
            const back = run.some((id, k) => k && GAMES[id].teams && GAMES[run[k-1]].teams);
            if (run.length !== want || new Set(run).size !== want || back || !['rumble','crumbs','pepper'].includes(run.at(-1)) || (people < 3 && run.includes('rotten'))) bad.push([people, n, run]);
          }
          const first = planParty(3, 4), second = planParty(5, 4, first);
          if (second.some(id => first.includes(id))) bad.push(['repeats', first, second]);
          return bad;
        }""")
        self.assertEqual(bad, [])

    def test_points_for_places_ties_teams_and_nobody(self):
        h = self.host()
        r = h.evaluate("""async () => {
          const { award } = await import('./js/party.js');
          const P = 'abcd'.split('').map((pid, i) => ({ pid, r: [9, 5, 5, 1][i] }));
          const g = (game, winners, times) => [...award(game, {}, P, winners, times).values()].map(v => [v.place, v.gain]);
          const solo = { rank: (c, p) => p.r };
          return [g(solo, [P[0]]), g(solo, [P[0]], 2), g({ teams: ['x', 'y'] }, [P[0], P[2]]), g({ rank: () => 0 }, []), g(solo, [P[3]])];
        }""")
        self.assertEqual(r, [
            [[1, 10], [2, 7], [2, 7], [4, 3]], [[1, 20], [2, 14], [2, 14], [4, 6]],
            [[1, 10], [2, 4], [1, 10], [2, 4]], [[None, 3]] * 4,
            [[2, 7], [3, 5], [3, 5], [1, 10]]])

    def test_points_reach_further_down_a_crowd(self):
        h = self.party_host(2)
        r = h.evaluate("""async () => { const { award } = await import('./js/party.js'), P = n => Array.from({ length: n }, (_, i) => ({ pid: i, n: -i }));
          return [8, 12].map(n => { const l = P(n); return [...award({ rank: (_, p) => p.n }, null, l, [l[0]]).values()].map(a => a.gain); }); }""")
        self.assertEqual(r, [[10, 7, 5, 3, 2, 1, 1, 1], [10, 8, 7, 6, 5, 4, 3, 3, 2, 2, 1, 1]])

    def test_whole_party_scores_add_up(self):
        for n in (2, 8, 12):
            with self.subTest(players=n):
                h = self.party_host(n)
                r = h.evaluate("""() => {
                  const x = __game, sums = {}, played = [];
                  x.startMatch();
                  const run = [...x.partyRun];
                  while (until('board')) {
                    played.push(x.game.id);
                    for (const p of x.players.values()) if (!p.temp) { sums[p.pid] = (sums[p.pid] || 0) + p.gain; if (sums[p.pid] !== p.score) return 'score mismatch'; }
                    for (let i = 0; i < 120 && x.phase === 'board'; i++) x.run(.1);
                    if (x.phase === 'matchEnd') break;
                  }
                  return { same: played.join() === run.join(), phase: x.phase, podium: document.querySelector('#result').innerText, top: Math.max(...Object.values(sums)) };
                }""")
                self.assertTrue(r["same"])
                self.assertEqual(r["phase"], "matchEnd")
                self.assertIn(f"{r['top']} points", r["podium"])
                self.assertTrue(h.is_hidden("#board"))
                h.click("#again")
                self.assertEqual(h.evaluate("__game.phase"), "tour")

    def test_scoreboard_fits_twelve(self):
        h = self.party_host(12)
        h.evaluate("__game.startMatch(); until('board'); __game.run(4)"); self.assertEqual(h.locator("#board .rows li").count(), 12)
        for w, hh in ((960, 540), (1280, 720), (1920, 1080)):
            h.set_viewport_size({"width": w, "height": hh}); h.wait_for_timeout(900)
            self.assertTrue(h.evaluate("(() => { const b = document.querySelector('#board'), l = [...b.querySelectorAll('.rows li')]; return b.scrollHeight <= b.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1 && l.every(e => e.getBoundingClientRect().height >= 17); })()"), (w, hh))

    def test_scoreboard_fits_escapes_names_and_can_be_skipped(self):
        h = self.party_host(8)
        h.evaluate("[...__game.players.values()][0].name = '<img src=x>WWWW'")
        h.evaluate("__game.startMatch(); until('board'); __game.run(4)")
        self.assertEqual(h.locator("#board .rows img").count(), 0)
        self.assertTrue(h.evaluate("(() => { const b = document.querySelector('#board'); return b.scrollHeight <= b.clientHeight + 1 && b.scrollWidth <= b.clientWidth + 1; })()"))
        self.assertTrue(h.is_visible("#board aside.in"))
        h.click("#skip")
        self.assertEqual(h.evaluate("[__game.phase, __game.round]"), ["countdown", 2])

    def test_phone_shows_place_and_points_and_first_player_can_skip(self):
        h = self.party_host()
        p = self.join(h)
        q = self.join(h, "Lee")
        h.wait_for_function("__game.players.size === 2")
        h.evaluate("__game.addBot(); __game.startMatch(); until('board')")
        p.wait_for_function("/\\+\\d+ point/.test(document.querySelector('#big').textContent)")
        self.assertTrue(q.is_hidden("#skipBtn"))
        p.click("#skipBtn")
        h.wait_for_function("__game.phase === 'countdown' && __game.round === 2")

    def test_big_screen_exit_pauses_then_returns_to_lobby(self):
        h = self.party_host(3)
        self.assertTrue(h.is_hidden("#quit"))
        h.evaluate("__game.startMatch(); until('play'); __game.run(.2)")
        h.click("#quit")
        t = h.evaluate("__game.api.playT")
        h.evaluate("__game.run(2)")
        self.assertEqual(h.evaluate("__game.api.playT"), t)
        h.click("#resume")
        h.evaluate("__game.run(.5)")
        self.assertGreater(h.evaluate("__game.api.playT"), t)
        h.keyboard.press("Escape")
        self.assertTrue(h.is_visible("#menu"))
        h.click("#toRoom")
        self.assertEqual(h.evaluate("__game.phase"), "lobby")
        self.assertTrue(h.is_visible("#lobby"))
        self.assertTrue(h.is_hidden("#menu"))

    def test_phone_leaves_a_bot_fills_in_and_the_player_can_come_back(self):
        h = self.party_host()
        self.join(h)
        q = self.join(h, "Lee")
        h.wait_for_function("__game.players.size === 2")
        h.evaluate("__game.setPicked('crumbs'); __game.addBot(); __game.startMatch(); __game.run(6.5); [...__game.players.values()][1].score = 1")
        q.click("#menuBtn")
        self.assertTrue(q.is_hidden("#endMatch"))
        q.click("#quitBtn")
        q.wait_for_selector("#joinBtn")
        h.wait_for_function("[...__game.players.values()][1].bot")
        t = h.evaluate("__game.api.playT")
        h.evaluate("__game.run(1)")
        self.assertGreater(h.evaluate("__game.api.playT"), t)  # nobody waits
        q.wait_for_timeout(500)
        q.click("#joinBtn")
        h.wait_for_function("(p => !p.bot && !p.temp && p.connected && p.score === 1)([...__game.players.values()][1])")

    def test_last_person_leaving_ends_the_match(self):
        h = self.party_host()
        p = self.join(h)
        h.wait_for_function("__game.players.size === 1")
        h.evaluate("__game.addBot(); __game.addBot(); __game.startMatch(); until('play')")
        p.click("#menuBtn")
        p.click("#quitBtn")
        h.wait_for_function("__game.phase === 'lobby' && __game.players.size === 2")

    def test_only_the_first_player_can_end_the_match(self):
        h = self.party_host()
        p = self.join(h)
        h.wait_for_function("__game.players.size === 1")
        q = self.join(h, "Lee")
        h.wait_for_function("__game.players.size === 2")
        h.evaluate("__game.addBot(); __game.startMatch(); until('play')")
        q.evaluate("document.querySelector('#endMatch').click()")
        q.wait_for_timeout(200)
        self.assertNotEqual(h.evaluate("__game.phase"), "lobby")
        p.click("#menuBtn")
        p.click("#endMatch")
        h.wait_for_function("__game.phase === 'lobby'")

    def test_phone_plays_hits_but_never_gives_away_the_rotten_egg(self):
        h = self.party_host()
        p = self.join(h, init=self.COUNT_SOUND)
        h.wait_for_function("__game.players.size === 1")
        p.wait_for_selector("#addBotBtn")
        self.assertGreater(p.evaluate("__osc"), 0)  # its egg says hello
        h.evaluate("__game.setPicked('rotten'); for (let i = 0; i < 3; i++) __game.addBot(); __game.startMatch(); __game.run(6)")
        p.wait_for_timeout(300)
        before = p.evaluate("__osc")
        h.evaluate("(p => __game.api.send(p, { t: 'fx', text: 'You got spoiled! Pass it on', buzz: [90, 50, 90] }))([...__game.players.values()][0])")
        p.wait_for_function("document.querySelector('#big').textContent.includes('spoiled')")
        self.assertEqual(p.evaluate("__osc"), before)
        h.evaluate("(p => __game.api.send(p, { t: 'hit', k: 1 }))([...__game.players.values()][0])")
        p.wait_for_function("n => __osc > n", arg=before)
        p.click("#menuBtn")
        p.click("#menuSound")
        self.assertIn("off", p.inner_text("#menuSound"))
        # and the real message carries no sound name
        self.assertNotIn("s:", h.evaluate("fetch('js/games/rotten.js').then(r => r.text()).then(t => t.match(/You got spoiled.*/)[0])"))

    def test_rotten_egg_tells_each_phone_its_role_before_anyone_can_move(self):
        h = self.party_host()
        p = self.join(h)
        h.wait_for_function("__game.players.size === 1")
        h.evaluate("""() => { const x = __game; x.setPicked('rotten'); for (let i = 0; i < 3; i++) x.addBot(); x.startMatch(); until('play');
          const P = [...x.players.values()]; for (const q of P) q.rot = q === P[1]; x.G.zero = P[1]; x.api.sync();
          window.at = P.map(q => [q.x, q.y]); x.api.tryDash(P[0]); x.run(4); }""")
        p.wait_for_function("document.querySelector('#word').textContent.includes('fresh')")
        self.assertTrue(h.evaluate("[...__game.players.values()].every((q, i) => Math.hypot(q.x - at[i][0], q.y - at[i][1]) < 2)"))
        self.assertEqual(h.evaluate("__game.G.stage"), "hide")
        # a bump spoils a moment later, every phone hears it, and the role stays on the spoiled phone
        got = h.evaluate("""() => { const x = __game, P = [...x.players.values()], heard = [], send = x.api.send;
          x.run(2.2); for (const q of P) q.bot = false;
          P[1].rotT = 0; x.api.send = (q, m) => heard.push([P.indexOf(q), m.t, m.s || '']);
          x.game.onBump(x.api, P[0], P[1]); const early = P[0].rot; for (let i = 0; i < 60 && !P[0].rot; i++) x.game.step(x.api, 1 / 60, P);
          x.api.send = send; x.api.sync(); return [x.G.stage, early, P[0].rot, heard]; }""")
        self.assertEqual(got[:3], ["hunt", False, True])
        self.assertEqual(sorted(m[0] for m in got[3] if m[1] == "buzz" and m[2] == "check"), [0, 1, 2, 3])
        p.wait_for_function("document.querySelector('#word').textContent.includes('rotten')")
        self.assertTrue(p.is_visible("#word"))

    def test_chef_song_fits_every_turn(self):
        h = self.party_host(3)
        got = h.evaluate("""() => { const x = __game; x.setPicked('chef'); x.startMatch(); until('play');
          const verses = new Map(); let bad = 0;
          for (let i = 0; i < 1200; i++) { x.G.done = null; for (const p of x.players.values()) p.x = -500; x.G.time = 50; x.run(1 / 60);
            const c = x.game.chant(x.api);
            if (!!c === (x.G.mode === 'look')) bad++;
            if (c) { const v = verses.get(c.id) || []; if (v.length && c.at < v[v.length - 1]) bad++; v.push(c.at); verses.set(c.id, v); } }
          const done = [...verses.values()].slice(0, -1);
          return [bad, done.length, done.every(v => v[v.length - 1] > .97 && v[v.length - 1] <= 1.02)]; }""")
        self.assertEqual(got[0], 0)
        self.assertGreater(got[1], 2)
        self.assertTrue(got[2])

    def test_music_plays_stops_for_the_chef_and_can_be_turned_off(self):
        self.context.add_init_script(self.COUNT_SOUND)
        h = self.party_host(3)
        h.wait_for_function("__osc > 10")
        h.click("#music")
        h.wait_for_timeout(250)
        n = h.evaluate("__osc")
        h.wait_for_timeout(1000)
        self.assertLess(h.evaluate("__osc") - n, 12)  # the band starts 30 or more a second; bots bumping in the lobby may still bonk
        h.click("#music")
        h.wait_for_function("n => __osc > n", arg=n)
        # hold the chef's stare so nothing but the band could make a sound
        h.evaluate("__game.setPicked('chef'); __game.startMatch(); until('play'); __game.G.mode = 'look'; __game.G.t = -30; __game.G.len = 1e9;")
        h.evaluate("for (const p of __game.players.values()) { p.bot = false; p.connected = true; p.seen = 1e15; }")
        h.wait_for_timeout(300)
        n = h.evaluate("__osc")
        h.wait_for_timeout(500)
        self.assertEqual(h.evaluate("__osc"), n)


if __name__ == "__main__":
    unittest.main()
