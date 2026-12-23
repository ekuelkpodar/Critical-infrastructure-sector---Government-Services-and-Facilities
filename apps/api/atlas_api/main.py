"""Government Services and Facilities Intelligence Atlas API."""
from __future__ import annotations

import json
import logging
import sys
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from sector_core.settings import get_settings

from .deps import client_ip, limiter
from .routers import interactive, private, public


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {"ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"), "level": record.levelname, "logger": record.name, "msg": record.getMessage()}
        payload.update(getattr(record, "extra_fields", {}))
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload)


def configure_logging() -> logging.Logger:
    log = logging.getLogger("atlas")
    if not log.handlers:
        h = logging.StreamHandler(sys.stdout)
        h.setFormatter(JsonFormatter())
        log.addHandler(h)
        log.setLevel(logging.INFO)
        log.propagate = False
    return log


log = configure_logging()
settings = get_settings()

app = FastAPI(
    title="Government Services and Facilities Intelligence Atlas API",
    version="0.1.0",
    description=("Public, educational and statistical data about U.S. government services and facilities. Every statistical observation carries its "
                 "source, reporting period and limitations. Public endpoints return only visible records with a public classification."),
    docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None,
)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
                   allow_credentials=True, allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Content-Type", "X-CSRF-Token"])


@app.middleware("http")
async def guard(request: Request, call_next):
    start = time.perf_counter()
    rid = uuid.uuid4().hex[:12]
    if request.url.path.startswith("/api/") and not limiter.allow(f"all:{client_ip(request)}", settings.rate_limit_per_minute):
        return JSONResponse({"detail": "Rate limit exceeded"}, status_code=429, headers={"Retry-After": "60"})
    try:
        response = await call_next(request)
    except Exception:
        log.exception("unhandled error", extra={"extra_fields": {"request_id": rid, "path": request.url.path}})
        return JSONResponse({"detail": "Internal error", "request_id": rid}, status_code=500)
    response.headers.update({
        "X-Request-ID": rid, "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" if not request.url.path.startswith("/api/docs") else
        "default-src 'self' https://cdn.jsdelivr.net 'unsafe-inline'; img-src 'self' data: https://fastapi.tiangolo.com",
    })
    private_path = any(request.url.path.startswith(p) for p in ("/api/v1/auth", "/api/v1/assessments", "/api/v1/admin", "/api/v1/me"))
    if not private_path and request.method == "GET":
        response.headers["Cache-Control"] = "no-cache"  # a retraction must take effect at once
    if private_path:
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Robots-Tag"] = "noindex, nofollow"
    log.info("request", extra={"extra_fields": {"request_id": rid, "method": request.method, "path": request.url.path, "status": response.status_code,
                                                 "ms": round((time.perf_counter() - start) * 1000, 1)}})
    return response


@app.get("/api/health", tags=["operations"])
def health() -> dict:
    return {"status": "ok", "version": app.version}


app.include_router(public.router, prefix="/api/v1")
app.include_router(interactive.router, prefix="/api/v1")
app.include_router(private.router, prefix="/api/v1")
