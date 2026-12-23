"""Play Night Heist at home: python3 tools/heist/serve.py
The big screen opens on this computer. Phones on the same Wi-Fi join over https, because iPhones only share
motion with secure pages. The certificate is made on this computer, so each phone shows a warning once.
Only the game's own files are served."""
import http.server, os, socket, ssl, subprocess, sys, threading, webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KEYS = Path.home() / ".eggcade-heist"  # outside the project, so a key can never be committed
OPEN = {"heist.html", "torch.html", "mark.svg"}

class Files(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def ok(self):
        path = os.path.relpath(self.translate_path(self.path), ROOT)
        return path in OPEN or (path.split(os.sep)[0] in ("css", "js", "vendor") and (ROOT / path).is_file())
    def send_head(self):
        if self.path == "/": self.path = "/heist.html"
        return super().send_head() if self.ok() else self.send_error(404)
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()
    def log_message(self, *a): pass

class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): pass  # phones drop the first connection while they show the warning

def address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try: s.connect(("192.0.2.1", 9)); return s.getsockname()[0]  # nothing is sent
        except OSError: return "127.0.0.1"

def certificate(ip):
    KEYS.mkdir(mode=0o700, exist_ok=True); crt, key = KEYS / f"{ip}.crt", KEYS / f"{ip}.key"
    if not (crt.exists() and key.exists()):
        conf = KEYS / "request.cnf"; conf.write_text(f"[req]\ndistinguished_name=n\nx509_extensions=e\nprompt=no\n[n]\nCN=Night Heist\n[e]\nsubjectAltName=IP:{ip}\nbasicConstraints=critical,CA:FALSE\nextendedKeyUsage=serverAuth\n")
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "365", "-config", str(conf), "-keyout", str(key), "-out", str(crt)], check=True, capture_output=True); key.chmod(0o600)
    return crt, key

def bind(host, ports):
    for port in ports:
        try: return Server((host, port), Files)
        except OSError: continue
    sys.exit("No free port. Close another copy of Night Heist and try again.")

if __name__ == "__main__":
    ip = address(); crt, key = certificate(ip)
    tv, phones = bind("127.0.0.1", range(8791, 8799)), bind("0.0.0.0", range(8443, 8451))
    tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); tls.load_cert_chain(crt, key)
    phones.socket = tls.wrap_socket(phones.socket, server_side=True, do_handshake_on_connect=False)
    url = f"http://localhost:{tv.server_port}/heist.html?phones=https://{ip}:{phones.server_port}/"
    print(f"\n  Night Heist is open. Big screen: {url}\n\n  Phones: same Wi-Fi, scan the code. The phone warns about the page once:\n    iPhone:  Show Details, then visit this website\n    Android: Advanced, then Proceed\n\n  Close this window to stop.\n", flush=True)
    threading.Thread(target=phones.serve_forever, daemon=True).start()
    if "--quiet" not in sys.argv: webbrowser.open(url)
    try: tv.serve_forever()
    except KeyboardInterrupt: pass
