"""
Marketing AutoPilot Dashboard — backend service.

A dependency-free local server (Python standard library only) that:

  * exposes a JSON health endpoint at  /api/status
  * serves the dashboard from         ../frontend-dashboard

Run it with:

    python backend-services/server.py
    python backend-services/server.py --port 8080

Then open http://localhost:8000 in a browser.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

SERVICE_NAME = "marketing-autopilot-backend"
VERSION = "1.0.0"

# backend-services/server.py  ->  <repo root>/frontend-dashboard
REPO_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = REPO_ROOT / "frontend-dashboard"

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = int(os.environ.get("PORT", 8000))

STARTED_AT = datetime.now(timezone.utc)


# ---------------------------------------------------------------------------
# Request handler
# ---------------------------------------------------------------------------

class DashboardHandler(SimpleHTTPRequestHandler):
    """Serves the static dashboard, with a small JSON API bolted on."""

    server_version = f"{SERVICE_NAME}/{VERSION}"

    # -- JSON helpers -------------------------------------------------------

    def send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        # Allows the dashboard to be opened straight from disk (file://) and
        # still reach this API during development.
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    # -- Routes -------------------------------------------------------------

    def do_GET(self) -> None:  # noqa: N802  (stdlib naming)
        route = self.path.split("?", 1)[0].rstrip("/") or "/"

        if route == "/api/status":
            uptime = (datetime.now(timezone.utc) - STARTED_AT).total_seconds()
            return self.send_json({
                "status": "Backend is running",
                "service": SERVICE_NAME,
                "version": VERSION,
                "uptime_seconds": round(uptime, 1),
                "time": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            })

        if route == "/api/health":
            return self.send_json({"status": "ok"})

        if route.startswith("/api/"):
            return self.send_json(
                {"status": "error", "message": f"Unknown endpoint: {route}"},
                status=404,
            )

        # Anything else is a static file from the frontend folder.
        return super().do_GET()

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    # -- Logging ------------------------------------------------------------

    def log_message(self, fmt: str, *args) -> None:
        stamp = datetime.now().strftime("%H:%M:%S")
        sys.stdout.write(f"  [{stamp}] {fmt % args}\n")


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(description="Marketing AutoPilot backend service")
    parser.add_argument("--host", default=DEFAULT_HOST, help="bind address (default: %(default)s)")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="port (default: %(default)s)")
    args = parser.parse_args()

    if not FRONTEND_DIR.is_dir():
        print(f"ERROR: frontend folder not found at {FRONTEND_DIR}", file=sys.stderr)
        return 1

    handler = partial(DashboardHandler, directory=str(FRONTEND_DIR))

    try:
        httpd = ThreadingHTTPServer((args.host, args.port), handler)
    except OSError as exc:
        print(f"ERROR: cannot bind {args.host}:{args.port} — {exc}", file=sys.stderr)
        print("Hint: another process may be using that port. Try --port 8080.", file=sys.stderr)
        return 1

    print()
    print("  Marketing AutoPilot — backend service")
    print(f"  Dashboard : http://{args.host}:{args.port}/")
    print(f"  Status API: http://{args.host}:{args.port}/api/status")
    print(f"  Serving   : {FRONTEND_DIR}")
    print("  Press Ctrl+C to stop.")
    print()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  Shutting down.")
    finally:
        httpd.server_close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
