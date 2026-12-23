"""Limits on size and speed, and security headers, for every request.

Counts live in memory: enough for one small server. With several servers, or a determined
flood, the limit has to sit in front of them.
"""

from __future__ import annotations

import ipaddress
import json
import logging
import os
import time
from collections import OrderedDict
from threading import Lock

from starlette.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)
KB = 1024
BODY_LIMIT = 64 * KB
UPLOAD_LIMIT = 12 * KB * KB
UPLOAD_PATH = "/portal/proof/upload"
TOO_LARGE = "This is too large to send."
BROKEN = "Something went wrong on our side. Try again in a moment."
DOCS = {"/docs", "/docs/oauth2-redirect", "/redoc"}

# path prefix, method, tries, seconds. The first that matches is used.
RATES: tuple[tuple[str, str, int, int], ...] = (
    ("/portal/login", "POST", 20, 300),
    ("/portal/token/refresh", "POST", 60, 300),
    ("/portal/password/change", "POST", 10, 300),
    ("/portal/register", "POST", 10, 3600),
    (UPLOAD_PATH, "POST", 30, 3600),
    ("/api/query", "POST", 60, 60),
    ("/", "", 300, 60),
)
# Wrong passwords and made-up tokens, on any address.
REFUSED = (30, 900)

HEADERS = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "strict-transport-security": "max-age=63072000; includeSubDomains",
    "cross-origin-opener-policy": "same-origin",
    "permissions-policy": "geolocation=(), camera=(), microphone=()",
}


class Counter:
    """How many times something has happened in the current window."""

    def __init__(self, most: int = 20_000) -> None:
        self._rows: OrderedDict[str, tuple[int, float]] = OrderedDict()
        self._most = most
        self._lock = Lock()

    def clear(self) -> None:
        with self._lock:
            self._rows.clear()

    def add(self, key: str, seconds: int) -> int:
        with self._lock:
            now = time.monotonic()
            count, ends = self._rows.pop(key, (0, 0.0))
            if now >= ends:
                count, ends = 0, now + seconds
            self._rows[key] = (count + 1, ends)
            while len(self._rows) > self._most:
                self._rows.popitem(last=False)
            return count + 1

    def forget(self, key: str) -> None:
        with self._lock:
            self._rows.pop(key, None)

    def wait(self, key: str, limit: int) -> int:
        """Seconds until the next try, or 0 when there is one left."""
        with self._lock:
            count, ends = self._rows.get(key, (0, 0.0))
        left = ends - time.monotonic()
        return max(1, int(left) + 1) if count >= limit and left > 0 else 0


counter = Counter()


def caller(scope: Scope) -> str:
    """The visitor's address. X-Forwarded-For is ignored because anyone can write it."""
    address = (scope.get("client") or ("unknown",))[0]
    if os.getenv("RENDER"):
        # Render sits behind Cloudflare, which overwrites this header.
        for name, value in scope["headers"]:
            if name == b"cf-connecting-ip":
                address = value.decode("latin-1").strip()
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return "unknown"
    if ip.version == 6:
        # One home connection holds a whole /64.
        return str(ipaddress.ip_network(f"{ip}/64", strict=False).network_address)
    return str(ip)


class Guard:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path, method = scope["path"], scope["method"]
        started = False

        async def reply(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                have = {name.lower() for name, _ in message["headers"]}
                extra = dict(HEADERS)
                if path not in DOCS:
                    extra["content-security-policy"] = "default-src 'none'; frame-ancestors 'none'"
                if path.startswith("/portal"):
                    extra["cache-control"] = "no-store"
                message["headers"] = [
                    *message["headers"],
                    *(
                        (name.encode(), value.encode())
                        for name, value in extra.items()
                        if name.encode() not in have
                    ),
                ]
                if message["status"] == 401:
                    counter.add(f"refused {who}", REFUSED[1])
            await send(message)

        async def refuse(status: int, detail: str, wait: int = 0) -> None:
            headers = [(b"content-type", b"application/json")]
            if wait:
                headers.append((b"retry-after", str(wait).encode()))
            await reply({"type": "http.response.start", "status": status, "headers": headers})
            body = json.dumps({"detail": detail}).encode()
            await send({"type": "http.response.body", "body": body})

        who = caller(scope)
        if method != "OPTIONS" and path != "/healthz":
            prefix, _, limit, seconds = next(
                rate for rate in RATES if path.startswith(rate[0]) and rate[1] in ("", method)
            )
            key = f"{prefix} {who}"
            wait = counter.wait(key, limit)
            if path.startswith("/portal"):
                wait = max(wait, counter.wait(f"refused {who}", REFUSED[0]))
            if wait:
                await refuse(429, "Too many requests. Wait a little, then try again.", wait)
                return
            counter.add(key, seconds)

        most = UPLOAD_LIMIT if path == UPLOAD_PATH else BODY_LIMIT
        said = dict(scope["headers"]).get(b"content-length", b"0")
        if not said.isdigit() or int(said) > most:
            await refuse(413, TOO_LARGE)
            return
        seen = 0

        async def take() -> Message:
            # A sender can leave the size out, or lie about it.
            nonlocal seen
            message = await receive()
            seen += len(message.get("body", b""))
            if seen > most:
                raise HTTPException(413, TOO_LARGE)
            return message

        try:
            await self.app(scope, take, reply)
        except Exception:
            # Answered here, inside the cross-site rules. Further out, a browser would only
            # say that it could not connect.
            logger.exception("%s %s failed", method, path)
            if started:
                raise
            await refuse(500, BROKEN)
