"""Offline browser regressions. Run with python3 -m unittest discover -s tests."""
import base64
import mimetypes
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://localhost:8765/"


def local_file(route):
    url = urlsplit(route.request.url)
    path = (ROOT / url.path.lstrip("/")).resolve()
    if url.netloc == "localhost:8765" and ROOT in path.parents and path.is_file():
        route.fulfill(body=path.read_bytes(), content_type=mimetypes.guess_type(str(path))[0])
    else:
        route.abort()


class Eggcade(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={"width": 1280, "height": 720})
        self.context.route("**/*", local_file)
        self.context.set_default_timeout(4500)
        self.errors = []
        self.context.on("weberror", lambda error: self.errors.append(str(error.error)))

    def tearDown(self):
        self.context.close()
        self.assertEqual(self.errors, [])

    def host(self, local=True):
        page = self.context.new_page()
        page.goto(BASE + ("host.html?local=1" if local else "host.html"))
        page.wait_for_function("!!window.__joinUrl")
        page.click("#open")
        page.evaluate("Object.keys(__game.GAMES).forEach(id => __game.explained.add(id))")  # as if everybody knows the rules; the first-time card has its own tests
        page.evaluate("__game.setPicked('rumble')")  # the lobby opens on Party Mode; these tests are about single games
        return page

    def join(self, h, name="Sam", init=""):
        phone = self.context.new_page()
        phone.set_viewport_size({"width": 375, "height": 667})
        if init:
            phone.add_init_script(init)
        phone.goto(h.evaluate("__joinUrl"))
        phone.fill("#name", name)
        phone.click("#joinBtn")
        return phone

    def test_dash_tracks_partial_input_and_respects_cooldown(self):
        result = self.host().evaluate("""() => {
          const x = __game, p = x.addBot();
          p.bot = false;
          return [.25, .5, .8, 1, -.8].map(dx => {
            Object.assign(p, {cd:0, vx:0, vy:0, x:dx*100, y:0, in:{x:dx, y:0, t:performance.now()}});
            x.api.tryDash(p); x.api.tryDash(p);
            return Math.round(p.vx);
          });
        }""")
        self.assertEqual(result, [680, 680, 680, 680, -680])

    def test_last_phone_leaves_tennis(self):
        h = self.host()
        p = self.join(h)
        q = self.join(h, "Lee")
        h.click('[data-g="tennis"]')
        h.click("#start")
        p.close()
        q.close()
        h.wait_for_function("[...__game.players.values()].every(p => !p.connected)")
        h.evaluate("__game.run(130)")
        self.assertEqual(h.evaluate("__game.phase"), "lobby")
        self.assertTrue(h.is_visible("#bot"))

    def test_no_disconnected_champion(self):
        h = self.host()
        scores = h.evaluate("""() => {
          const x=__game;
          x.setPicked('chef');
          const p=x.addBot(); x.addBot(); x.addBot();
          x.startMatch(); x.run(6);
          Object.assign(p,{bot:false, connected:false, x:510});
          x.run(.1);
          return p.score;
        }""")
        self.assertEqual(scores, 0)

    def test_midround_join_preserves_active_bots(self):
        h = self.host()
        h.evaluate("""() => {
          const x=__game;
          x.setPicked('curling');
          for(let i=0;i<12;i++) x.addBot();
          x.startMatch(); x.run(7);
        }""")
        p = self.join(h)
        p.wait_for_selector("#me:text('Sam')")
        self.assertTrue(h.evaluate("__game.G.order.every(p => __game.players.has(p.pid))"))
        h.evaluate("__game.run(110); if (__game.phase === 'matchEnd') __game.startMatch()")  # with twelve, one round is the whole match
        self.assertTrue(h.evaluate("[...__game.players.values()].some(p => p.name==='Sam' && !p.spectator)"))
        self.assertEqual(h.evaluate("__game.players.size"), 12)

    def test_joystick_does_not_prompt_for_motion(self):
        h = self.host()
        p = self.join(h, init="""window.asked=0;
          DeviceOrientationEvent.requestPermission=async()=>{window.asked++;return 'denied'}""")
        p.click("#stickBtn")
        p.click("#readyBtn")
        self.assertEqual(p.evaluate("asked"), 0)
        self.assertNotIn("tilt", p.inner_text("#big").lower())

    def test_denied_motion_explains_the_way_back(self):
        h = self.host()
        p = self.join(h, init="DeviceOrientationEvent.requestPermission=async()=>'denied'")
        p.click("#tiltBtn")
        p.wait_for_selector("#motionHelp[open]")
        self.assertIn("close the whole app", p.inner_text("#motionHelp"))
        p.click("#motionStick")
        self.assertFalse(p.is_visible("#motionHelp"))
        self.assertTrue(p.is_visible("#stick"))
        self.assertTrue(h.evaluate("[...__game.players.values()].some(x => x.name==='Sam')"))
        self.assertIsNone(p.evaluate("localStorage.getItem('yolk-mode')")) # the next visit offers tilt again

    def test_storage_blocked(self):
        h = self.host()
        p = self.join(h, init="""for(const k of ['sessionStorage','localStorage'])
          Object.defineProperty(window,k,{get(){throw new DOMException('blocked','SecurityError')}})""")
        self.assertEqual(p.input_value("#room"), h.inner_text("#code").replace("\n",""))
        p.wait_for_selector("#addBotBtn")

    def test_lobby_description_has_room(self):
        h = self.host()
        h.click('[data-g="rotten"]')
        h.evaluate("for(let i=0;i<12;i++)document.querySelector('#bot').click()")
        self.assertTrue(h.evaluate("blurb.offsetHeight >= blurb.scrollHeight - 1"))

    def test_start_screen_owns_focus(self):
        h = self.context.new_page()
        h.goto(BASE + "host.html?local=1")
        if h.evaluate("document.activeElement === document.body"):
            h.keyboard.press("Tab")
        self.assertEqual(h.evaluate("document.activeElement.id"), "open")
        h.keyboard.press("Enter")
        self.assertTrue(h.evaluate("document.activeElement.matches('#games button')"))

    def test_landscape_controls_accessible(self):
        h = self.host()
        p = self.join(h)
        p.click("#addBotBtn")
        p.wait_for_selector("#startBtn")
        p.set_viewport_size({"width":667,"height":375})
        for selector in ["#modeBtn", "#gameSel", "#addBotBtn", "#startBtn"]:
            rect = p.locator(selector).bounding_box()
            self.assertLessEqual(rect["y"] + rect["height"], 375, selector)

    def test_sudden_death_cannot_stall(self):
        h = self.host()
        self.assertLess(h.evaluate("""() => {
          const x=__game; const a=x.addBot(), b=x.addBot();
          a.bot=b.bot=false;
          x.startMatch(); x.run(6);
          a.x=-40; b.x=40; a.y=b.y=0;
          x.run(80); return x.api.playT;
        }"""), 70)

    def test_offline_then_retry(self):
        # Use real PeerJS and RTC data channels. Replace only public signaling and ICE servers.
        self.context.add_init_script(path=ROOT / "tests" / "signaling.js")
        h = self.host(local=False)
        p = self.context.new_page()
        p.goto(h.evaluate("__joinUrl"))
        p.evaluate("window.offline = true")
        p.click("#joinBtn")
        p.wait_for_selector("#wait")
        p.evaluate("window.offline = false")
        p.wait_for_selector("#addBotBtn", timeout=9000)
        p.keyboard.down("d")
        h.wait_for_function("[...__game.players.values()].some(p => p.in.x===1)")
        p.keyboard.up("d")
        p.reload()
        p.click("#joinBtn")
        p.wait_for_selector("#addBotBtn")
        self.assertEqual(h.evaluate("__game.players.size"), 1)

    def test_all_twelve_seats_fit_at_720p(self):
        h = self.host()
        h.click('[data-g="rotten"]')
        h.evaluate("for(let i=0;i<12;i++)document.querySelector('#bot').click()")
        self.assertTrue(h.evaluate("""document.querySelector('#list').getBoundingClientRect().bottom
           <= document.querySelector('.row').getBoundingClientRect().top"""))

    def test_controller_text_clear_of_dial(self):
        h = self.host()
        p = self.join(h, init="localStorage.setItem('yolk-mode','stick')")
        p.wait_for_selector("#addBotBtn")
        for w, height in [(375, 667), (667, 375), (390, 844)]:
            p.set_viewport_size({"width":w, "height":height})
            self.assertTrue(p.evaluate("""() => {
              const box = s => document.querySelector(s).getBoundingClientRect();
              return box('#knob').right <= box('#avatar').left && box('#ring').bottom <= box('#big').top;
            }"""), (w, height))

    def test_prefilled_link_goes_straight_to_form(self):
        h = self.host()
        p = self.context.new_page()
        p.goto(h.evaluate("__joinUrl"))
        self.assertTrue(p.is_visible("#name"))
        self.assertTrue(p.is_visible("#room"))
        self.assertFalse(p.is_visible("#scanBtn"))

    def test_roles_hidden_in_preview_and_from_spectators(self):
        h = self.host()
        h.click('[data-g="rotten"]')
        shown = h.evaluate("""() => {
          const ctx = document.querySelector('canvas').getContext('2d');
          const words = [];
          const fill = ctx.fillText;
          ctx.fillText = text => words.push(text);
          __game.GAMES.rotten.drawTop(__game.api, ctx, 0);
          ctx.fillText = fill;
          return words;
        }""")
        self.assertFalse(shown)
        h.evaluate("__game.addBot(); __game.addBot(); __game.startMatch(); __game.run(6)")
        p = self.join(h)
        p.wait_for_selector("#me:text('Sam')")
        self.assertNotIn(p.inner_text("#status"), ["Fresh", "Rotten 🤢"])

    def test_lobby_panel_fits_tv_screens_with_eight_and_twelve_players(self):
        for people in (8, 12): self.lobby_fits(people)

    def lobby_fits(self, people):
        h = self.host()
        h.evaluate("n => { for (let i = 0; i < n; i++) document.querySelector('#bot').click(); if (document.querySelector('#invite').hidden) document.querySelector('#qr').click() }", people)
        for w, hh in ((960, 540), (960, 500), (1024, 600), (1280, 720), (1600, 900), (1920, 1080), (2560, 1440), (3840, 2160)):
            h.set_viewport_size({"width": w, "height": hh})
            for game in ("party", "rotten"):
                h.evaluate("id => __game.setPicked(id)", game)
                with self.subTest(people=people, size=(w, hh), game=game):
                    top, list_end, edge, invite = h.evaluate("""() => { const r = s => document.querySelector(s).getBoundingClientRect();
                      return [r('.row').top, r('#list').bottom, r('#lobby').left, r('#invite').right]; }""")
                    self.assertLessEqual(list_end, top + 1)
                    self.assertLessEqual(abs(edge - invite), 1)

    def test_high_contrast_tv_keeps_colours_and_a_scannable_code(self):
        ctx = self.browser.new_context(viewport={"width": 960, "height": 540}, forced_colors="active")
        self.addCleanup(ctx.close)
        ctx.route("**/*", local_file)
        h = ctx.new_page()
        h.goto(BASE + "host.html?local=1")
        h.wait_for_function("!!window.__joinUrl")
        h.click("#open")
        css = "s => getComputedStyle(document.querySelector(s)).backgroundColor"
        self.assertEqual(h.evaluate(css, "#largeQR"), "rgb(255, 255, 255)")
        self.assertEqual(h.evaluate(css, "#games .on"), "rgb(255, 207, 50)")
        self.assertTrue(h.evaluate("document.querySelector('#largeQR img').naturalWidth > 0"))

    def test_nothing_stops_you_at_the_edge_of_the_pan(self):
        h = self.host()
        got = h.evaluate("""() => { const x = __game; x.addBot(); x.addBot(); x.addBot(); const P = [...x.players.values()], out = [];
          for (const p of P) { p.bot = false; p.connected = true; p.seen = 1e15; }
          Object.assign(P[0], { x: 0, y: 425, vx: 0, vy: 200 }); x.run(.3); out.push(P[0].fall >= 0);          // the lobby lets you fall
          x.run(1.4); out.push(P[0].fall < 0 && P[0].alive && Math.hypot(P[0].x, P[0].y) < 300);                 // and puts you back
          x.startMatch(); for (let i = 0; i < 99 && x.phase !== 'play'; i++) x.run(.1);
          for (const p of P) { p.bot = false; p.connected = true; p.vx = p.vy = 0; }
          Object.assign(P[0], { x: 0, y: 380 }); Object.assign(P[1], { x: 0, y: 0 }); Object.assign(P[2], { x: 200, y: 0 });
          out.push(x.game.mood(x.api, P[0]) === 'scared' && !!x.game.status(x.api, P[0]).hot && x.game.mood(x.api, P[1]) !== 'scared');
          P[0].y = 431; x.run(.05); out.push(P[0].fall >= 0 && !P[0].burn);                                      // over the edge
          x.G.panR = 180; x.run(.05); out.push(P[2].fall >= 0 && P[2].burn);                                     // on the red-hot metal
          return out; }""")
        self.assertEqual(got, [True] * 5)

    def test_rejoin_resumes_same_round_and_score(self):
        h = self.host()
        p = self.join(h)
        q = self.join(h, "Lee")
        h.click('#start')
        h.evaluate("__game.run(6); [...__game.players.values()][0].score=1")
        q.reload()
        h.wait_for_function("[...__game.players.values()].some(p=>!p.connected)")
        before = h.evaluate("__game.api.playT")
        h.evaluate("__game.run(3)")
        self.assertEqual(h.evaluate("__game.api.playT"), before)
        q.click("#joinBtn")
        q.wait_for_selector("#startBtn", state="hidden")
        h.wait_for_function("[...__game.players.values()].every(p=>p.connected)")
        h.evaluate("__game.run(.5)")
        self.assertGreater(h.evaluate("__game.api.playT"), before)
        self.assertEqual(h.evaluate("__game.players.size"), 2)
        p.wait_for_function("document.querySelector('#status').textContent.includes('1/3')")

    def test_out_of_order_input_does_not_reverse_direction(self):
        h = self.host()
        h.evaluate("""() => {
          window.channel = new BroadcastChannel("eggcade-v1-"+new URL(__joinUrl).searchParams.get("room"));
          const send = m => channel.postMessage({from:'test',to:'host',...m});
          send({kind:'hello',meta:{name:'Test'}});
          send({kind:'msg',m:{t:'i',seq:4,x:1,y:0}});
          send({kind:'msg',m:{t:'i',seq:3,x:-1,y:0}});
          send({kind:'msg',m:{t:'ready',v:true}});
        }""")
        h.wait_for_function("__game.players.get('test')?.ready")
        self.assertEqual(h.evaluate("__game.players.get('test').in.x"), 1)

    def test_rtc_one_tap_adds_only_one_bot(self):
        self.context.add_init_script(path=ROOT / "tests" / "signaling.js")
        h = self.host(local=False)
        p = self.join(h)
        p.click("#addBotBtn")
        h.wait_for_function("__game.players.size >= 2")
        self.assertEqual(h.evaluate("__game.players.size"), 2)

    def test_joystick_returns_home_after_drag(self):
        h = self.host()
        p = self.join(h, init="localStorage.setItem('yolk-mode','stick')")
        p.wait_for_selector("#addBotBtn")
        origin = p.locator("#knob").bounding_box()
        p.mouse.move(65, 130)
        p.mouse.down()
        p.mouse.move(95, 130)
        h.wait_for_function("[...__game.players.values()][0].in.x === .5")
        p.mouse.up()
        h.wait_for_function("[...__game.players.values()][0].in.x === 0")
        self.assertEqual(origin, p.locator("#knob").bounding_box())

    def test_thirteenth_player_can_exit_after_rejection(self):
        h = self.host()
        h.evaluate("for(let i=0;i<12;i++)__game.addBot().bot=false")
        p = self.join(h)
        p.wait_for_selector("#joinErr")
        self.assertIn("full", p.inner_text("#joinErr"))
        p.evaluate("dispatchEvent(new PageTransitionEvent('pagehide'))")
        self.assertEqual(h.evaluate("__game.players.size"), 12)

    def test_rematch_without_opponent_returns_to_lobby(self):
        h = self.host()
        p = self.join(h)
        q = self.join(h, "Lee")
        h.evaluate("""() => {
          const x=__game;
          x.startMatch(); x.run(6);
          const [a,b] = [...x.players.values()];
          a.score=2; b.x=500; x.run(.1);
        }""")
        p.wait_for_selector("#againBtn")
        q.close()
        h.wait_for_function("[...__game.players.values()].some(p=>!p.connected)")
        p.click("#againBtn")
        h.wait_for_selector("#lobby:not(.away)")
        self.assertTrue(h.is_disabled("#start"))

    def test_host_recovers_after_signaling_failure(self):
        self.context.add_init_script(path=ROOT / "tests" / "signaling.js")
        h = self.context.new_page()
        h.add_init_script("window.offline=true")
        h.goto(BASE + "host.html")
        h.click("#open")
        h.wait_for_selector("#toast")
        h.evaluate("window.offline=false")
        h.wait_for_function("!!window.__joinUrl", timeout=8500)
        self.assertEqual(len(h.text_content("#code")), 4)

    def test_rapid_passes_cannot_keep_pepper_alive_forever(self):
        h = self.host()
        self.assertTrue(h.evaluate("""() => {
          const x=__game;
          x.setPicked('pepper');
          for(let i=0;i<3;i++) x.addBot().bot=false;
          x.startMatch(); x.run(7);
          const k=x.G.peppers[0], players=x.api.eggs();
          for(let turn=0;turn<30 && x.G.peppers.includes(k);turn++){
            const next=players[(players.indexOf(k.holder)+1)%3];
            x.game.onBump(x.api, k.holder, next);
            x.run(1);
          }
          return !x.G.peppers.includes(k);
        }"""))

    def test_hidden_host_pauses_and_resumes_controller(self):
        h = self.host()
        p = self.join(h)
        p.click("#addBotBtn")
        h.click("#start")
        h.evaluate("""() => {
          __game.run(6);
          Object.defineProperty(document,'hidden',{configurable:true,value:true});
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        p.wait_for_function("document.querySelector('#status').textContent === 'Paused'")
        time = h.evaluate("__game.api.playT")
        h.evaluate("""() => {
          delete document.hidden;
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        h.wait_for_function(f"__game.api.playT > {time}")
        p.wait_for_function("document.querySelector('#status').textContent !== 'Paused'")

    def test_tap_only_curling_explains_both_actions(self):
        h = self.host()
        p = self.join(h)
        p.click("#addBotBtn")
        h.click('[data-g="curling"]')
        h.click('#start')
        p.wait_for_function("document.querySelector('#status').textContent === 'Egg Curling' && document.querySelector('#lobbyBar').hidden")
        self.assertNotIn("swing", p.inner_text("#big").lower())

    def test_lineup_to_preselected_lobby(self):
        p = self.context.new_page()
        p.goto(BASE + "index.html")
        self.assertEqual(p.locator("#games button").count(), 8)
        p.get_by_role("button", name="Tomato Tennis").click()
        self.assertIn("Tomato Tennis", p.inner_text("dialog[open]"))
        url = p.get_by_role("dialog").get_by_role("link", name="Host a game").get_attribute("href")
        p.goto(BASE + url + "&local=1")
        p.wait_for_function("!!window.__joinUrl")
        self.assertTrue(p.is_visible("[data-g=tennis].on"))

    def test_solo_race_and_replay(self):
        h = self.context.new_page()
        h.goto(BASE + "index.html")
        self.assertTrue(h.is_visible("a[href*='solo']"))
        h.click("a[href*='solo']")
        h.wait_for_function("window.__game?.phase==='countdown'")
        self.assertEqual(h.evaluate("__game.game.id"), "chef")
        self.assertEqual(h.evaluate("__game.players.size"), 3)
        h.evaluate("__game.run(6)")
        h.keyboard.down("Space")
        h.evaluate("__game.run(1)")
        h.keyboard.up("Space")
        self.assertGreater(h.evaluate("__game.players.get('solo').x"), -480)
        h.evaluate("__game.run(65)")
        h.click("#again")
        self.assertEqual(h.evaluate("__game.phase"), "countdown")

    def test_tied_winners_can_save_result_without_room_details(self):
        h = self.host()
        p = self.join(h, "Sam")
        p.click("#addBotBtn")
        h.evaluate("""() => {
          const x=__game; x.setPicked('crumbs'); x.startMatch(); x.run(6);
          x.G.time=0; x.G.crumbs=[]; x.G.spawn=10;
          for (const p of x.players.values()) {p.crumbs=5; p.score=2;}
          x.run(.1);
        }""")
        self.assertEqual(h.locator(".podium [data-place='1']").count(), 2)
        p.wait_for_selector("#saveResult")
        with p.expect_download() as download:
            p.click("#saveResult")
        self.assertTrue(download.value.path().read_bytes().startswith(b'\x89PNG'))
        self.assertNotIn("room=", p.inner_text("#endBar"))
        h.click("#tolobby")
        self.assertFalse(h.is_visible(".podium"))

    def test_portrait_solo_release_and_freeze_signal(self):
        mobile = self.browser.new_context(viewport={"width":390,"height":844}, has_touch=True)
        self.addCleanup(mobile.close)
        mobile.route("**/*", local_file)
        h = mobile.new_page()
        h.goto(BASE + "host.html?solo")
        h.wait_for_function("window.__game?.phase==='countdown'")
        h.evaluate("__game.run(6)")
        h.tap("#run")
        self.assertFalse(h.locator("#run").evaluate("b => b.classList.contains('held')"))
        h.evaluate("__game.G.t = __game.G.len; __game.run(.1)")
        self.assertIn("FREEZE", h.inner_text("#hud"))
        self.assertIn("Release", h.inner_text("#run"))
        h.evaluate("__game.run(3.6)")
        self.assertIn("GO", h.inner_text("#hud"))
        self.assertFalse(h.evaluate("!!window.__joinUrl"))

    def test_tv_join_code_can_be_enlarged_again(self):
        h = self.host()
        h.wait_for_selector('#invite img')
        size = h.locator('#invite img').bounding_box()
        self.assertGreater(min(size['width'],size['height']), 200)
        # Decode the rendered pixels, including the white quiet zone.
        h.add_script_tag(url=BASE + "vendor/jsQR.js")
        png = base64.b64encode(h.locator('#largeQR').screenshot()).decode()
        decoded = h.evaluate("""async src => {
            const img=new Image();
            img.src='data:image/png;base64,'+src;
            await img.decode();
            const cv=document.createElement('canvas');
            const w=cv.width=img.width, height=cv.height=img.height;
            const g=cv.getContext('2d');
            g.drawImage(img,0,0);
            return jsQR(g.getImageData(0,0,w,height).data,w,height)?.data;
        }""", png)
        self.assertEqual(decoded,h.evaluate('window.__joinUrl'))
        p = self.join(h)
        p.wait_for_selector("#addBotBtn")
        self.assertFalse(h.is_visible('#invite'))
        h.click('#qr')
        self.assertTrue(h.is_visible('#invite'))
        h.keyboard.press('Escape')
        self.assertFalse(h.is_visible('#invite'))

    def test_eight_and_twelve_tied_winners_and_native_share(self):
        for people in (8, 12): self.tied(people)

    def tied(self, people):
        h = self.host()
        h.evaluate("""n => {
          const x=__game;
          window.shared=[];
          Object.defineProperties(navigator, {
            canShare: { value:({files})=>files.length===1 },
            share: { value:async ({files})=>window.shared.push(files[0].name) }
          });
          for (let i=0; i<n; i++) x.addBot();
          x.setPicked('crumbs'); x.startMatch(); x.run(6);
          x.G.time=0; x.G.crumbs=[]; x.G.spawn=10;
          let i=0;
          for (const p of x.players.values()) {
            p.name='W'.repeat(13) + i++; p.crumbs=5; p.score=1;
          }
          x.run(.1);
        }""", people)
        self.assertEqual(h.locator(".podium [data-place='1']").count(), people)
        h.wait_for_function("document.querySelector('#saveResult').innerText.includes('Share')")
        self.assertEqual(h.evaluate("window.shared"), [])
        self.assertTrue(h.evaluate("""() => {
            const panel=document.querySelector('#result');
            return panel.scrollWidth===panel.clientWidth &&
              document.querySelector('#saveResult').getBoundingClientRect().bottom<=innerHeight;
        }"""))
        h.click('#saveResult')
        self.assertEqual(h.evaluate("window.shared"), ['eggcade.png'])

    def test_practice_every_cover_plays_its_own_game_without_a_room(self):
        h = self.context.new_page()
        for index, game in enumerate(("rumble","tennis","rotten","chef","curling","butter","pepper","crumbs")):
            with self.subTest(game=game):
                h.goto(BASE + "index.html")
                link = h.locator(f"dialog a[href*='solo'][href*='game={game}']")
                h.locator("#games button").nth(index).click()
                self.assertTrue(link.is_visible())
                link.click()
                h.wait_for_function("window.__game?.phase==='countdown'")
                self.assertEqual(h.evaluate("__game.game.id"), game)
                self.assertFalse(h.evaluate("!!window.__joinUrl"))
                h.evaluate("__game.run(6)")
                self.assertTrue(h.is_visible("#run"))
                self.assertNotIn('phone', h.inner_text('#hud').lower())
                h.evaluate("__game.run(180)")
                self.assertEqual(h.evaluate("__game.phase"), "matchEnd")
                self.assertTrue(h.is_visible("#again"))

    def test_practice_roll_drag_dash_and_release_on_blur(self):
        h = self.context.new_page()
        h.goto(BASE + "host.html?solo&game=crumbs")
        self.assertTrue(h.is_visible('#steer'))
        h.evaluate("__game.run(6)")
        h.keyboard.down("ArrowLeft")
        h.evaluate("__game.run(.1)")
        self.assertLess(h.evaluate("__game.players.get('solo').vx"), 0)
        h.keyboard.press("Space")
        self.assertGreater(h.evaluate("__game.players.get('solo').cd"), 0)
        h.evaluate("window.dispatchEvent(new Event('blur')); __game.run(.1)")
        self.assertEqual(h.evaluate("__game.players.get('solo').lastIn.x"), 0)
        r = h.locator("#steer").bounding_box()
        h.mouse.move(r['x']+r['width']/2, r['y']+r['height']/2)
        h.mouse.down()
        h.mouse.move(r['x']+r['width']/2, r['y']+r['height'])
        h.evaluate("__game.run(.1)")
        self.assertGreater(h.evaluate("__game.players.get('solo').lastIn.y"), .5)
        h.mouse.up()
        h.evaluate("__game.run(.1)")
        self.assertEqual(h.evaluate("__game.players.get('solo').lastIn.y"), 0)

    def test_practice_curling_locks_both_stages(self):
        h = self.context.new_page()
        h.goto(BASE + "host.html?solo&game=curling")
        self.assertEqual(h.evaluate("__game.game.id"), 'curling')
        h.evaluate("__game.run(7.1)")
        self.assertEqual(h.evaluate("__game.G.cur.pid"), 'solo')
        h.click('#run')
        self.assertEqual(h.evaluate("__game.G.stage"), 'power')
        h.evaluate("__game.run(.45)")
        h.keyboard.press('Space')
        self.assertEqual(h.evaluate("__game.G.stage"), 'slide')

    def test_practice_tennis_can_serve_and_return(self):
        h = self.context.new_page()
        h.goto(BASE + "host.html?solo&game=tennis")
        self.assertEqual(h.evaluate("__game.game.id"), 'tennis')
        h.evaluate("__game.run(6.4)")
        h.click("#run")
        self.assertEqual(h.evaluate("__game.G.rally"), 1)
        h.evaluate("""() => {
          const x=__game; x.G.botAt=x.G.ball.T;
          x.run(x.G.ball.T-x.G.ball.t+.03);
          x.run(x.G.ball.T-x.G.ball.t-.08);
        }""")
        h.keyboard.press("Space")
        self.assertEqual(h.evaluate("__game.G.rally"), 3)

    def test_tennis_waits_for_the_hit_window(self):
        h = self.host()
        self.assertEqual(h.evaluate("""() => {
          const x=__game; x.setPicked('tennis');
          x.addBot(); x.addBot(); x.startMatch(); x.run(6);
          const g=x.G, serve=g.hitter;
          const hot=()=>!!x.game.status(x.api,g.hitter).hot;
          const cues=[hot()];
          x.run(.3); cues.push(hot());
          x.game.onSwing(x.api,serve,.5,false); cues.push(hot());
          g.botAt=null; x.run(g.ball.T-.15); cues.push(hot());
          return cues;
        }"""), [False, True, False, True])

    def test_butter_overtime_center_is_a_draw(self):
        h = self.host()
        self.assertEqual(h.evaluate("""() => {
          const x=__game; x.setPicked('butter'); x.addBot(); x.addBot();
          x.startMatch(); x.run(6);
          Object.assign(x.G.ball,{x:0,vx:0,vy:0}); x.G.time=-20;
          x.run(.05);
          return [...x.players.values()].map(p=>p.score);
        }"""), [0,0])

    def test_curling_counts_only_real_turns(self):
        h = self.host()
        h.evaluate("""() => {
          const x=__game; x.setPicked('curling'); x.addBot(); x.addBot();
          x.startMatch(); x.run(6);
        }""")
        self.assertIn("2 to throw", h.inner_text('#hud'))
        h.evaluate("__game.run(.6)")
        self.assertIn('Next', h.evaluate("__game.game.hud(__game.api)"))

    def test_pepper_duels_and_parallel_fuses(self):
        h = self.host()
        self.assertEqual(h.evaluate("""() => {
          const x=__game; x.setPicked('pepper'); x.addBot(); x.addBot();
          x.startMatch(); x.run(7);
          const seats=x.players.size;
          x.toLobby(); x.addBot(); x.addBot(); x.startMatch(); x.run(7);
          return [seats, x.G.peppers.length];
        }"""), [2,2])

    def test_shuffle_visits_every_game_before_repeating(self):
        h = self.host()
        ids = h.evaluate("""() => {
          const x=__game; x.addBot(); x.addBot(); x.setPicked('shuffle');
          x.startMatch();
          const ids=[];
          for(let i=0;i<16;i++){
            ids.push(x.game.id);
            const game=x.game, previous=game.over;
            game.over=()=>[];
            for(let n=0;n<200&&x.phase!=='roundEnd';n++) x.run(.1); // games may start in their own way, so wait for each to really end
            game.over=previous;
            for(let n=0;n<200&&x.phase!=='countdown';n++) x.run(.1);
          }
          return ids;
        }""")
        self.assertEqual(len(set(ids[:8])), 8)
        self.assertEqual(len(set(ids[8:])), 8)
        self.assertNotEqual(ids[7],ids[8])

    def test_rtc_phone_drops_mid_round_and_takes_its_seat_back(self):
        self.context.add_init_script(path=ROOT / "tests" / "signaling.js")
        h = self.host(local=False)
        p = self.join(h)
        q = self.join(h, "Lee")
        h.wait_for_function("__game.players.size === 2")
        h.click("#start")
        h.evaluate("__game.run(6); [...__game.players.values()][1].score=1")
        q.reload()
        h.wait_for_function("[...__game.players.values()].some(p=>!p.connected)")
        h.evaluate("__game.run(1)")
        self.assertIn("Game paused", h.text_content("body"))
        q.click("#joinBtn")
        h.wait_for_function("[...__game.players.values()].every(p=>p.connected)", timeout=9000)
        before = h.evaluate("__game.api.playT")
        h.evaluate("__game.run(.5)")
        self.assertGreater(h.evaluate("__game.api.playT"), before)
        self.assertEqual(h.evaluate("[...__game.players.values()].map(p=>p.name+p.score)"), ["Sam0", "Lee1"])
        q.keyboard.down("d")
        h.wait_for_function("[...__game.players.values()][1].in.x===1")

    def test_rtc_phones_come_back_after_the_big_screen_reloads(self):
        self.context.add_init_script(path=ROOT / "tests" / "signaling.js")
        h = self.host(local=False)
        code = h.text_content("#code")
        p = self.join(h)
        p.wait_for_selector("#addBotBtn")
        h.reload()
        h.wait_for_function("!!window.__joinUrl")
        if h.is_visible("#open"):
            h.click("#open")
        self.assertEqual(h.text_content("#code"), code)
        h.wait_for_function("[...__game.players.values()].some(p=>p.name==='Sam' && p.connected)", timeout=20000)
        p.wait_for_selector("#addBotBtn")

    def test_paused_round_waits_thirty_seconds_before_the_lobby(self):
        h = self.host()
        self.join(h)
        q = self.join(h, "Lee")
        h.click("#start")
        h.evaluate("__game.run(6)")
        q.close()
        h.wait_for_function("[...__game.players.values()].some(p=>!p.connected)")
        h.evaluate("__game.run(25)")
        self.assertEqual(h.evaluate("__game.phase"), "play")
        h.evaluate("__game.run(6)")
        self.assertEqual(h.evaluate("__game.phase"), "lobby")

    def test_pepper_scoreboard_keeps_the_fuse_secret(self):
        h = self.host()
        self.assertNotRegex(h.evaluate("""() => {
          const x=__game; x.setPicked('pepper');
          for(let i=0;i<4;i++) x.addBot();
          x.startMatch(); x.run(8);
          return x.game.hud(x.api);
        }"""), r"\d+s|\d:\d\d")

    def test_hosting_guide_opens_a_real_page(self):
        page = self.context.new_page()
        page.goto(BASE + "index.html")
        page.click("footer a")
        page.wait_for_url("**/hosting.html")
        self.assertEqual(page.text_content("h1"), "Host your own copy")
        self.assertEqual(page.get_attribute("header .btn", "href"), "./")

    # ---------- release-candidate regressions ----------

    # Seat a room of stand-in "people" (bots switched to human control) that never time out,
    # and return their pids. Disconnect one with drop(pid), bring it back with back(pid).
    PEOPLE = """window.people = (game, n, bots = 0) => {
      const x = __game; x.setPicked(game);
      const ids = [];
      for (let i = 0; i < n; i++) { const p = x.addBot(); p.bot = false; p.seen = 1e15; ids.push(p.pid); }
      for (let i = 0; i < bots; i++) x.addBot();
      x.startMatch(); x.run(6.5);
      return ids;
    };
    window.drop = pid => { const p = __game.players.get(pid); p.connected = false; p.goneAt = performance.now(); };
    window.back = pid => { const p = __game.players.get(pid); p.connected = true; p.goneAt = 0; };
    window.teamOf = t => [...__game.players.values()].filter(p => p.team === t && !p.spectator);"""

    def team_host(self):
        h = self.host()
        h.evaluate(self.PEOPLE)
        return h

    def test_team_game_pauses_when_a_whole_team_drops(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game; people('tennis', 4);
          for (const p of teamOf(0)) drop(p.pid);
          x.run(.2);
          const before = [x.api.playT, JSON.stringify(x.G.score), x.G.ball && x.G.ball.t, x.G.phase];
          x.run(8);
          const after = [x.api.playT, JSON.stringify(x.G.score), x.G.ball && x.G.ball.t, x.G.phase];
          const banner = document.querySelector('#banner').textContent;
          back(teamOf(0)[0].pid); x.run(.5);
          return { before, after, banner, resumed: x.api.playT > after[0], phase: x.phase };
        }""")
        self.assertEqual(r["before"], r["after"])
        self.assertIn("Game paused", r["banner"])
        self.assertIn("Red team", r["banner"])
        self.assertTrue(r["resumed"])
        self.assertEqual(r["phase"], "play")

    def test_butter_freezes_clock_and_butter_while_a_team_is_away(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game; people('butter', 4);
          Object.assign(x.G.ball, { x: 0, y: 0, vx: 400, vy: 0 });
          for (const p of teamOf(1)) drop(p.pid);
          x.run(.1);
          const before = [x.G.time, x.G.ball.x, JSON.stringify(x.G.score)];
          x.run(10);
          return [before, [x.G.time, x.G.ball.x, JSON.stringify(x.G.score)]];
        }""")
        self.assertEqual(r[0], r[1])

    def test_team_game_plays_on_while_each_team_has_someone(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game; people('tennis', 4);
          drop(teamOf(0)[0].pid); x.run(.2);
          const t0 = x.api.playT; x.run(1);
          const oneGone = x.api.playT > t0;
          drop(teamOf(1)[0].pid); x.run(.2);
          const t1 = x.api.playT; x.run(1);
          return [oneGone, x.api.playT > t1, !!document.querySelector('#banner').textContent.match(/paused/i)];
        }""")
        self.assertEqual(r, [True, True, False])

    def test_bot_teammate_keeps_a_team_in_the_game(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game; people('tennis', 2, 2);
          const mixed = t => teamOf(t).some(p => p.bot) && teamOf(t).some(p => !p.bot);
          for (let i = 0; i < 50 && !mixed(0); i++) { x.toLobby(); x.startMatch(); x.run(6.5); } // teams are dealt at random
          const t = 0;
          for (const p of teamOf(t).filter(p => !p.bot)) drop(p.pid);
          x.run(.2); const t0 = x.api.playT; x.run(1);
          return [teamOf(t).some(p => p.bot), x.api.playT > t0];
        }""")
        self.assertEqual(r, [True, True])

    def test_spectator_with_an_old_team_does_not_hold_a_seat(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game; const ids = people('tennis', 4);
          // someone from the last round is watching this one, still carrying last round's team
          const watcher = x.addBot(); watcher.bot = false; watcher.seen = 1e15; Object.assign(watcher, { spectator: true, team: 0, alive: false });
          for (const p of teamOf(0)) drop(p.pid);
          x.run(.2); const t0 = x.api.playT; x.run(1);
          return x.api.playT === t0;
        }""")
        self.assertTrue(r)

    def test_team_pause_runs_out_to_the_lobby(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game; people('tennis', 4);
          for (const p of teamOf(1)) drop(p.pid);
          x.run(25); const mid = x.phase; x.run(6);
          return [mid, x.phase, [...x.players.values()].every(p => p.score === 0)];
        }""")
        self.assertEqual(r, ["play", "lobby", True])

    def test_solo_game_unchanged_when_one_of_three_drops(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game; const ids = people('rumble', 3);
          drop(ids[0]); x.run(.2); const t0 = x.api.playT; x.run(1);
          return x.api.playT > t0;
        }""")
        self.assertTrue(r)

    # Tennis: whenever the big screen and the phone say "swing now", a swing sent right then must count.
    SWEEP = """([tOff, motion, stretch]) => {
      const x = __game, ids = people('tennis', 2), [a, b] = ids.map(id => x.players.get(id)), G = x.G;
      const fails = [], cued = [];
      for (let t = 0; t <= 1.6; t += 0.004) {
        Object.assign(a, { tOff, lock: 0 });
        const window = 0.34 * (1 - 0.4 * stretch);
        Object.assign(G, { phase: 'fly', hitter: a, window, stretch, rally: 1, slow: 0, botAt: null,
          ball: { from: { x: 300, y: 0 }, to: { x: -360, y: 0 }, T: 1.2, t, kind: 'in', power: .5, recv: a, by: b, trail: [], bounced: true } });
        const hot = !!x.game.status(x.api, a).hot;
        if (!hot) continue;
        cued.push(t);
        x.game.onSwing(x.api, a, .6, motion);
        if (G.rally !== 2) fails.push([+t.toFixed(3), a.lock > 0 ? 'early' : 'late']);
      }
      return { fails: fails.slice(0, 5), cued: cued.length };
    }"""

    def test_tennis_swing_cue_always_means_a_swing_counts(self):
        h = self.team_host()
        for tOff in (-0.06, 0, 0.1, 0.2):
            for stretch in (0, 1):
                for motion in (True, False):
                    h.evaluate("x => { __game.toLobby(); for (const p of [...__game.players.values()]) __game.players.delete(p.pid); }")
                    r = h.evaluate(self.SWEEP, [tOff, motion, stretch])
                    with self.subTest(tOff=tOff, stretch=stretch, motion=motion):
                        self.assertEqual(r["fails"], [])
                        self.assertGreater(r["cued"], 30)

    def test_tennis_hit_clears_the_cue_and_blocks_a_second_swing(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game, ids = people('tennis', 2), [a, b] = ids.map(id => x.players.get(id)), G = x.G;
          Object.assign(G, { phase: 'fly', hitter: a, window: .34, stretch: 0, rally: 1, slow: 0, botAt: null,
            ball: { from: { x: 300, y: 0 }, to: { x: -360, y: 0 }, T: 1.2, t: 1.2, kind: 'in', power: .5, recv: a, by: b, trail: [], bounced: true } });
          x.game.onSwing(x.api, a, .6, false);
          const after = [G.rally, !!x.game.status(x.api, a).hot];
          x.game.onSwing(x.api, a, .6, false);
          return [...after, G.rally];
        }""")
        self.assertEqual(r, [2, False, 2])

    def test_tennis_swing_cue_never_says_swing_after_the_window(self):
        h = self.team_host()
        r = h.evaluate("""() => {
          const x = __game, ids = people('tennis', 2), [a, b] = ids.map(id => x.players.get(id)), G = x.G;
          const out = [];
          for (const tOff of [-0.06, 0.2]) for (const t of [0.6, 1.2 + 0.7 * tOff, 1.9]) {
            Object.assign(a, { tOff, lock: 0 });
            Object.assign(G, { phase: 'fly', hitter: a, window: .34, stretch: 0, rally: 1, slow: 0, botAt: null,
              ball: { from: { x: 300, y: 0 }, to: { x: -360, y: 0 }, T: 1.2, t, kind: 'in', power: .5, recv: a, by: b, trail: [], bounced: true } });
            out.push(!!x.game.status(x.api, a).hot);
          }
          return out;
        }""")
        self.assertEqual(r, [False, True, False, False, True, False])

    def win_match_for_sam(self, h):
        h.evaluate("""() => {
          const x = __game; x.startMatch(); x.run(6);
          const [a, b] = [...x.players.values()];
          a.score = 2; b.x = 500; x.run(.1);
        }""")

    def test_champion_still_recognised_after_rejoining_with_a_new_name(self):
        h = self.host()
        p = self.join(h)
        q = self.join(h, "Lee")
        h.wait_for_function("__game.players.size === 2")
        self.win_match_for_sam(h)
        p.wait_for_function("document.querySelector('#status').textContent === 'Champion'")
        q.wait_for_function("document.querySelector('#status').textContent === '#2'")
        p.reload()
        p.fill("#name", "Nick")
        p.click("#joinBtn")
        h.wait_for_function("[...__game.players.values()].some(p => p.name === 'Nick' && p.connected)")
        p.wait_for_function("document.querySelector('#status').textContent === 'Champion'")
        self.assertIn("You win", p.inner_text("#big"))
        # the podium and the card keep the name the match was won under
        self.assertIn("Sam", h.inner_text("#result"))
        # a newcomer who takes the free name "Sam" does not inherit the win
        r = self.join(h, "Sam")
        h.wait_for_function("__game.players.size === 3")
        r.wait_for_function("['Results', 'Watching'].includes(document.querySelector('#status').textContent)")
        self.assertNotIn("You win", r.inner_text("#big"))
        # the loser renaming keeps their place
        q.reload()
        q.fill("#name", "Leo")
        q.click("#joinBtn")
        q.wait_for_function("document.querySelector('#status').textContent === '#2'")

    def test_tied_champions_rejoin_and_rematch_clears_the_result(self):
        h = self.host()
        p = self.join(h)
        q = self.join(h, "Lee")
        h.wait_for_function("__game.players.size === 2")
        h.evaluate("""() => {
          const x = __game; x.startMatch(); x.run(6.5);
          const [a, b] = [...x.players.values()]; a.score = 2; b.score = 2;
          const over = x.game.over; x.game.over = () => [a, b]; x.run(.05); x.game.over = over;
        }""")
        self.assertEqual(h.evaluate("__game.phase"), "matchEnd")
        p.wait_for_function("document.querySelector('#status').textContent === 'Champion'")
        q.wait_for_function("document.querySelector('#status').textContent === 'Champion'")
        q.reload()
        q.fill("#name", "Leo")
        q.click("#joinBtn")
        q.wait_for_function("document.querySelector('#status').textContent === 'Champion'")
        p.click("#againBtn")
        h.wait_for_function("__game.phase === 'countdown'")
        p.wait_for_function("document.querySelector('#status').textContent !== 'Champion'")
        q.wait_for_function("document.querySelector('#status').textContent !== 'Champion'")

    def test_result_sent_to_phones_carries_no_player_ids(self):
        h = self.host()
        p = self.join(h, init="""window.__seen = [];
          const BC = BroadcastChannel; window.BroadcastChannel = function (n) { const c = new BC(n);
            c.addEventListener('message', e => { if (e.data && e.data.m && e.data.m.t === 'st') __seen.push(JSON.stringify(e.data.m)); }); return c; };""")
        q = self.join(h, "Lee")
        h.wait_for_function("__game.players.size === 2")
        self.win_match_for_sam(h)
        p.wait_for_function("document.querySelector('#status').textContent === 'Champion'")
        pids = h.evaluate("[...__game.players.keys()]")
        seen = p.evaluate("__seen.filter(s => s.includes('matchEnd')).join('')")
        self.assertTrue(seen)
        for pid in pids:
            self.assertNotIn(pid, seen)

    def test_double_tap_scan_then_cancel_turns_the_camera_off(self):
        h = self.host()
        phone = self.context.new_page()
        phone.set_viewport_size({"width": 375, "height": 667})
        phone.add_init_script("""window.__live = 0;
          navigator.mediaDevices.getUserMedia = () => new Promise(ok => setTimeout(() => {
            const c = document.createElement('canvas'); c.width = c.height = 8; c.getContext('2d').fillRect(0, 0, 8, 8);
            const s = c.captureStream(); s.getTracks().forEach(t => { __live++; const stop = t.stop.bind(t); t.stop = () => { __live--; stop(); }; });
            ok(s); }, 150));""")
        phone.goto(BASE + "play.html?local=1")
        phone.evaluate("document.querySelector('#scanBtn').click(); document.querySelector('#scanBtn').click()")
        phone.wait_for_selector("#scan:not([hidden])")
        phone.wait_for_timeout(300)
        self.assertEqual(phone.evaluate("__live"), 1)
        phone.click("#scanCancel")
        self.assertEqual(phone.evaluate("__live"), 0)
        # cancelling while the permission prompt is still up
        phone.evaluate("document.querySelector('#scanBtn').click()")
        phone.evaluate("document.querySelector('#scanCancel').click()")
        phone.wait_for_timeout(300)
        self.assertEqual(phone.evaluate("__live"), 0)
        self.assertTrue(phone.is_hidden("#scan"))

    def test_every_game_finishes_rounds_with_two_to_twelve_players(self):
        h = self.host()
        r = h.evaluate("""() => {
          const x = __game, out = [];
          for (const id of Object.keys(x.GAMES)) for (const n of [2, 4, 8, 12]) {
            x.toLobby(); for (const p of [...x.players.values()]) x.players.delete(p.pid);
            x.setPicked(id); for (let i = 0; i < n; i++) x.addBot();
            x.startMatch();
            let rounds = 0, t = 0, was = x.phase;
            while (t < 900 && x.phase !== 'matchEnd') { x.run(.5); t += .5; if (was !== 'roundEnd' && x.phase === 'roundEnd') rounds++; was = x.phase; }
            const champs = [...x.players.values()].filter(p => p.score >= 1).length;
            out.push([id, n, x.phase, rounds > 0 || x.phase === 'matchEnd', champs > 0, [...x.players.values()].every(p => !p.temp || !p.score)]);
          }
          return out.filter(r => r[2] !== 'matchEnd' || !r[3] || !r[4] || !r[5]);
        }""")
        self.assertEqual(r, [])

    def test_twelve_players_start_apart_in_their_own_colours(self):
        h = self.host()
        r = h.evaluate("""async () => {
          const x = __game, bad = [], { COLORS, MAX_PLAYERS } = await import('./js/shared.js'), shells = (await import('./js/art-list.js')).default.shells.colors;
          if (MAX_PLAYERS !== 12 || new Set(COLORS.map(c => c.c)).size < 12) bad.push('colours');
          for (const c of COLORS) if (!shells.includes(c.c)) bad.push('no shell for ' + c.name);
          for (const n of [10, 11, 12]) for (const id of ['rumble', 'tennis', 'rotten', 'chef', 'curling', 'butter', 'pepper', 'crumbs']) {
            x.toLobby(); for (const p of [...x.players.values()]) x.players.delete(p.pid);
            x.setPicked(id); for (let i = 0; i < n; i++) x.addBot(); x.startMatch(); x.run(.1);
            const l = [...x.players.values()], r = (x.game.eggR || 40) * 2;
            for (const [i, p] of l.entries()) for (const q of l.slice(i + 1)) if (Math.hypot(p.x - q.x, p.y - q.y) < r - 1) bad.push([id, n, 'overlap']);
            const look = l.map(p => p.tint || COLORS[p.ci].c); if (new Set(look).size < l.length) bad.push([id, n, 'same colour']);
            for (const c of look) if (!shells.includes(c)) bad.push([id, c, 'no shell']);
            if (id === 'curling' && l.some(p => Math.abs(p.x) > 600)) bad.push([id, n, 'off the shelf']);
          }
          return bad; }""")
        self.assertEqual(r, [])

    def test_malformed_phone_messages_change_nothing(self):
        h = self.host()
        h.evaluate("""() => {
          window.channel = new BroadcastChannel("eggcade-v1-" + new URL(__joinUrl).searchParams.get("room"));
          const send = (from, m) => channel.postMessage({ from, to: 'host', kind: 'msg', m });
          channel.postMessage({ from: 'aaa', to: 'host', kind: 'hello', meta: { name: { evil: 1 }, color: 'red' } });
          channel.postMessage({ from: 'bbb', to: 'host', kind: 'hello', meta: { name: 'Lee' } });
          window.spam = () => {
            for (const m of [null, 'x', 42, {}, { t: 'i', seq: 'a', x: 1 }, { t: 'i', seq: 1, x: NaN, y: Infinity }, { t: 'swing', p: 'big' },
                             { t: 'pick', id: '__proto__' }, { t: 'emote', e: 'constructor' }, { t: 'emote', e: '0' }, { t: 'emote', e: 99 }, { t: 'nope' }])
              send('aaa', m);
          };
        }""")
        h.wait_for_function("__game.players.size === 2")
        h.evaluate("__game.startMatch(); __game.run(6.5); spam()")
        h.wait_for_timeout(300)
        self.assertEqual(h.evaluate("document.querySelector('#emotes').childElementCount"), 0)
        self.assertEqual(h.evaluate("__game.players.get('aaa').in.x"), 0)
        self.assertEqual(h.evaluate("__game.phase"), "play")
        self.assertNotIn("object", h.evaluate("__game.players.get('aaa').name"))

    def test_tennis_draws_no_swing_cue_while_paused(self):
        h = self.team_host()
        h.evaluate("""() => {
          const x = __game; people('tennis', 2);
          x.G.t = 1; x.G.phase = 'serve';                       // the server is being told to serve
          for (const p of teamOf(x.G.hitter.team)) drop(p.pid);
          x.run(.2);
          window.__words = []; const ft = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function (s, ...r) { __words.push(String(s)); return ft.call(this, s, ...r); };
        }""")
        h.wait_for_timeout(300)
        words = h.evaluate("__words")
        self.assertTrue(words)
        self.assertFalse({"SERVE!", "SWING!", "Wait…"} & set(words))

    def test_every_game_has_its_cover_and_table(self):
        """A game can't ship with a blank cover, an empty table or a missing arena picture."""
        page = self.context.new_page()
        page.goto(BASE + "index.html")
        missing = page.evaluate("""async () => {
          const { GAMES, ORDER } = await import('/js/games/index.js'), list = (await import('/js/art-list.js')).default, bad = [];
          for (const id of ORDER) if (!list[GAMES[id].table]) bad.push(id + ': no table');
          for (const f of [...ORDER.map(id => 'cover-' + id), 'cover-party', 'cover-shuffle', 'hero-pan', 'hero-left', 'hero-right', 'hero-lead', ...Object.keys(list)]) if (!(await fetch(`/art/${f}.webp`)).ok) bad.push(f);
          return bad;
        }""")
        self.assertEqual(missing, [])
        self.assertTrue(page.evaluate("[...document.querySelectorAll('.scene img')].length === 4"))

    def test_a_knocked_out_egg_is_fried_until_the_next_round(self):
        result = self.host().evaluate("""() => {
          const x = __game; for (let i = 0; i < 3; i++) x.addBot();
          x.startMatch(); for (let i = 0; i < 900 && x.phase !== 'play'; i++) x.run(1 / 60);
          const p = [...x.players.values()][0], before = x.fried;
          p.x = 470; p.y = 0; x.run(.8); const after = x.fried;
          for (let i = 0; i < 9000 && x.phase !== 'countdown'; i++) x.run(1 / 60);
          return [before, after >= 1, x.phase, x.fried];
        }""")
        self.assertEqual(result, [0, True, "countdown", 0])

    def test_first_rules_card_can_be_read_and_the_first_phone_can_move_on(self):
        h = self.host(); boss = self.join(h, "Boss"); other = self.join(h, "Other"); h.wait_for_function("__game.players.size === 2")
        h.evaluate("() => { __game.explained.clear(); __game.setPicked('rotten'); __game.startMatch(); __game.run(5); }")
        self.assertIn("secretly rotten", h.inner_text("#banner"))
        boss.wait_for_function("skipBtn.offsetParent && skipBtn.textContent === 'Start now'"); self.assertFalse(other.is_visible("#skipBtn"))
        boss.click("#skipBtn"); h.wait_for_function("__game.phase === 'play'"); boss.wait_for_function("!skipBtn.offsetParent")
        waits = h.evaluate("""() => { const wait = () => { __game.toLobby(); __game.setPicked('chef'); __game.startMatch(); let t = 0; while (banner.classList.contains('intro') || !t) { __game.run(.1); t += .1; } return t; };
          __game.explained.delete('chef'); const first = wait(); __game.setPicked('rumble'); __game.toLobby(); __game.startMatch(); return [first, wait()]; }""")
        self.assertGreater(waits[0], 6); self.assertLess(waits[1], 3.2)

    def test_a_big_group_of_winners_is_a_number_not_a_wall_of_names(self):
        h = self.host()
        text = h.evaluate("""() => { const x = __game; for (let i = 0; i < 12; i++) x.addBot(); x.setPicked('crumbs'); x.startMatch(); x.run(6); x.G.time = 0; x.G.crumbs = []; x.G.spawn = 10;
          for (const p of x.players.values()) { p.crumbs = 5; p.score = 0; } x.run(.1); return [x.phase, banner.innerText]; }""")
        self.assertEqual(text[0], "roundEnd"); self.assertIn("12 players", text[1]); self.assertIn("take round 1", text[1])

    def test_one_round_match_puts_the_finishing_order_on_the_podium(self):
        h = self.host()
        places = h.evaluate("""() => { const x = __game; for (let i = 0; i < 12; i++) x.addBot(); x.setPicked('curling'); x.startMatch(); for (let i = 0; i < 9000 && x.phase !== 'matchEnd'; i++) x.run(.1);
          return [x.phase, [...document.querySelectorAll('.podium [data-place]')].map(e => +e.dataset.place).sort()]; }""")
        self.assertEqual(places, ["matchEnd", [1, 2, 3]])

    def test_rematch_with_more_people_gets_a_shorter_match(self):
        h = self.host()
        r = h.evaluate("""() => { const x = __game; for (let i = 0; i < 4; i++) x.addBot(); x.setPicked('curling'); x.startMatch(); const goal = () => score.querySelector('.pips').children.length, small = goal();
          for (let i = 0; i < 9000 && x.phase !== 'matchEnd'; i++) x.run(.1); for (let i = 0; i < 8; i++) x.addBot(); x.startMatch(); return [small, x.phase, goal()]; }""")
        self.assertEqual(r, [3, "countdown", 1])
