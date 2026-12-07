"""Local dev server for Golden Ticket.

Serves the project folder with caching disabled, and accepts PUT uploads of a
fixed list of generated image assets (icons, link-preview image) so they can be
rendered in a browser and saved to app/. Binds to 127.0.0.1 only.
"""
import http.server
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ALLOWED = {
    "icon-192.png": ROOT / "app/icons/icon-192.png",
    "icon-512.png": ROOT / "app/icons/icon-512.png",
    "icon-maskable-512.png": ROOT / "app/icons/icon-maskable-512.png",
    "apple-touch-icon.png": ROOT / "app/icons/apple-touch-icon.png",
    "og-image.jpg": ROOT / "app/og-image.jpg",
}
MAX_BYTES = 3 * 1024 * 1024


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_PUT(self):
        name = self.path.removeprefix("/save/")
        target = ALLOWED.get(name)
        length = int(self.headers.get("Content-Length", "0"))
        if not self.path.startswith("/save/") or target is None or not 0 < length <= MAX_BYTES:
            self.send_error(400, "Not an allowed asset")
            return
        data = self.rfile.read(length)
        if not (data.startswith(b"\x89PNG\r\n\x1a\n") or data.startswith(b"\xff\xd8\xff")):
            self.send_error(400, "Expected a PNG or JPEG")
            return
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        self.send_response(204)
        self.end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
