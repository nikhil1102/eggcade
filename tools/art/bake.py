"""Render the 3D models in studio.js to art/*.webp and js/art-list.js. Run it after changing a model:
    python3 tools/art/bake.py            everything
    python3 tools/art/bake.py pan lid    only these
Needs Playwright (see "Tests" in the README)."""
import base64, json, mimetypes, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]

def serve(route):
    path = ROOT / route.request.url.split("//", 1)[1].split("/", 1)[1].split("?")[0]
    if path.name == "bake": return route.fulfill(body="<!doctype html>", content_type="text/html")
    if path.name == "art-list.js": return route.fulfill(body="export default {}", content_type="text/javascript")  # what we are here to write
    if not path.is_file(): return route.fulfill(status=404)
    route.fulfill(body=path.read_bytes(), content_type="text/javascript" if path.suffix == ".js" else mimetypes.guess_type(path)[0] or "application/octet-stream")

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = browser.new_page(); page.route("**/*", serve); page.goto("http://localhost/bake")
    page.on("pageerror", lambda e: print("error:", e))
    every = page.evaluate("import('/tools/art/studio.js').then(m => m.names)"); names = sys.argv[1:] or every
    found = {}
    for name in names:
        made = page.evaluate("n => import('/tools/art/studio.js').then(m => m.bake(n))", name)
        data = base64.b64decode(made.pop("src").split(",", 1)[1]); (ROOT / "art" / f"{name}.webp").write_bytes(data)
        found[name] = {k: round(v, 4) if isinstance(v, float) else v for k, v in made.items()}
        print(f"{name:10} {made['n']:3} frames  {len(data) // 1024} KB", flush=True)
    browser.close()
# Covers and the home page are ordinary pictures; only what the big screen draws goes in the list.
LIST = ROOT / "js" / "art-list.js"
if sys.argv[1:] and LIST.exists(): found = {**json.loads(re.search(r"export default (.*);", LIST.read_text(), re.S)[1]), **found}
found = {n: found[n] for n in every if n in found and not n.startswith(("cover-", "hero-"))}
LIST.write_text("// Written by tools/art/bake.py. Frames in each strip and where they sit, in game units.\nexport default " + json.dumps(found, indent=1) + ";\n")
