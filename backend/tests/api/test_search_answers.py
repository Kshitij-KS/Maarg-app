from __future__ import annotations

import re

import pytest
from fastapi.testclient import TestClient

from app.api.server import app
from app.shared import catalog

client = TestClient(app)


def _ask(text: str) -> dict:
    response = client.post("/api/query", json={"text": text, "min_trust_score": 0.3})
    assert response.status_code == 200
    return response.json()


def test_mumbai_dialysis_lists_mumbai_before_madhepura() -> None:
    answer = _ask("Dialysis in Mumbai")
    districts = [row["district"] for row in answer["candidates"]]
    assert districts[0] == "Mumbai"
    assert districts == sorted(districts, key=lambda d: d != "Mumbai")


@pytest.mark.parametrize("text", ["NICU near Koraput", "Neonatal ICU in Koraput"])
def test_nicu_and_neonatal_icu_are_the_same_search(text: str) -> None:
    assert _ask(text)["candidates"][0]["district"] == "Koraput"


def test_trauma_search_finds_bengaluru() -> None:
    assert _ask("road accident in Bengaluru")["candidates"][0]["district"] == "Bengaluru"


@pytest.mark.parametrize("text", ["heart attack in Mumbai", "snake bite", "blood bank"])
def test_care_without_records_points_to_112(text: str) -> None:
    answer = _ask(text)
    assert answer["candidates"] == []
    assert "112" in answer["critic_reasoning"]


def test_unknown_place_is_said_out_loud() -> None:
    assert "Atlantis" in _ask("dialysis in Atlantis")["critic_reasoning"]


@pytest.mark.parametrize("text", ["dialysis in Mumbai", "c-section near Madhepura", "icu"])
def test_reasoning_never_shows_codes(text: str) -> None:
    reasoning = _ask(text)["critic_reasoning"]
    assert not re.search(r"[A-Z]{3,}_[A-Z]+|mock-facility-\d+:|contradict their", reasoning)


def test_people_are_counted_once_per_pin() -> None:
    summary = client.get("/api/desert/summary").json()
    assert summary["population_at_risk"] == 741_000


def test_health_says_mock_when_real_data_failed(monkeypatch: pytest.MonkeyPatch) -> None:
    class Broken:
        def load_facility_trust(self, *, limit: int | None = None):
            raise RuntimeError("down")

    monkeypatch.setenv("HACKATHON_MODE", "real")
    monkeypatch.setattr(catalog, "DatabricksGoldCatalog", Broken)
    catalog.invalidate_facility_cache()
    catalog.load_facility_trust()
    assert client.get("/healthz").json()["mode"] == "mock"
    catalog._fell_back.clear()
    catalog.invalidate_facility_cache()


def test_cache_refresh_needs_the_reviewer_token() -> None:
    assert client.post("/api/cache/refresh").status_code == 401
