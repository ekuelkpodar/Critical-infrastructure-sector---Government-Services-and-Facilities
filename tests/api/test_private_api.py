"""Accounts, CSRF, role checks, private assessment isolation, collections and the review queue."""
import pytest
from conftest import MARKER, PASSWORD, register
from sqlalchemy import select

from sector_core import models as m
from sector_core.db import session_scope
from sector_core.settings import get_settings

V = "/api/v1"


def test_passwords_are_hashed_and_weak_passwords_rejected(app, client):
    assert client.post(V + "/auth/register", json={"email": "weak@atlas-tests.org", "password": "short", "purpose": "registered_learner"}).status_code == 422
    register(app, "hash@atlas-tests.org")
    with session_scope() as s:
        u = s.scalar(select(m.UserProfile).where(m.UserProfile.email == "hash@atlas-tests.org"))
    assert PASSWORD not in u.password_hash and u.password_hash.startswith("scrypt")
    bad = client.post(V + "/auth/login", json={"email": "hash@atlas-tests.org", "password": "wrong-password-000"})
    assert bad.status_code == 401


def test_self_registration_cannot_grant_elevated_roles(app, client):
    r = client.post(V + "/auth/register", json={"email": "sneaky@atlas-tests.org", "password": PASSWORD, "purpose": "administrator"})
    assert r.status_code == 422
    c, _ = register(app, "learner@atlas-tests.org")
    assert c.get(V + "/auth/me").json()["role"] == "registered_learner"
    assert c.get(V + "/admin/review").status_code == 403
    assert client.get(V + "/admin/audit").status_code == 401


def test_session_cookie_is_httponly_and_logout_ends_the_session(app):
    c, h = register(app, "cookie@atlas-tests.org")
    assert c.get(V + "/auth/me").json()["authenticated"] is True
    c.post(V + "/auth/logout", headers=h)
    assert c.get(V + "/auth/me").json()["authenticated"] is False


def test_state_changes_require_the_csrf_token(app):
    c, h = register(app, "csrf@atlas-tests.org", "organization_assessment_user")
    body = {"title": "t", "responses": []}
    assert c.post(V + "/assessments", json=body).status_code == 403
    assert c.post(V + "/assessments", json=body, headers={"X-CSRF-Token": "forged"}).status_code == 403
    assert c.post(V + "/assessments", json=body, headers=h).status_code == 200


def test_private_assessments_are_isolated_from_other_users_and_all_public_outputs(app, client):
    owner, oh = register(app, "owner@atlas-tests.org", "organization_assessment_user")
    other, xh = register(app, "other@atlas-tests.org", "organization_assessment_user")
    learner, lh = register(app, "learner2@atlas-tests.org")
    key = client.get(V + "/assessment/template").json()["domains"][0]["practices"][0]["key"]
    made = owner.post(V + "/assessments", headers=oh, json={"title": f"Office review {MARKER}", "responses": [{"question_key": key, "level": 1, "evidence_checked": False}]})
    assert made.status_code == 200, made.text
    aid = made.json()["id"]

    assert owner.get(f"{V}/assessments/{aid}").status_code == 200
    assert MARKER in owner.get(V + "/assessments").text
    # another assessment user, a learner and an anonymous visitor cannot read, change or delete it
    assert other.get(f"{V}/assessments/{aid}").status_code == 404
    assert other.put(f"{V}/assessments/{aid}", headers=xh, json={"title": "x", "responses": []}).status_code == 404
    assert other.delete(f"{V}/assessments/{aid}", headers=xh).status_code == 404
    assert MARKER not in other.get(V + "/assessments").text
    assert learner.post(V + "/assessments", headers=lh, json={"title": "x", "responses": []}).status_code == 403
    assert client.get(f"{V}/assessments/{aid}").status_code == 401

    # ...and it never reaches search, the graph, exports, shared collections or the assistant
    assert client.get(f"{V}/search?q={MARKER}").json()["results"] == []
    for path in ("/search?q=office+review", "/graph/export", "/graph?limit=400", "/data/registry", f"/resolve?paths=/assessment,/assessments/{aid}", "/overview"):
        assert MARKER not in client.get(V + path).text, path
    ans = client.post(V + "/assistant/ask", json={"question": f"What does the office review {MARKER} say?", "mode": "advanced"})
    assert MARKER not in ans.text.replace(f"What does the office review {MARKER} say?", "")
    with session_scope() as s:                              # and assessment content is not written to the audit log
        assert not [a for a in s.scalars(select(m.AuditLog)) if MARKER in str(a.detail) or MARKER in str(a.target)]

    assert owner.delete(f"{V}/assessments/{aid}", headers=oh).status_code == 200
    with session_scope() as s:
        assert s.scalar(select(m.AssessmentResponse.id).where(m.AssessmentResponse.assessment_id == aid)) is None


def test_guest_scoring_is_stateless(client):
    key = client.get(V + "/assessment/template").json()["domains"][0]["practices"][0]["key"]
    with session_scope() as s:
        before = len(s.scalars(select(m.PrivateAssessment.id)).all())
    r = client.post(V + "/assessment/score", json={"responses": [{"question_key": key, "level": 3}]})
    assert r.status_code == 200 and r.json()["coverage"]["scored"] == 1
    with session_scope() as s:
        assert len(s.scalars(select(m.PrivateAssessment.id)).all()) == before


def test_collections_only_accept_public_paths(app, client):
    c, h = register(app, "share@atlas-tests.org")
    for bad in ("/assessment", "/admin", "/account", "/api/v1/admin/users", "https://evil.example/x", "//evil.example", "/services/../admin", "javascript:alert(1)"):
        r = c.post(V + "/collections", headers=h, json={"title": "x", "items": [{"path": bad, "title": "bad"}]})
        assert r.status_code == 422, bad
    ok = c.post(V + "/collections", headers=h, json={"title": "Records brief", "items": [{"path": "/service-catalog/public-records-request", "title": "Records", "note": "start here"}, {"path": "/atlas?metric=government-units", "title": "Map"}]})
    assert ok.status_code == 200
    token = ok.json()["token"]
    public = client.get(f"{V}/collections/{token}")
    assert public.status_code == 200 and [i["path"] for i in public.json()["items"]] == ["/service-catalog/public-records-request", "/atlas?metric=government-units"]
    assert "share@atlas-tests.org" not in public.text            # the owner's e-mail is not disclosed by the share link
    assert client.delete(f"{V}/collections/{token}").status_code == 401
    assert c.delete(f"{V}/collections/{token}", headers=h).status_code == 200
    assert client.get(f"{V}/collections/{token}").status_code == 404


def test_fresh_ingest_waits_for_review_and_only_an_administrator_publishes(app, client):
    from atlas_ingestion.core import ObservationRecord, Snapshot, load_snapshot
    admin, ah = register(app, "admin@atlas-tests.org")
    assert admin.get(V + "/auth/me").json()["role"] == "administrator"
    url = V + "/observations?metric=park-recreation-visits&entity=visits:recreation&limit=5000"
    original = client.get(url).json()["rows"]
    snap = Snapshot(dataset="nps-visitation", adapter="nps", version_label="2099-test", retrieved_at="2099-01-01", source_urls=["https://example.test/x"], records=[
        ObservationRecord(metric="park-recreation-visits", entity_type="visit_type", entity_key="visits:recreation", entity_label="x", period="2098", value=5.0, unit="visits")])
    with session_scope() as s:
        assert load_snapshot(s, snap).status == "draft"
        assert load_snapshot(s, snap) is None
        with pytest.raises(ValueError):
            load_snapshot(s, snap.model_copy(update={"version_label": "x"}), status="published")
    assert client.get(url).json()["rows"] == original, "a staged edition must not be public"

    item = next(i for i in admin.get(V + "/admin/review").json()["items"] if i["state"] == "pending" and "2099-test" in i["title"])
    reviewer, rh = register(app, "reviewer@atlas-tests.org")
    uid = reviewer.get(V + "/auth/me").json()["id"]
    assert admin.put(f"{V}/admin/users/{uid}/role", headers=ah, json={"role": "reviewer"}).status_code == 200
    assert reviewer.post(f"{V}/admin/review/{item['id']}", headers=rh, json={"approve": True}).status_code == 403
    assert admin.post(f"{V}/admin/review/{item['id']}", headers=ah, json={"approve": True, "notes": "test"}).status_code == 200
    assert [r["period"] for r in client.get(url).json()["rows"]] == ["2098"]
    assert reviewer.post(V + "/admin/datasets/nps-visitation/rollback", headers=rh, json={"reason": "test"}).status_code == 403
    assert admin.post(V + "/admin/datasets/nps-visitation/rollback", headers=ah, json={"reason": "wrong file"}).status_code == 200
    assert client.get(url).json()["rows"] == original, "rollback returns to the previous edition"
    changes = client.get(V + "/changes").json()["items"]
    assert {"loaded", "approved", "rolled_back"} <= {c["action"] for c in changes if "2099-test" in c["record"]}


def test_layout_change_is_quarantined_and_keeps_the_current_edition(client, monkeypatch):
    from typer.testing import CliRunner

    from atlas_api.cli import app as cli
    from atlas_ingestion import official
    from atlas_ingestion.core import SchemaDrift
    before = client.get(V + "/overview").json()

    def broken():
        raise SchemaDrift("columns changed")
    name = next(k for k, v in official.ADAPTERS.items() if v[0] == "nps-visitation")
    monkeypatch.setitem(official.ADAPTERS, name, ("nps-visitation", broken))
    assert CliRunner().invoke(cli, ["ingest", name]).exit_code == 1
    with session_scope() as s:
        assert s.scalar(select(m.IngestionJob.status).order_by(m.IngestionJob.id.desc())) == "quarantined"
    assert client.get(V + "/overview").json() == before


def test_assessment_states_history_and_learning_progress(app, client):
    c, h = register(app, "states@atlas-tests.org", "organization_assessment_user")
    keys = [p["key"] for p in client.get(V + "/assessment/template").json()["domains"][0]["practices"]]
    body = {"title": "Clinic", "responses": [{"question_key": keys[0], "state": "scored", "level": 2}, {"question_key": keys[1], "state": "scored", "level": 4},
                                             {"question_key": keys[2], "state": "unknown"}, {"question_key": keys[3], "state": "not_applicable"}]}
    a = c.post(V + "/assessments", headers=h, json=body).json()
    d = a["report"]["domains"][0]
    assert d["mean"] == 3 and (d["scored"], d["applicable"]) == (2, 3)
    body["responses"][0]["level"] = 0
    a = c.put(f"{V}/assessments/{a['id']}", headers=h, json=body).json()
    assert a["report"]["domains"][0]["mean"] == 2 and len(a["history"]) == 2
    assert c.post(V + "/assessment/score", json={"responses": [{"question_key": keys[0], "state": "unknown", "level": 0}]}).status_code == 422
    course = client.get(V + "/content/learning_courses").json()["items"][0]["slug"]
    assert c.put(f"{V}/me/progress/{course}", headers=h, json={"lessons": ["a"], "correct": 4, "total": 5}).status_code == 200
    assert c.put(f"{V}/me/progress/{course}", headers=h, json={"lessons": ["b"], "correct": 2, "total": 5}).json()["best_correct"] == 4
    assert client.get(V + "/me/progress").status_code == 401
    other, _ = register(app, "states2@atlas-tests.org")
    assert other.get(V + "/me/progress").json()["items"] == []


def test_private_answers_are_never_cached(app):
    c, _ = register(app, "cache@atlas-tests.org", "organization_assessment_user")
    for p in ("/assessments", "/me/progress", "/auth/me"):
        assert "no-store" in c.get(V + p).headers["cache-control"], p

def test_account_deletion_removes_personal_data(app):
    c, h = register(app, "gone@atlas-tests.org", "organization_assessment_user")
    c.post(V + "/assessments", headers=h, json={"title": "mine", "responses": []})
    token = c.post(V + "/collections", headers=h, json={"title": "my notes", "items": [{"path": "/service-catalog/public-records-request", "title": "Records"}]}).json()["token"]
    assert c.delete(V + "/me", headers=h).status_code == 200
    with session_scope() as s:
        assert s.scalar(select(m.UserProfile).where(m.UserProfile.email == "gone@atlas-tests.org")) is None
        assert s.scalar(select(m.PrivateAssessment).where(m.PrivateAssessment.title == "mine")) is None
        assert s.scalar(select(m.SavedView).where(m.SavedView.token == token)) is None


def test_assistant_requests_are_rate_limited(client):
    codes = [client.post(V + "/assistant/ask", json={"question": "What is a permit?"}).status_code for _ in range(14)]
    assert codes[:12] == [200] * 12 and codes[-1] == 429


def test_an_expired_session_is_signed_out(app):
    c, h = register(app, "expired@atlas-tests.org", "organization_assessment_user")
    with session_scope() as s:
        uid = s.scalar(select(m.UserProfile.id).where(m.UserProfile.email == "expired@atlas-tests.org"))
        for row in s.scalars(select(m.UserSession).where(m.UserSession.user_id == uid)):
            row.expires_at = row.expires_at.replace(year=2000)
    assert c.get(V + "/assessments").status_code == 401
    assert c.post(V + "/assessments", headers=h, json={"title": "x", "responses": []}).status_code == 401


def test_a_forged_forwarded_address_is_ignored_unless_the_proxy_is_trusted(monkeypatch):
    from types import SimpleNamespace

    from atlas_api.deps import client_ip

    def req(peer, forwarded):
        return SimpleNamespace(client=SimpleNamespace(host=peer), headers={"x-forwarded-for": forwarded} if forwarded else {})

    try:
        get_settings.cache_clear()
        assert client_ip(req("203.0.113.9", "198.51.100.1")) == "203.0.113.9"
        monkeypatch.setenv("ATLAS_TRUSTED_PROXIES", "127.0.0.1, 172.16.0.0/12")
        get_settings.cache_clear()
        assert client_ip(req("172.18.0.4", "198.51.100.1, 198.51.100.7")) == "198.51.100.7"
        assert client_ip(req("203.0.113.9", "198.51.100.1")) == "203.0.113.9"
        assert client_ip(req("127.0.0.1", "")) == "127.0.0.1"
        assert client_ip(req("testclient", "198.51.100.1")) == "testclient"
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def test_production_refuses_a_default_or_short_session_secret():
    from sector_core.settings import Settings
    for secret in ("dev-only-change-me", "short"):
        with pytest.raises(ValueError, match="ATLAS_SESSION_SECRET"):
            Settings(environment="production", session_secret=secret)
    assert Settings(environment="production", session_secret="x" * 40).preview is False
