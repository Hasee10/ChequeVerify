"""Vercel serverless function: POST /api/pip -> Pip's grounded answer as JSON.

All logic lives in frontend/assistant/pipkb (bundled with this function through vercel.json
`includeFiles`). GROQ_API_KEY comes from the Vercel project's environment variables; it is never
logged, returned or exposed to the browser. Standard library only, so no requirements.txt is needed.
"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assistant"))

from pipkb.answer import respond  # noqa: E402

MAX_BODY = 16 * 1024


class handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: dict) -> None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):  # noqa: N802
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return self._send(413 if length > MAX_BODY else 400,
                              {"error": {"code": "invalid_request", "message": "body must be JSON up to 16 KB"}})
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return self._send(400, {"error": {"code": "invalid_request", "message": "body is not valid JSON"}})
        try:
            status, body = respond(payload)
        except Exception:  # never leak internals
            return self._send(500, {"error": {"code": "assistant_unavailable", "message": "the guide could not answer"}})
        return self._send(status, body)

    def do_GET(self):  # noqa: N802
        self._send(405, {"error": {"code": "method_not_allowed", "message": "use POST"}})

    def log_message(self, *args):  # requests and answers are not logged
        return
