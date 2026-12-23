"""Shared dependencies: sessions, authentication, authorisation, rate limiting, audit."""
from __future__ import annotations

import hashlib
import hmac
import ipaddress
import secrets
import time
from collections import defaultdict, deque
from datetime import timedelta
from typing import Annotated

from fastapi import Cookie, Depends, Header, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from sector_core import models as m
from sector_core.db import get_session
from sector_core.publication import has_role, utcnow
from sector_core.settings import get_settings

Db = Annotated[Session, Depends(get_session)]
COOKIE = "atlas_session"


# ----------------------------------------------------------------------------- passwords and sessions
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt$14$8$1${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, ln, r, p, salt, dk = stored.split("$")
        calc = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2 ** int(ln), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(calc.hex(), dk)
    except Exception:
        return False


def _digest(token: str) -> str:
    # Tokens are random 256-bit values; the keyed hash means a database leak does not yield usable sessions.
    return hmac.new(get_settings().session_secret.encode(), token.encode(), hashlib.sha256).hexdigest()


def create_session(db: Session, user: m.UserProfile) -> tuple[str, str]:
    db.execute(delete(m.UserSession).where(m.UserSession.expires_at < utcnow()))
    token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(24)
    db.add(m.UserSession(token_hash=_digest(token), csrf_token=csrf, user_id=user.id,
                         expires_at=utcnow() + timedelta(hours=get_settings().session_ttl_hours)))
    return token, csrf


class Principal:
    def __init__(self, user: m.UserProfile | None, session: m.UserSession | None) -> None:
        self.user, self.session = user, session

    @property
    def role(self) -> str:
        return self.user.role if self.user else "public"

    @property
    def id(self) -> int | None:
        return self.user.id if self.user else None


def current_principal(db: Db, atlas_session: Annotated[str | None, Cookie()] = None) -> Principal:
    if not atlas_session:
        return Principal(None, None)
    sess = db.scalar(select(m.UserSession).where(m.UserSession.token_hash == _digest(atlas_session)))
    if sess is None or sess.expires_at < utcnow():
        return Principal(None, None)
    user = db.get(m.UserProfile, sess.user_id)
    if user is None or not user.is_active:
        return Principal(None, None)
    return Principal(user, sess)


Who = Annotated[Principal, Depends(current_principal)]


def require_user(who: Who, request: Request, x_csrf_token: Annotated[str | None, Header()] = None) -> Principal:
    """Authenticated user; state-changing requests must also present the session's CSRF token."""
    if who.user is None:
        raise HTTPException(401, "Sign in required")
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        if not x_csrf_token or not hmac.compare_digest(x_csrf_token, who.session.csrf_token):
            raise HTTPException(403, "Missing or invalid CSRF token")
    return who


User = Annotated[Principal, Depends(require_user)]


def require_role(role: str):
    def dep(who: User) -> Principal:
        if not has_role(who.role, role):
            raise HTTPException(403, f"Requires the {role} role")
        return who
    return dep


def audit(db: Session, who: Principal | None, action: str, target: str | None = None, **detail) -> None:
    db.add(m.AuditLog(actor_id=who.id if who else None, actor_role=who.role if who else "public", action=action, target=target, detail=detail))


# ----------------------------------------------------------------------------- rate limiting
class SlidingWindow:
    """In-memory sliding-window limiter (per process). Use Redis for multi-process deployments."""

    def __init__(self) -> None:
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window: float = 60.0) -> bool:
        now = time.monotonic()
        q = self.hits[key]
        while q and q[0] <= now - window:
            q.popleft()
        if len(q) >= limit:
            return False
        q.append(now)
        if len(self.hits) > 50_000:
            self.hits.clear()
        return True

    def reset(self) -> None:
        self.hits.clear()


limiter = SlidingWindow()


def client_ip(request: Request) -> str:
    """Peer address. X-Forwarded-For is ignored unless the peer is a configured proxy, because a visitor can forge it."""
    peer = request.client.host if request.client else "unknown"
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[-1].strip() if forwarded and _is_trusted(peer) else peer


def _is_trusted(peer: str) -> bool:
    try:
        address = ipaddress.ip_address(peer)
    except ValueError:
        return False
    return any(address in ipaddress.ip_network(x.strip(), strict=False)
               for x in get_settings().trusted_proxies.split(",") if x.strip())


def strict_limit(bucket: str, per_minute: int | None = None):
    def dep(request: Request) -> None:
        s = get_settings()
        n = (per_minute or s.auth_rate_limit_per_minute) * s.rate_limit_multiplier
        if not limiter.allow(f"{bucket}:{client_ip(request)}", n):
            raise HTTPException(429, "Too many requests; please wait a minute and try again")
    return dep
