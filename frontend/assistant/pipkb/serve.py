"""Local development server for Pip: the same handler Vercel runs, on 127.0.0.1:8100.

    py -3.11 -m pipkb serve        (from frontend/assistant; set GROQ_API_KEY in the shell first)

Vite proxies /api/pip to this server during `npm run dev`, so the browser uses the same URL locally
and on Vercel. Binds to loopback only.
"""
from __future__ import annotations

import importlib.util
from http.server import ThreadingHTTPServer
from pathlib import Path

from .paths import FRONTEND

HOST, PORT = "127.0.0.1", 8100


def run() -> None:
    spec = importlib.util.spec_from_file_location("pip_api", Path(FRONTEND) / "api" / "pip.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    class Handler(module.handler):
        def do_POST(self):  # noqa: N802
            if self.path.split("?")[0] != "/api/pip":
                return self._send(404, {"error": {"code": "not_found", "message": "unknown path"}})
            return super().do_POST()

    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Pip assistant on http://{HOST}:{PORT}/api/pip")
    server.serve_forever()
