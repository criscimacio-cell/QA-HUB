"""Local-only protections (threat T-01, AC13, AC25).

Binding to 127.0.0.1 keeps other machines out. These checks keep *other websites in your
own browser* out: a page on the internet could otherwise make your browser call this API
(cross-site requests, DNS rebinding). Every response also gets strict security headers.
"""

from __future__ import annotations

import json
import logging
import time
from collections.abc import Iterable

from starlette.types import ASGIApp, Message, Receive, Scope, Send

access_log = logging.getLogger("qa_companion.access")

SECURITY_HEADERS: list[tuple[bytes, bytes]] = [
    (
        b"content-security-policy",
        b"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
        b"connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; "
        # My tools: page and server tools are shown in frames, from this computer only.
        b"frame-src http://127.0.0.1:* http://localhost:*; "
        b"frame-ancestors 'none'; form-action 'self'",
    ),
    (b"x-content-type-options", b"nosniff"),
    (b"referrer-policy", b"no-referrer"),
    (b"x-frame-options", b"DENY"),
    (b"cross-origin-opener-policy", b"same-origin"),
    (b"cross-origin-resource-policy", b"same-origin"),
]


def _forbidden_body(message: str) -> bytes:
    return json.dumps({"error": {"code": "forbidden", "message": message, "details": []}}).encode()


class LocalOnlyMiddleware:
    def __init__(self, app: ASGIApp, allowed_hosts: Iterable[str], allowed_origins: Iterable[str]) -> None:
        self.app = app
        self.allowed_hosts = frozenset(allowed_hosts)
        self.allowed_origins = frozenset(allowed_origins)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        start = time.perf_counter()
        status_holder = {"status": 0}
        headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope["headers"]}

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start":
                status_holder["status"] = message["status"]
                existing = {k.lower() for k, _ in message.get("headers", [])}
                extra = [(k, v) for k, v in SECURITY_HEADERS if k not in existing]
                message["headers"] = list(message.get("headers", [])) + extra
            await send(message)

        reason = None
        if headers.get("host") not in self.allowed_hosts:
            reason = "Requests must be addressed to this app on 127.0.0.1."
        elif "origin" in headers and headers["origin"] not in self.allowed_origins:
            reason = "Requests from other websites are not allowed."

        try:
            if reason:
                await send_wrapper(
                    {
                        "type": "http.response.start",
                        "status": 403,
                        "headers": [(b"content-type", b"application/json")],
                    }
                )
                await send_wrapper({"type": "http.response.body", "body": _forbidden_body(reason)})
            else:
                await self.app(scope, receive, send_wrapper)
        finally:
            # Method, path, status, duration only: never query strings or bodies (T-07).
            access_log.info(
                "%s %s %s %.0fms",
                scope.get("method", "-"),
                scope.get("path", "-"),
                status_holder["status"] or 500,  # 0: an unhandled error, answered by the outer handler
                (time.perf_counter() - start) * 1000,
            )
