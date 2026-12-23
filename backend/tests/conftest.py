"""Keep tests away from the repo's own data files and give them their own secrets."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.api.guard import counter
from app.reasoning import demo


@pytest.fixture(autouse=True)
def _isolated(tmp_path_factory: pytest.TempPathFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PORTAL_ADMIN_TOKEN", "test-only-reviewer-token")
    monkeypatch.setenv("PORTAL_JWT_SECRET", "test-only-signing-secret")
    counter.clear()
    output: Path = tmp_path_factory.mktemp("outputs") / "smoke.json"
    monkeypatch.setattr(demo, "OUTPUT_PATH", output)
