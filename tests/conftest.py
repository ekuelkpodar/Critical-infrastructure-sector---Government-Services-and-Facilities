"""Shared fixtures: every test run builds a fresh database from migrations + committed seeds in a temp directory."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest

_TMP = tempfile.mkdtemp(prefix="atlas-test-")
# Default: a throwaway SQLite file. Set ATLAS_TEST_DATABASE_URL to an EMPTY PostgreSQL database to run the same suite there.
os.environ["ATLAS_DATABASE_URL"] = os.environ.get("ATLAS_TEST_DATABASE_URL") or f"sqlite:///{Path(_TMP) / 'atlas-test.db'}"
os.environ["ATLAS_AUTH_RATE_LIMIT_PER_MINUTE"] = "10000"
os.environ["ATLAS_RATE_LIMIT_PER_MINUTE"] = "100000"
os.environ["ATLAS_ENVIRONMENT"] = "development"
os.environ["ATLAS_ANTHROPIC_API_KEY"] = ""          # tests always exercise the no-key (extractive) assistant
os.environ["ATLAS_BOOTSTRAP_ADMIN_EMAIL"] = "admin@atlas-tests.org"

from sector_core.db import reset_engine, session_scope  # noqa: E402
from sector_core.settings import get_settings  # noqa: E402

MARKER = "ZZQPRIVATEMARKER"
PASSWORD = "test-only-password-123"


@pytest.fixture(scope="session")
def seeded() -> dict:
    get_settings.cache_clear()
    reset_engine()
    from atlas_api.cli import migrate
    from atlas_api.seed import run_seed

    migrate("head")
    with session_scope() as s:
        report = run_seed(s)
    return report


@pytest.fixture(scope="session")
def app(seeded):
    from atlas_api.main import app as fastapi_app
    return fastapi_app


@pytest.fixture(autouse=True)
def fresh_rate_limits():
    """Each test starts with an empty limiter. test_private_api checks that the limits themselves work."""
    from atlas_api.deps import limiter
    limiter.reset()


@pytest.fixture()
def client(app):
    from fastapi.testclient import TestClient
    with TestClient(app) as c:
        yield c


def register(app, email: str, purpose: str = "registered_learner"):
    """Return (client, csrf_headers) for a freshly registered user (or logged in if it already exists)."""
    from fastapi.testclient import TestClient
    c = TestClient(app)
    r = c.post("/api/v1/auth/register", json={"email": email, "password": PASSWORD, "display_name": "Test", "purpose": purpose})
    if r.status_code != 200:
        r = c.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return c, {"X-CSRF-Token": r.json()["csrf_token"]}
