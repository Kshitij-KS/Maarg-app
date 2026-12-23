"""Things an attacker would try."""

from __future__ import annotations

import base64
import json
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.server import app
from app.portal.api.auth import hash_password
from app.portal.db import portal_tables
from app.portal.db.portal_tables import append_record, audit_events
from app.portal.schemas.portal_schemas import PortalAuditEvent, PortalUser
from app.reasoning.tracing.mlflow_setup import current_trace_id, traced

client = TestClient(app)
ADMIN = {"authorization": "Bearer test-only-reviewer-token"}
PASSWORD = "Correct-Horse-9"


@pytest.fixture(autouse=True)
def _tables(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(portal_tables, "PORTAL_FIXTURES_DIR", tmp_path)


@pytest.fixture
def user() -> PortalUser:
    return append_record(
        "portal_users",
        PortalUser(
            user_id="u1",
            facility_id="F00001",
            registration_id="r1",
            email="desk@example.org",
            password_hash=hash_password(PASSWORD),
            created_at=datetime.now(UTC),
        ),
    )


def _login(password: str = PASSWORD, email: str = "desk@example.org"):
    return client.post("/portal/login", json={"email": email, "password": password})


def _auth(tokens: dict[str, str]) -> dict[str, str]:
    return {"authorization": f"Bearer {tokens['access_token']}"}


def test_every_answer_carries_security_headers_even_refusals() -> None:
    for response in (client.get("/healthz"), client.get("/nothing"), client.get("/portal/me")):
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["x-frame-options"] == "DENY"
        assert "default-src 'none'" in response.headers["content-security-policy"]
    assert client.get("/portal/me").headers["cache-control"] == "no-store"


def test_a_flood_of_searches_is_slowed_and_the_browser_is_told_why() -> None:
    origin = {"origin": "http://localhost:3000"}
    codes = [
        client.post("/api/query", json={"text": "dialysis"}, headers=origin) for _ in range(61)
    ]
    assert [r.status_code for r in codes[:60]] == [200] * 60
    assert codes[60].status_code == 429
    assert int(codes[60].headers["retry-after"]) > 0
    assert codes[60].headers["access-control-allow-origin"] == "http://localhost:3000"
    assert client.get("/healthz").status_code == 200


def test_a_forged_address_does_not_reset_the_limit() -> None:
    for i in range(60):
        client.post(
            "/api/query",
            json={"text": "x"},
            headers={"x-forwarded-for": f"10.0.0.{i}", "cf-connecting-ip": f"10.0.1.{i}"},
        )
    assert client.post("/api/query", json={"text": "x"}).status_code == 429


def test_huge_requests_are_refused_with_or_without_a_size() -> None:
    big = b'{"text": "' + b"a" * 70_000 + b'"}'
    kind = {"content-type": "application/json"}
    assert client.post("/api/query", content=big, headers=kind).status_code == 413

    def pieces() -> Iterator[bytes]:
        for start in range(0, len(big), 8_000):
            yield big[start : start + 8_000]

    assert client.post("/api/query", content=pieces(), headers=kind).status_code == 413


@pytest.mark.parametrize(
    "body",
    [
        '{"text": "%s"}' % ("a" * 501),
        '{"text": "x", "user_lat": NaN, "user_lon": 1}',
        '{"text": "x", "user_lat": 1, "user_lon": 9999}',
        '{"text": "x", "max_distance_km": Infinity}',
        '{"text": "x", "top_k": 1000000}',
        '{"text": "x", "top_k": -1}',
        "[" * 5_000,
    ],
)
def test_nonsense_searches_are_refused_not_crashed_on(body: str) -> None:
    response = client.post(
        "/api/query", content=body, headers={"content-type": "application/json"}
    )
    # How deep nesting is refused depends on the Python version.
    assert response.status_code in ({400, 422} if body.startswith("[") else {422})


def test_only_our_own_site_may_call_from_a_browser() -> None:
    response = client.get("/api/desert", headers={"origin": "https://evil.example"})
    assert "access-control-allow-origin" not in response.headers


def test_cache_numbers_need_the_reviewer_token() -> None:
    assert client.get("/api/cache/stats").status_code == 401
    assert client.get("/api/cache/stats", headers=ADMIN).status_code == 200


def test_guessing_the_reviewer_token_is_cut_off() -> None:
    for i in range(30):
        bad = {"authorization": f"Bearer guess-{i}"}
        assert client.get("/portal/admin/updates", headers=bad).status_code == 401
    assert client.get("/portal/admin/updates", headers=ADMIN).status_code == 429


def test_guessing_a_password_stops_and_never_says_which_emails_exist(user: PortalUser) -> None:
    for email in (user.email, "nobody@example.org"):
        replies = [_login("wrong", email) for _ in range(6)]
        assert [r.status_code for r in replies] == [401] * 5 + [429]
        assert replies[0].json() == {"detail": "Invalid email or password."}
    # The right password gives nothing away while locked.
    assert _login().status_code == 429


def test_tokens_cannot_be_edited_or_unsigned(user: PortalUser) -> None:
    head, body, signature = _login().json()["access_token"].split(".")
    claims = json.loads(base64.urlsafe_b64decode(body + "=="))
    claims["user_id"], claims["role"] = "someone-else", "org_owner"
    forged = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
    none = base64.urlsafe_b64encode(b'{"alg":"none"}').decode().rstrip("=")
    for token in (f"{head}.{forged}.{signature}", f"{none}.{forged}.", "a.b.c", "%%%", "."):
        response = client.get("/portal/me", headers={"authorization": f"Bearer {token}"})
        assert response.status_code == 401


def test_a_refresh_token_works_once_and_a_replay_signs_everyone_out(user: PortalUser) -> None:
    first = _login().json()
    again = {"refresh_token": first["refresh_token"]}
    second = client.post("/portal/token/refresh", json=again).json()
    assert client.get("/portal/me", headers=_auth(first)).status_code == 401
    assert client.get("/portal/me", headers=_auth(second)).status_code == 200
    assert client.post("/portal/token/refresh", json=again).status_code == 401
    assert client.get("/portal/me", headers=_auth(second)).status_code == 401


def test_changing_the_password_ends_every_session(user: PortalUser) -> None:
    old, mine = _login().json(), _login().json()
    response = client.post(
        "/portal/password/change",
        json={"current_password": PASSWORD, "new_password": "Another-Horse-10"},
        headers=_auth(mine),
    )
    assert response.status_code == 200
    assert client.get("/portal/me", headers=_auth(old)).status_code == 401


def test_a_file_that_can_run_code_is_refused_whatever_it_is_called(user: PortalUser) -> None:
    where = {
        "location_lat": "25.9",
        "location_lon": "86.7",
        "location_accuracy_m": "10",
        "location_captured_at": "2026-04-26T06:35:00Z",
    }
    headers = _auth(_login().json())

    def send(name: str, data: bytes, kind: str, **more: str):
        return client.post(
            "/portal/proof/upload",
            headers=headers,
            data=where | more,
            files={"file": (name, data, kind)},
        )

    svg = b'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'
    assert send("x.svg", svg, "image/svg+xml").status_code == 422
    assert send("x.jpg", b"<script>alert(1)</script>", "image/jpeg").status_code == 422
    jpeg = b"\xff\xd8\xff rest"
    assert send("x.jpg", jpeg, "image/jpeg", location_lat="nan").status_code == 422
    assert send("x.jpg", jpeg + b"0" * (12 * 1024 * 1024), "image/jpeg").status_code == 413
    saved = send("../../../../x.html", jpeg, "text/html")
    assert saved.status_code == 200
    assert saved.json()["mime_type"] == "image/jpeg"
    assert ".." not in saved.json()["storage_path"]


def test_registration_refuses_script_links_and_endless_text() -> None:
    good = {
        "facility_name": "A", "facility_type": "B", "official_phone": "1",
        "official_email": "a@b.in", "address_line1": "x", "address_city": "x",
        "address_state_or_region": "x", "address_zip_or_postcode": "1",
        "contact_person_name": "x", "contact_person_role": "x", "contact_person_phone": "1",
        "contact_person_email": "a@b.in", "proof_documents": ["x"], "declaration_confirmed": True,
    }
    assert client.post("/portal/register", json=good | {"official_website": ""}).status_code == 200
    for change in (
        {"official_website": "javascript:alert(1)"},
        {"contact_person_email": "not an email"},
        {"facility_name": "a" * 301},
        {"proof_documents": ["x"] * 11},
    ):
        assert client.post("/portal/register", json=good | change).status_code == 422


def test_saves_made_at_the_same_moment_are_all_kept() -> None:
    def save(i: int) -> None:
        now = datetime.now(UTC)
        append_record(
            "audit_events", PortalAuditEvent(event_id=str(i), event_type="t", created_at=now)
        )

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(save, range(40)))
    assert len(audit_events()) == 40


def test_requests_at_the_same_moment_keep_their_own_trace() -> None:
    @traced("inner")
    def inner() -> str:
        return current_trace_id()

    @traced("outer")
    def outer(_: int) -> tuple[str, str]:
        return current_trace_id(), inner()

    with ThreadPoolExecutor(8) as pool:
        pairs = list(pool.map(outer, range(200)))
    assert all(a == b for a, b in pairs)
    assert len({a for a, _ in pairs}) == 200
