"""Static dev server for San Gush Dan: like `python -m http.server`, but tells the browser never to cache,
so edited ES modules are always reloaded. Usage: py tools/devserver.py [port]  (default 8080)

It also accepts one kind of write, used only by the asset converter page (tools/convert-models.html):
PUT of a .glb file under assets/models/, from this machine only (localhost), at most 32 MB."""
import functools
import http.server
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "assets", "models")
MAX_BYTES = 32 * 1024 * 1024
GLB_PATH = re.compile(r"^/assets/models/(cars|people)/[A-Za-z0-9_\-]+\.glb$")


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # keep-alive: ~270 files a page, one connection each was slow

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()

    def do_PUT(self):
        if self.client_address[0] not in ("127.0.0.1", "::1", "::ffff:127.0.0.1"):
            return self.send_error(403, "localhost only")
        if not GLB_PATH.match(self.path):
            return self.send_error(403, "only assets/models/{cars,people}/<name>.glb")
        size = int(self.headers.get("Content-Length", "0"))
        if size <= 0 or size > MAX_BYTES:
            return self.send_error(413, "bad size")
        data = self.rfile.read(size)
        if data[:4] != b"glTF":
            return self.send_error(400, "not a .glb")
        target = os.path.normpath(os.path.join(ROOT, self.path.lstrip("/")))
        if not target.startswith(MODELS):
            return self.send_error(403, "outside assets/models")
        with open(target, "wb") as f:
            f.write(data)
        self.send_response(201)
        self.send_header("Content-Length", "5")
        self.end_headers()
        self.wfile.write(b"saved")


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    handler = functools.partial(NoCacheHandler, directory=ROOT)
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    http.server.ThreadingHTTPServer.request_queue_size = 128  # the page asks for ~200 modules at once
    # Listen on every address (localhost over IPv4 and IPv6); PUT is still refused unless it comes from this machine.
    with http.server.ThreadingHTTPServer(("", port), handler) as httpd:
        print(f"Serving {ROOT} at http://localhost:{port} (no cache)")
        httpd.serve_forever()
