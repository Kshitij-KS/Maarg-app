"""What a stress test found: things that only break when requests overlap or arrive out of order."""

from __future__ import annotations

import io
import sys
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.api.server import app
from app.portal.db import portal_tables
from app.portal.schemas.portal_schemas import RegistrationCreate
from app.shared.cache import TimedLRUCache
from tests.portal.test_portal_api import _register_payload

client = TestClient(app, raise_server_exceptions=False)
ADMIN = {"authorization": "Bearer test-only-reviewer-token"}
FORM = _register_payload()
EMAIL = FORM["contact_person_email"]


@pytest.fixture(autouse=True)
def _tables(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setattr(portal_tables, "PORTAL_FIXTURES_DIR", tmp_path)
    yield


def _register(**change: str) -> str:
    answer = client.post("/portal/register", json=FORM | change)
    assert answer.status_code == 200, answer.text
    return answer.json()["registration_id"]


def _review(registration_id: str, status: str = "approved"):
    return client.patch(
        f"/portal/admin/registrations/{registration_id}",
        headers=ADMIN,
        json={"status": status, "matched_facility_id": "F00001"},
    )


def _login(password: str, email: str = EMAIL):
    return client.post("/portal/login", json={"email": email, "password": password})


def _signed_in() -> tuple[str, str, dict[str, str]]:
    registration_id = _register()
    password = _review(registration_id).json()["temporary_password"]
    token = _login(password).json()["access_token"]
    return registration_id, password, {"authorization": f"Bearer {token}"}


def test_one_refresh_token_used_many_times_at_once_gives_one_session() -> None:
    _, password, _ = _signed_in()
    refresh = {"refresh_token": _login(password).json()["refresh_token"]}
    with ThreadPoolExecutor(8) as pool:
        codes = list(
            pool.map(
                lambda _: client.post("/portal/token/refresh", json=refresh).status_code, range(8)
            )
        )
    assert codes.count(200) == 1


def test_approving_twice_at_once_makes_one_account_and_one_password() -> None:
    registration_id = _register()
    with ThreadPoolExecutor(6) as pool:
        answers = list(pool.map(lambda _: _review(registration_id), range(6)))
    assert sorted(a.status_code for a in answers) == [200] + [409] * 5
    assert len(portal_tables.portal_users()) == 1
    assert len(portal_tables.organizations()) == 1


def test_turning_a_hospital_away_after_approval_ends_its_access() -> None:
    registration_id, password, auth = _signed_in()
    assert client.get("/portal/me", headers=auth).status_code == 200
    assert _review(registration_id, "rejected").status_code == 200
    assert client.get("/portal/me", headers=auth).status_code == 401
    assert _login(password).status_code == 401

    again = _review(registration_id)
    assert again.status_code == 200
    assert _login(password).status_code == 401
    assert _login(again.json()["temporary_password"]).status_code == 200


def test_a_second_registration_cannot_take_over_an_email_in_use() -> None:
    _signed_in()
    assert _review(_register(facility_name="Another Hospital")).status_code == 409


def test_a_change_is_decided_once_and_queued_once() -> None:
    _, _, auth = _signed_in()
    sent = client.post(
        "/portal/updates",
        headers=auth,
        json={"field_name": "address_city", "new_value": "Patna", "justification": "We moved."},
    )
    assert sent.status_code == 200, sent.text
    url = f"/portal/admin/updates/{sent.json()['request_id']}"
    approve = {"status": "approved", "reviewer_notes": "Checked."}
    with ThreadPoolExecutor(6) as pool:
        codes = list(
            pool.map(lambda _: client.patch(url, headers=ADMIN, json=approve).status_code, range(6))
        )
    assert sorted(codes) == [200] + [409] * 5
    assert client.patch(url, headers=ADMIN, json={"status": "rejected"}).status_code == 409
    assert len(portal_tables.approved_updates()) == 1


def test_a_stranger_cannot_lock_a_hospital_out(monkeypatch: pytest.MonkeyPatch) -> None:
    _, password, _ = _signed_in()
    monkeypatch.setenv("RENDER", "1")

    def attempt(word: str, address: str) -> int:
        return client.post(
            "/portal/login",
            headers={"cf-connecting-ip": address},
            json={"email": EMAIL, "password": word},
        ).status_code

    assert [attempt("wrong", "203.0.113.9") for _ in range(7)][-1] == 429
    assert attempt(password, "198.51.100.4") == 200


def test_ended_sessions_are_not_kept_forever() -> None:
    _, password, _ = _signed_in()
    portal_tables.rewrite(
        "portal_sessions",
        type(portal_tables.portal_sessions()[0]),
        lambda row: row.model_copy(update={"refresh_expires_at": row.created_at}),
    )
    assert _login(password).status_code == 200
    assert len(portal_tables.portal_sessions()) == 1


def _upload(auth: dict[str, str], data: bytes, name: str, when: str):
    return client.post(
        "/portal/proof/upload",
        headers=auth,
        files={"file": (name, data)},
        data={
            "location_lat": 25.9,
            "location_lon": 86.8,
            "location_accuracy_m": 5,
            "location_captured_at": when,
        },
    )


def test_a_photo_sent_without_a_time_zone_is_accepted() -> None:
    _, _, auth = _signed_in()
    picture = Image.new("RGB", (9, 9))
    details = picture.getexif()
    details[306] = "2026:01:01 10:00:00"
    data = io.BytesIO()
    picture.save(data, "JPEG", exif=details)
    assert _upload(auth, data.getvalue(), "a.jpg", "2026-01-01T10:00:00").status_code == 200


def test_a_small_file_that_unpacks_to_a_huge_picture_is_never_unpacked(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, _, auth = _signed_in()
    data = io.BytesIO()
    Image.new("1", (4000, 4000)).save(data, "PNG")
    monkeypatch.setattr(Image, "open", lambda *_: pytest.fail("the picture was opened"))
    assert _upload(auth, data.getvalue(), "a.png", "2026-01-01T10:00:00Z").status_code == 200


def test_hidden_letters_are_taken_out_and_hindi_is_kept() -> None:
    form = RegistrationCreate(**(FORM | {"facility_name": "\u202eabc\x00 क्‍ष"}))
    assert form.facility_name == "abc क्‍ष"


@pytest.mark.parametrize("field,value", [("year_established", 99999), ("capacity", -5)])
def test_impossible_numbers_are_refused(field: str, value: int) -> None:
    from app.portal.services.update_service import validate_update_value

    with pytest.raises(ValueError):
        validate_update_value(field, value, [])


def test_shared_memory_survives_many_readers_and_writers() -> None:
    cache = TimedLRUCache(max_size=5, ttl_seconds=0)

    def work(i: int) -> None:
        for k in range(4000):
            cache.set(str((i + k) % 9), 1)
            cache.get(str(k % 9))

    # Swap between threads as often as possible, or the clash is too rare to see.
    usual = sys.getswitchinterval()
    sys.setswitchinterval(1e-6)
    try:
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(work, range(8)))
    finally:
        sys.setswitchinterval(usual)


def test_a_small_limit_still_finds_hospitals_in_the_state_asked_for() -> None:
    every = client.get("/api/map/facilities", params={"state": "Jharkhand"}).json()
    few = client.get("/api/map/facilities", params={"state": "Jharkhand", "limit": 3}).json()
    assert len(every) > 3 and few == every[:3]


def test_a_crash_still_answers_in_a_way_a_browser_can_read(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.api.routes import map as map_route

    def boom() -> None:
        raise RuntimeError("secret detail")

    monkeypatch.setattr(map_route, "facilities", boom)
    answer = client.get("/api/map/facilities", headers={"origin": "http://localhost:3000"})
    assert answer.status_code == 500
    assert "secret detail" not in answer.text and answer.json()["detail"]
    assert answer.headers["access-control-allow-origin"]
    assert answer.headers["x-content-type-options"] == "nosniff"
