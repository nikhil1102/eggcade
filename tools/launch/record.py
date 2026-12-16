"""Record the real game for the launch film, frame by frame at 60 fps on a frozen clock.

  python3 tools/launch/record.py   -> out/rec/<clip>/0000.jpg ... and out/rec/meta.json

Clips: the lobby filling up as six friends join, six games played by the same six players, and the
match-end podium. meta.json holds, per frame, each player's stick input, dash, swing, whether they are still in, and
where their egg is on screen (x, y, radius in page pixels) and its colour, so the phones in the film move with their eggs.
"""
import json, mimetypes, shutil, sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
REC = Path(__file__).resolve().parent / "out" / "rec"
W, H, FPS = 1600, 900, 60
FRIENDS = ["Sam", "Priya", "Leo", "Mia", "Jonah", "Aiko"]
LOBBY = {"frames": 480, "joins": [round((3.0 + 0.5 * k) * FPS) for k in range(6)]}   # matches film beats 10..15
GAMES = ["rumble", "tennis", "chef", "butter", "pepper", "crumbs"]
CLIP = 132                                                                        # 2.2 s per game


def local_file(route):
    url = urlsplit(route.request.url)
    path = (ROOT / url.path.lstrip("/")).resolve()
    if url.netloc == "localhost:8765" and ROOT in path.parents and path.is_file():
        route.fulfill(body=path.read_bytes(), content_type=mimetypes.guess_type(str(path))[0])
    else:
        route.abort()


STATE = """() => [...__game.players.values()].map(p => { const i = p.bot ? (p.botIn || {x:0,y:0}) : p.in, m = window.__lbl[p.name];
  const sx = m ? m[6] + (m[0] * p.x + m[2] * p.y + m[4]) / m[8] : null, sy = m ? m[7] + (m[1] * p.x + m[3] * p.y + m[5]) / m[8] : null;
  return [p.name, +(i.x||0).toFixed(3), +(i.y||0).toFixed(3), p.dashT > 0 ? 1 : 0, (p.swingT||0) > 0.2 ? 1 : 0, p.alive && p.fall < 0 ? 1 : 0,
    sx == null ? null : +sx.toFixed(1), sy == null ? null : +sy.toFixed(1), m ? +(40 * m[0] / m[8]).toFixed(1) : null, m ? m[9] : null]; })"""


def main():
    shutil.rmtree(REC, ignore_errors=True); REC.mkdir(parents=True)
    meta = {"fps": FPS, "friends": FRIENDS, "lobby": LOBBY, "games": GAMES, "clip": CLIP, "inputs": {}}
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": W, "height": H})
        page.route("**/*", local_file)
        errors = []; page.on("pageerror", lambda e: errors.append(str(e)))
        # Hold the page's animation frames and hand them out one at a time with exact 1/60 s timestamps,
        # so each recorded frame is exactly one physics step whatever the screenshot costs.
        page.add_init_script("""window.__rafQ = []; window.requestAnimationFrame = cb => (window.__rafQ.push(cb), 1);
          // remember the world transform the host uses when it writes each player's name tag,
          // so the egg's position on screen can be recorded exactly
          window.__lbl = {}; const ft = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function (txt, ...rest) {
            if (window.__game && [...__game.players.values()].some(p => p.name === txt)) { const m = this.getTransform(), r = this.canvas.getBoundingClientRect();
              window.__lbl[txt] = [m.a, m.b, m.c, m.d, m.e, m.f, r.left, r.top, this.canvas.width / r.width, String(this.fillStyle)]; }
            return ft.call(this, txt, ...rest); };
          window.__advance = ms => { window.__T = (window.__T ?? performance.now()) + ms; const q = window.__rafQ; window.__rafQ = []; q.forEach(cb => cb(window.__T)); };""")
        page.goto("http://localhost:8765/host.html?local=1")
        for _ in range(400):                      # start-up also waits on frames, so keep handing them out
            page.evaluate("__advance(1000/60)"); page.wait_for_timeout(15)
            if page.evaluate("!!window.__joinUrl"): break
        page.click("#open")
        for _ in range(40): page.evaluate("__advance(1000/60)"); page.wait_for_timeout(15)
        tick = lambda: page.evaluate("__advance(1000/60)")
        keep_alive = "() => { for (const p of __game.players.values()) p.seen = performance.now(); }"

        def record(name, frames, each=None):
            d = REC / name; d.mkdir()
            rows = []
            for f in range(frames):
                if each: each(f)
                page.evaluate(keep_alive); tick()
                page.screenshot(path=str(d / f"{f:04d}.jpg"), type="jpeg", quality=88)
                rows.append(page.evaluate(STATE))
            meta["inputs"][name] = rows
            print(name, frames, "frames", flush=True)

        # 1. the lobby: six friends join from their phones, then tap ready
        page.evaluate("__game.setPicked('rumble')")
        def join(f):
            if f in LOBBY["joins"]:
                k = LOBBY["joins"].index(f)
                page.evaluate(f"""() => {{ const p = __game.addBot(); p.bot = false; p.ready = false; p.name = {json.dumps(FRIENDS[k])};
                  __game.setPicked('rumble'); }}""")
            for k, j in enumerate(LOBBY["joins"]):
                if f == j + 70:
                    page.evaluate(f"() => {{ const p = [...__game.players.values()][{k}]; p.ready = true; __game.setPicked('rumble'); }}")
        record("lobby", LOBBY["frames"], join)

        # 2. the games: the same six players, steered by the game's own bot logic
        page.evaluate("() => { for (const p of __game.players.values()) { p.bot = true; p.ready = true; } }")
        for g in GAMES:
            page.evaluate(f"""() => {{ const x = __game; if (x.phase !== 'lobby') x.toLobby(); x.setPicked('{g}'); x.startMatch();
              for (let i = 0; i < 1200 && !(x.phase === 'play' && x.api.playT > {0.25 if g in ('rumble', 'pepper') else 1.2}); i++) x.run(1/60); }}""")
            page.wait_for_timeout(700)            # the lobby panel slides away on a real-time CSS transition
            for _ in range(2): tick()
            record(g, CLIP)

        # 3. a whole match of Pan Rumble, fast-forwarded to the podium
        winner = page.evaluate("""() => { const x = __game; x.toLobby(); x.setPicked('rumble'); x.startMatch();
          for (let i = 0; i < 40000 && x.phase !== 'matchEnd'; i++) x.run(1/60);
          return [...x.players.values()].sort((a, b) => b.score - a.score)[0].name; }""")
        page.wait_for_timeout(1600)               # let the podium's CSS entrance finish
        record("podium", 150)
        meta["winner"] = winner
        browser.close()
    (REC / "meta.json").write_text(json.dumps(meta))
    if errors: print("page errors:", errors, file=sys.stderr)
    print("winner:", winner)


if __name__ == "__main__":
    main()
