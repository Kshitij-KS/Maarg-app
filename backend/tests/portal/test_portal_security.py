from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.server import app
from app.portal.api import auth
from app.portal.db import portal_tables
from tests.portal.test_portal_api import _register_payload

client = TestClient(app)
ADMIN = {"authorization": "Bearer test-only-reviewer-token"}


@pytest.fixture(autouse=True)
def _tables(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(portal_tables, "PORTAL_FIXTURES_DIR", tmp_path)


@pytest.mark.parametrize("value", ["", "portal-demo-admin-token"])
def test_reviewing_is_off_without_a_private_token(
    value: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("PORTAL_ADMIN_TOKEN", value)
    for token in ("portal-demo-admin-token", "", "None"):
        response = client.get(
            "/portal/admin/registrations", headers={"authorization": f"Bearer {token}"}
        )
        assert response.status_code == 503


def test_published_signing_secret_is_ignored(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PORTAL_JWT_SECRET", "hacknation-demo-portal-secret")
    assert auth._secret() != b"hacknation-demo-portal-secret"
    monkeypatch.delenv("PORTAL_JWT_SECRET")
    assert auth._secret() != b"hacknation-demo-portal-secret"


def _register() -> dict:
    response = client.post("/portal/register", json=_register_payload())
    assert response.status_code == 200
    return response.json()


def test_status_page_never_returns_contact_details() -> None:
    row = client.get(f"/portal/register/{_register()['registration_id']}").json()
    assert row["status"] == "pending"
    assert not [key for key in row if "contact" in key or "phone" in key or "email" in key]


def test_each_approval_gets_its_own_password_shown_once() -> None:
    created = _register()
    approved = client.patch(
        f"/portal/admin/registrations/{created['registration_id']}",
        headers=ADMIN,
        json={"status": "approved", "matched_facility_id": created["matched_facility_id"]},
    )
    assert approved.status_code == 200
    password = approved.json()["temporary_password"]
    assert password and password != "PortalDemo123!"
    listed = client.get("/portal/admin/registrations", headers=ADMIN).json()
    assert "temporary_password" not in listed[0]

    login = client.post(
        "/portal/login", json={"email": "facility-admin@example.org", "password": password}
    )
    assert login.status_code == 200
    me = client.get(
        "/portal/me", headers={"authorization": f"Bearer {login.json()['access_token']}"}
    )
    assert me.status_code == 200
    assert "password_hash" not in me.text


def test_dashboard_gives_the_hospital_the_same_answer_patients_see() -> None:
    from app.portal.services.dashboard_service import dashboard_response
    from app.shared.catalog import load_facility_trust

    saharsa = next(f for f in load_facility_trust() if f.facility_id == "F00002")
    rows = {row.capability: row for row in dashboard_response(saharsa, []).capabilities}
    assert rows["c_section"].status_label == "Don't rely on it"
    assert "anaesthetist" in rows["c_section"].explanation


def test_the_account_printed_on_the_old_sign_in_page_no_longer_works() -> None:
    reply = TestClient(app).post(
        "/portal/login", json={"email": "Portal-Demo@maarg.test", "password": "PortalDemo123!"}
    )
    assert reply.status_code == 401
