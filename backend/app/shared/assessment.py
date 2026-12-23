"""Turn a facility record into a plain answer: can it give this care?

The website runs the same rules (`frontend/lib/assess.ts`). Both sides read
`care_rules.json` and are held together by `tests/fixtures/assessment_cases.json`.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

from app.shared.schemas import CapabilityClaim, FacilityTrustRecord

Verdict = Literal["supported", "check", "avoid"]
VERDICT_ORDER: dict[str, int] = {"supported": 0, "check": 1, "avoid": 2}
RULES_PATH = Path(__file__).with_name("care_rules.json")


@dataclass(frozen=True)
class Assessment:
    care: str
    verdict: Verdict
    reason: str
    missing: tuple[str, ...] = ()
    named: tuple[str, ...] = ()
    not_named: tuple[str, ...] = ()


@lru_cache(maxsize=1)
def care_rules() -> dict[str, Any]:
    rules: dict[str, Any] = json.loads(RULES_PATH.read_text(encoding="utf-8"))
    return rules


def care_by_id(care_id: str) -> dict[str, Any]:
    return next(care for care in care_rules()["cares"] if care["id"] == care_id)


def care_for_capability(capability: str) -> dict[str, Any] | None:
    return next(
        (care for care in care_rules()["cares"] if capability in care["capabilities"]), None
    )


def equivalent_capabilities(capability: str) -> tuple[str, ...]:
    """NICU and neonatal ICU are one thing; so are the two trauma names."""
    for group in care_rules()["capability_groups"]:
        if capability in group:
            return tuple(group)
    return (capability,)


def keyword_in(keyword: str, text: str) -> bool:
    """Match whole words, so `icu` is not found inside `difficult`."""
    return re.search(rf"(?<!\w){re.escape(keyword)}(?!\w)", text, re.IGNORECASE) is not None


def match_cares(text: str) -> list[str]:
    """Cares named in free text. The longest phrase wins where phrases overlap."""
    return _match(text, care_rules()["cares"])


def match_not_covered(text: str) -> list[str]:
    return _match(text, care_rules()["not_covered"])


def _match(text: str, entries: list[dict[str, Any]]) -> list[str]:
    pairs = sorted(
        ((keyword, entry["id"]) for entry in entries for keyword in entry["keywords"]),
        key=lambda pair: -len(pair[0]),
    )
    found: list[str] = []
    remaining = text
    for keyword, entry_id in pairs:
        if keyword_in(keyword, remaining):
            remaining = re.sub(
                rf"(?<!\w){re.escape(keyword)}(?!\w)", " | ", remaining, flags=re.IGNORECASE
            )
            if entry_id not in found:
                found.append(entry_id)
    return found


def _is_boilerplate(sentence: str) -> bool:
    return any(
        re.search(pattern, sentence.strip(), re.IGNORECASE)
        for pattern in care_rules()["boilerplate"]
    )


def _affirmed(text: str) -> list[str]:
    """The parts of a text that say what is there. "No anaesthetist" doesn't name one."""
    text = re.sub(r"\bno\.\s*(?=\d)", "", text, flags=re.IGNORECASE)  # "Ward No. 2" is a number
    parts = re.split(r"[.!?](?=\s|$)|[;\n]|\bbut\b", text, flags=re.IGNORECASE)
    denials = care_rules()["denials"]
    return [p for p in parts if not any(re.search(d, p, re.IGNORECASE) for d in denials)]


def _named_items(claims: list[CapabilityClaim]) -> list[str]:
    texts: list[str] = []
    for claim in claims:
        texts += [c.sentence for c in claim.citations if not _is_boilerplate(c.sentence)]
        if claim.inference_detail is not None:
            texts += claim.inference_detail.supporting_equipment
    blob = " \n ".join(part for text in texts for part in _affirmed(text))
    return [
        item
        for item, patterns in care_rules()["items"].items()
        if any(re.search(pattern, blob, re.IGNORECASE) for pattern in patterns)
    ]


def assess(facility: FacilityTrustRecord, care_id: str) -> Assessment | None:
    """Return the answer for one care, or None when the record never mentions it."""
    rules = care_rules()
    care = care_by_id(care_id)
    claims = [c for c in facility.capabilities if c.capability in care["capabilities"]]
    related = [
        c for c in facility.capabilities if c.capability in care["related"] and c.claim_present
    ]
    if not claims and not related:
        return None
    if claims and not any(claim.claim_present for claim in claims):
        return Assessment(care_id, "avoid", "says_no")

    considered = [claim for claim in claims if claim.claim_present] or related
    companions = [c for c in facility.capabilities if c.capability in care["companions"]]

    missing: list[str] = [
        care["companions"][c.capability] for c in companions if not c.claim_present
    ]
    contradicted = False
    for claim in considered:
        for flag in claim.flags:
            item = rules["missing_flags"].get(flag.lower())
            if item:
                missing.append(item)
            if flag.upper() == "EQUIPMENT_CLAIM_MISMATCH":
                contradicted = True
        if claim.inference_detail is not None and claim.inference_detail.contradictions:
            contradicted = True
    if missing:
        return Assessment(care_id, "avoid", "missing", missing=tuple(dict.fromkeys(missing)))
    if contradicted:
        return Assessment(care_id, "avoid", "contradicted")

    relevant = {*care["must_name"], *care["should_name"]}
    named = tuple(
        item
        for item in _named_items([*considered, *(c for c in companions if c.claim_present)])
        if item in relevant
    )
    not_named = tuple(
        item for item in [*care["must_name"], *care["should_name"]] if item not in named
    )
    if not claims:
        return Assessment(care_id, "check", "related_only", named=named, not_named=not_named)

    best = max(considered, key=lambda claim: claim.trust_score)
    width = best.confidence_interval_high - best.confidence_interval_low
    if best.trust_score < rules["min_trust"] or width >= rules["max_interval_width"]:
        return Assessment(care_id, "check", "thin", named=named, not_named=not_named)
    if any(item not in named for item in care["must_name"]):
        reason = "partial_detail" if named else "no_detail"
        return Assessment(care_id, "check", reason, named=named, not_named=not_named)
    return Assessment(care_id, "supported", "named", named=named, not_named=not_named)


ITEM_WORDS = {
    "operating_theatre": "an operating theatre",
    "anaesthetist": "an anaesthetist",
    "obstetrician": "an obstetrician",
    "dialysis_machine": "a dialysis machine",
    "dialysis_staff": "dialysis staff",
    "newborn_warmer": "a newborn warmer or incubator",
    "newborn_doctor": "a children's doctor",
    "trauma_room": "a trauma room",
    "trauma_doctor": "an emergency doctor",
    "ventilator": "a ventilator",
}


def plain_reason(answer: Assessment) -> str:
    """One plain sentence. No scores, codes or flag names."""
    missing = " or ".join(ITEM_WORDS[item] for item in answer.missing)
    not_named = " or ".join(ITEM_WORDS[item] for item in answer.not_named)
    return {
        "missing": f"the record is missing {missing}.",
        "says_no": "the record says this care is not given here.",
        "contradicted": "the record contradicts its own claim.",
        "related_only": "the record lists related care, not this treatment.",
        "thin": "the evidence in the record is thin.",
        "partial_detail": f"the record doesn't name {not_named}.",
        "no_detail": "the record says yes but gives no detail.",
        "named": "the record names what this care needs.",
    }[answer.reason]
