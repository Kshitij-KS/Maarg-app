"""Critic agent: says in plain words which answers need checking, and why."""

from __future__ import annotations

from typing import Literal

from app.reasoning.tracing.mlflow_setup import set_trace_attributes, traced
from app.shared.assessment import (
    Assessment,
    assess,
    care_rules,
    equivalent_capabilities,
    plain_reason,
)
from app.shared.schemas import FacilityTrustRecord, QueryRequest

CriticVerdict = Literal["supported", "partial", "unsupported"]


class Critic:
    """Check whether returned claims have citation support."""

    @traced("critic.verify")
    def verify(
        self, request: QueryRequest, candidates: list[FacilityTrustRecord]
    ) -> tuple[CriticVerdict, str]:
        if not candidates:
            set_trace_attributes({"critic_verdict": "unsupported", "candidate_count": 0})
            return "unsupported", "No hospital on record matches this."

        doubts: list[str] = []
        missing_citation_count = 0
        requested = {
            name
            for capability in request.capabilities_filter or []
            for name in equivalent_capabilities(capability)
        }
        for facility in candidates:
            answers = self._answers(facility, requested)
            for answer in answers:
                if answer.verdict != "supported":
                    doubts.append(f"{facility.facility_name}: {plain_reason(answer)}")
            for claim in facility.capabilities:
                relevant = not requested or claim.capability in requested
                if relevant and claim.claim_present and not claim.citations:
                    missing_citation_count += 1
                    doubts.append(f"{facility.facility_name}: the record gives no source for this.")

        verdict: CriticVerdict = "partial" if doubts else "supported"
        set_trace_attributes(
            {
                "critic_verdict": verdict,
                "candidate_count": len(candidates),
                "missing_citation_count": missing_citation_count,
                "doubt_count": len(doubts),
            }
        )
        if not doubts:
            return "supported", "Each hospital's record names what this care needs."
        shown = list(dict.fromkeys(doubts))
        more = f" And {len(shown) - 5} more to check." if len(shown) > 5 else ""
        return "partial", "Check before you rely on these. " + " ".join(shown[:5]) + more

    def _answers(self, facility: FacilityTrustRecord, requested: set[str]) -> list[Assessment]:
        cares = {
            care["id"]
            for care in care_rules()["cares"]
            if not requested or requested & set(care["capabilities"])
        }
        answers = [assess(facility, care) for care in sorted(cares)]
        return [answer for answer in answers if answer is not None]
