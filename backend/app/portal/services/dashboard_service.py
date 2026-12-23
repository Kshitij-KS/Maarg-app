"""What a hospital sees about its own record. It must match what patients see."""

from __future__ import annotations

from typing import Literal

from app.portal.schemas.portal_schemas import (
    CapabilityDashboardRow,
    FacilityDashboardResponse,
    ImprovementSuggestion,
    UpdateRequest,
)
from app.shared.assessment import assess, care_for_capability, plain_reason
from app.shared.schemas import CapabilityClaim, FacilityTrustRecord

FLAG_LABELS = {
    "EQUIPMENT_CLAIM_MISMATCH": "The equipment listed doesn't match the claim",
    "LOW_CONFIDENCE": "The evidence is thin",
    "MISSING_ANESTHESIOLOGIST": "No anaesthetist is listed",
    "NO_C_SECTION": "C-sections are not listed",
    "STAFFING_GAP": "Staff evidence is missing",
}
# These describe our own unfinished scoring, not a problem at the hospital.
INTERNAL_FLAGS = {"PEER_ANOMALY_NOT_COMPUTED", "PROVISIONAL_INTERVAL", "PEER_ANOMALY"}
CAPABILITY_LABELS = {
    "emergency_obstetric_care": "Emergency birth care",
    "c_section": "C-section",
    "anesthesiologist_coverage": "Anaesthetist cover",
    "neonatal_icu": "Newborn intensive care",
    "nicu": "Newborn intensive care",
    "icu": "Intensive care (ICU)",
    "emergency_trauma": "Accident and injury care",
    "trauma_care": "Accident and injury care",
    "advanced_surgery": "Major surgery",
    "dialysis": "Dialysis",
}
VERDICT_LABELS = {
    "supported": "Record supports it",
    "check": "Check first",
    "avoid": "Don't rely on it",
}


def labelize(value: str) -> str:
    return CAPABILITY_LABELS.get(value, value.replace("_", " ").replace("-", " ").capitalize())


def plain_flags(flags: list[str]) -> list[str]:
    shown = [flag.upper() for flag in flags if flag.upper() not in INTERNAL_FLAGS]
    return list(
        dict.fromkeys(FLAG_LABELS.get(flag, flag.replace("_", " ").capitalize()) for flag in shown)
    )


def _answer(record: FacilityTrustRecord, claim: CapabilityClaim) -> tuple[str, str]:
    """The same answer patients see: (verdict, one plain sentence)."""
    care = care_for_capability(claim.capability)
    answer = assess(record, care["id"]) if care else None
    if answer is not None:
        reason = plain_reason(answer)
        return answer.verdict, reason[0].upper() + reason[1:]
    if claim.claim_present:
        return "check", "The record lists this. Maarg doesn't check it on its own."
    return "avoid", "The record says this is not available."


def capability_row(record: FacilityTrustRecord, claim: CapabilityClaim) -> CapabilityDashboardRow:
    verdict, explanation = _answer(record, claim)
    return CapabilityDashboardRow(
        capability=claim.capability,
        label=labelize(claim.capability),
        trust_score_percent=round(claim.trust_score * 100),
        claim_present=claim.claim_present,
        status_label=VERDICT_LABELS[verdict],
        explanation=explanation,
        citation_sentence=claim.citations[0].sentence if claim.citations else None,
        flags=claim.flags,
        plain_english_flags=plain_flags(claim.flags),
    )


def improvement_suggestions(record: FacilityTrustRecord) -> list[ImprovementSuggestion]:
    suggestions: list[ImprovementSuggestion] = []
    for claim in record.capabilities:
        verdict, explanation = _answer(record, claim)
        if verdict == "supported":
            continue
        has_equipment_flag = any("EQUIPMENT" in flag for flag in claim.flags)
        field_name = "equipment" if has_equipment_flag else "capability"
        severity: Literal["high", "medium"] = "high" if verdict == "avoid" else "medium"
        suggestions.append(
            ImprovementSuggestion(
                severity=severity,
                title=labelize(claim.capability),
                description=f"{explanation} Send a correction with proof if this is wrong.",
                field_name=field_name,
            )
        )
    if not suggestions:
        suggestions.append(
            ImprovementSuggestion(
                severity="low",
                title="Your record is well supported",
                description="Nothing needs correcting right now.",
                field_name=None,
            )
        )
    return suggestions


def dashboard_response(
    record: FacilityTrustRecord,
    requests: list[UpdateRequest],
) -> FacilityDashboardResponse:
    return FacilityDashboardResponse(
        facility_id=record.facility_id,
        facility_name=record.facility_name,
        pin_code=record.pin_code,
        state=record.state,
        district=record.district,
        facility_type=record.facility_type,
        last_updated=record.last_updated,
        trust_score_percent=round(record.overall_trust_score * 100),
        capabilities=[capability_row(record, claim) for claim in record.capabilities],
        update_requests=requests,
        improvement_suggestions=improvement_suggestions(record),
    )
