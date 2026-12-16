"""Render the Eggcade launch film.

  python3 tools/launch/render.py beats            one still per beat  -> out/beats/
  python3 tools/launch/render.py stills 3.2 5.9   stills at given times -> out/stills/
  python3 tools/launch/render.py draft            30 fps, no motion blur -> out/draft.mp4
  python3 tools/launch/render.py full             60 fps, 4 subframes blended -> out/film-video.mp4
  python3 tools/launch/render.py cues             write out/cues.json for audio.py

Needs Python Playwright with Chromium, and ffmpeg.
"""
import json, mimetypes, subprocess, sys
from multiprocessing import Process
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent / "out"
URL = "http://localhost:8765/tools/launch/film.html"
FPS, SUB = 60, 4


def local_file(route):
    url = urlsplit(route.request.url)
    path = (ROOT / url.path.lstrip("/")).resolve()
    if url.netloc == "localhost:8765" and ROOT in path.parents and path.is_file():
        route.fulfill(body=path.read_bytes(), content_type=mimetypes.guess_type(str(path))[0])
    else:
        route.abort()


def open_film(pw):
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 1920, "height": 1080})
    page.route("**/*", local_file)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    try:
        page.wait_for_function("window.READY === true", timeout=15000)
    except Exception:
        raise SystemExit("film did not load: " + "; ".join(errors))
    return browser, page


def shoot(page, t, path=None, kind="png"):
    page.evaluate(f"seek({t:.6f})")
    return page.screenshot(path=path, type=kind, **({"quality": 90} if kind == "jpeg" else {}))


def chunk(i, f0, f1):
    """Render frames [f0, f1) with SUB subframes each, blended to 60 fps."""
    seg = OUT / f"seg{i}.mp4"
    ff = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS * SUB), "-i", "-",
        "-vf", f"tmix=frames={SUB}:weights='1 1 1 1',select='eq(mod(n\\,{SUB})\\,{SUB - 1})',setpts=N/({FPS}*TB),scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
        "-r", str(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-tune", "film",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", str(seg)], stdin=subprocess.PIPE)
    with sync_playwright() as pw:
        browser, page = open_film(pw)
        for f in range(f0, f1):
            for k in range(SUB):
                t = max(0.0, f / FPS + (k - (SUB - 1) / 2) / (FPS * SUB))
                ff.stdin.write(shoot(page, t))
        browser.close()
    ff.stdin.close()
    ff.wait()


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "beats"
    OUT.mkdir(exist_ok=True)
    if mode == "full":
        with sync_playwright() as pw:
            browser, page = open_film(pw)
            dur = page.evaluate("DUR")
            browser.close()
        total, workers = round(dur * FPS), 4
        bounds = [round(total * i / workers) for i in range(workers + 1)]
        procs = [Process(target=chunk, args=(i, bounds[i], bounds[i + 1])) for i in range(workers)]
        for p in procs: p.start()
        for p in procs: p.join()
        (OUT / "segs.txt").write_text("".join(f"file 'seg{i}.mp4'\n" for i in range(workers)))
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(OUT / "segs.txt"), "-c", "copy", str(OUT / "film-video.mp4")], check=True)
        for i in range(workers): (OUT / f"seg{i}.mp4").unlink()
        return
    with sync_playwright() as pw:
        browser, page = open_film(pw)
        dur, beat = page.evaluate("[DUR, BEAT]")
        if mode == "cues":
            (OUT / "cues.json").write_text(json.dumps({"dur": dur, "beat": beat, "cues": page.evaluate("cues")}))
        elif mode == "beats":
            d = OUT / "beats"; d.mkdir(exist_ok=True)
            for b in range(int(dur / beat)):
                shoot(page, b * beat + 0.12, str(d / f"b{b:02d}.jpg"), "jpeg")
        elif mode == "stills":
            d = OUT / "stills"; d.mkdir(exist_ok=True)
            for t in sys.argv[2:]:
                shoot(page, float(t), str(d / f"t{float(t):06.2f}.jpg"), "jpeg")
        elif mode == "draft":
            ff = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-i", "-",
                "-vf", "scale=960:-2,format=yuv420p", "-c:v", "libx264", "-crf", "23", str(OUT / "draft.mp4")], stdin=subprocess.PIPE)
            for f in range(round(dur * 30)):
                ff.stdin.write(shoot(page, f / 30, kind="jpeg"))
            ff.stdin.close(); ff.wait()
        browser.close()


if __name__ == "__main__":
    main()
