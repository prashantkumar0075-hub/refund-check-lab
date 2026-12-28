"""Local-only interactive judge/demo server. No registry or payment connections."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import json

from fixtures import cases
from refund_check import MAX_BYTES, analyze, parse_case_bytes, parse_error
from advisor import advise

ROOT = Path(__file__).resolve().parent
STATIC = {"/": ("index.html", "text/html; charset=utf-8"),
          "/style.css": ("style.css", "text/css; charset=utf-8"),
          "/app.js": ("app.js", "application/javascript; charset=utf-8")}


class Handler(BaseHTTPRequestHandler):
    def permitted_host(self):
        return self.headers.get("Host", "") in {f"127.0.0.1:{self.server.server_port}",
                                                f"localhost:{self.server.server_port}"}

    def send(self, payload, code=200, mime="application/json; charset=utf-8"):
        if isinstance(payload, dict):
            payload = json.dumps(payload, ensure_ascii=True).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; "
                         "connect-src 'self'; img-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if not self.permitted_host():
            self.send({"error": "Local host required"}, 403)
        elif self.path in STATIC:
            name, mime = STATIC[self.path]
            self.send((ROOT/"web"/name).read_bytes(), mime=mime)
        elif self.path == "/api/cases":
            self.send({"cases": {name: {"label": c["label"], "input": c["input"]} for name, c in cases().items()}})
        else:
            self.send({"error": "Not found"}, 404)

    def do_POST(self):
        if not self.permitted_host():
            self.send({"error": "Local host required"}, 403)
            return
        if self.path != "/api/analyze":
            self.send({"error": "Not found"}, 404)
            return
        if self.headers.get("Origin") not in (None, f"http://127.0.0.1:{self.server.server_port}",
                                             f"http://localhost:{self.server.server_port}"):
            self.send({"error": "Cross-origin input refused"}, 403)
            return
        try:
            if self.headers.get_content_type() != "application/json":
                raise ValueError("Expected JSON")
            length = int(self.headers.get("Content-Length","-1"))
            if not 0 <= length <= MAX_BYTES:
                raise ValueError("Invalid size")
            raw = self.rfile.read(length)
            case = parse_case_bytes(raw)
        except (OSError, ValueError, UnicodeError, RecursionError):
            self.send(parse_error(), 400)
        else:
            result = analyze(case)
            if getattr(self.server, "advisor_port", None):
                result["adviser"] = advise(result, port=self.server.advisor_port)
            self.send(result)

    def log_message(self, fmt, *args):
        # No case content is logged.
        print("Local demo:", fmt % args)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--advisor-port", type=int, help="Optional loopback Qwen adviser port")
    args = parser.parse_args()
    if args.advisor_port is not None and not 1 <= args.advisor_port <= 65535:
        parser.error("adviser port must be 1–65535")
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.advisor_port = args.advisor_port
        print(f"Refund Check Lab: http://127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
