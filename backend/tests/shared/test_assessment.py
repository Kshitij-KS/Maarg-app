from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.shared.assessment import assess, care_rules, match_cares, match_not_covered
from app.shared.catalog import MOCK_FACILITY_TRUST_PATH, _load_json_records
from app.shared.schemas import FacilityTrustRecord

CASES_PATH = Path(__file__).parents[1] / "fixtures" / "assessment_cases.json"
NAMING = json.loads((CASES_PATH.parent / "naming_cases.json").read_text(encoding="utf-8"))
FACILITIES = {
    f.facility_id: f for f in _load_json_records(MOCK_FACILITY_TRUST_PATH, FacilityTrustRecord)
}


def _answers() -> dict[str, dict[str, object]]:
    out: dict[str, dict[str, object]] = {}
    for facility_id, facility in FACILITIES.items():
        for care in care_rules()["cares"]:
            answer = assess(facility, care["id"])
            if answer:
                out[f"{facility_id}:{care['id']}"] = {
                    "verdict": answer.verdict,
                    "reason": answer.reason,
                    "missing": list(answer.missing),
                    "named": list(answer.named),
                    "not_named": list(answer.not_named),
                }
    return out


def test_every_answer_matches_the_cases_the_website_is_tested_against() -> None:
    assert _answers() == json.loads(CASES_PATH.read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    ("facility_id", "care", "verdict", "reason"),
    [
        ("F00001", "c_section", "supported", "named"),
        ("F00002", "c_section", "avoid", "missing"),
        ("F00002", "birth", "avoid", "missing"),
        ("F00003", "c_section", "check", "no_detail"),
        ("F00042", "dialysis", "supported", "named"),
        ("F00099", "birth", "avoid", "says_no"),
        ("demo-live-catch-001", "surgery", "avoid", "missing"),
    ],
)
def test_answers_that_matter_most(facility_id: str, care: str, verdict: str, reason: str) -> None:
    answer = assess(FACILITIES[facility_id], care)
    assert answer is not None
    assert (answer.verdict, answer.reason) == (verdict, reason)


@pytest.mark.parametrize("case", NAMING, ids=[case["sentence"] for case in NAMING])
def test_a_machine_or_a_denial_is_not_a_doctor(case: dict[str, object]) -> None:
    record = FACILITIES["F00001"].model_dump()
    claim = next(c for c in record["capabilities"] if c["capability"] == "c_section")
    claim |= {"flags": [], "inference_detail": None}
    claim["citations"] = [{**claim["citations"][0], "sentence": case["sentence"]}]
    record["capabilities"] = [claim]
    answer = assess(FacilityTrustRecord.model_validate(record), "c_section")
    assert answer is not None
    assert (list(answer.named), answer.verdict) == (case["named"], case["verdict"])


def test_uncomputed_scores_are_never_called_a_contradiction() -> None:
    for facility in FACILITIES.values():
        flags = {flag for claim in facility.capabilities for flag in claim.flags}
        if flags and flags <= {"PEER_ANOMALY_NOT_COMPUTED", "PROVISIONAL_INTERVAL"}:
            for care in care_rules()["cares"]:
                answer = assess(facility, care["id"])
                assert answer is None or answer.verdict != "avoid"


@pytest.mark.parametrize(
    ("text", "cares"),
    [
        ("NICU near Koraput", ["newborn"]),
        ("Neonatal ICU in Koraput", ["newborn"]),
        ("icu", ["icu"]),
        ("a difficult case", []),
        ("obstetrics", ["birth"]),
        ("road accident in Bengaluru", ["trauma"]),
        ("मुझे डायलिसिस चाहिए", ["dialysis"]),
        ("ऑपरेशन से डिलीवरी", ["c_section"]),
    ],
)
def test_care_words(text: str, cares: list[str]) -> None:
    assert match_cares(text) == cares


@pytest.mark.parametrize("text", ["heart attack", "snake bite", "burns", "blood bank", "सांप"])
def test_care_we_have_no_records_for(text: str) -> None:
    assert match_cares(text) == []
    assert match_not_covered(text)
