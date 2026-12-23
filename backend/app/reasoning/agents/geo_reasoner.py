"""Geo-Reasoner agent: filter by care, trust and distance, then rank."""

from __future__ import annotations

from dataclasses import dataclass
from math import asin, cos, radians, sin, sqrt

from app.reasoning.tracing.mlflow_setup import set_trace_attributes, traced
from app.shared.assessment import (
    VERDICT_ORDER,
    assess,
    care_for_capability,
    care_rules,
    equivalent_capabilities,
)
from app.shared.catalog import load_facility_trust
from app.shared.schemas import FacilityTrustRecord, QueryRequest

EARTH_RADIUS_KM = 6371.0088


@dataclass(frozen=True)
class CandidateDistance:
    facility: FacilityTrustRecord
    distance_km: float | None


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return great-circle distance between two lat/lon points in kilometers.
    
    Optimized implementation using pre-computed radian values.
    """
    d_lat = radians(lat2 - lat1)
    d_lon = radians(lon2 - lon1)
    r_lat1 = radians(lat1)
    r_lat2 = radians(lat2)
    a = sin(d_lat / 2) ** 2 + cos(r_lat1) * cos(r_lat2) * sin(d_lon / 2) ** 2
    return 2 * EARTH_RADIUS_KM * asin(sqrt(a))


class GeoReasoner:
    """Filter `gold.facility_trust` into ranked candidates."""

    @traced("geo_reasoner.find_candidates")
    def find_candidates(self, request: QueryRequest) -> list[FacilityTrustRecord]:
        facilities = load_facility_trust()
        
        required_capabilities = request.capabilities_filter or []
        after_capability = [f for f in facilities if self._matches_capabilities(f, request)]

        # OPTIMIZATION: Filter by trust score BEFORE distance calculation
        # Trust is a simple numeric comparison, distance requires trigonometry
        min_trust = request.min_trust_score
        after_trust = [
            facility
            for facility in after_capability
            if facility.overall_trust_score >= min_trust
        ]
        
        # Only calculate distances for facilities that passed all filters
        with_distance = [self._with_distance(facility, request) for facility in after_trust]
        
        # Filter by distance if specified
        after_distance = [
            item
            for item in with_distance
            if request.max_distance_km is None
            or item.distance_km is None
            or item.distance_km <= request.max_distance_km
        ]
        
        # Sort by ranking criteria
        ranked = sorted(
            after_distance,
            key=lambda item: self._rank_key(item, request),
        )
        
        # Log tracing metrics
        set_trace_attributes(
            {
                "n_input": len(facilities),
                "n_after_capability": len(after_capability),
                "n_after_trust": len(after_trust),
                "n_after_distance": len(after_distance),
                "top_k": request.top_k,
                "capability_filter_used": bool(required_capabilities),
            }
        )
        
        return [item.facility for item in ranked[: request.top_k]]

    def _rank_key(
        self, item: CandidateDistance, request: QueryRequest
    ) -> tuple[int, int, float, float]:
        """Within reach, supported hospitals come first. Beyond that, only distance counts."""
        distance = 0.0 if item.distance_km is None else item.distance_km
        within_reach = distance <= care_rules()["near_km"]
        return (
            0 if within_reach else 1,
            self._verdict_rank(item.facility, request) if within_reach else 0,
            distance,
            -item.facility.overall_trust_score,
        )

    def _verdict_rank(self, facility: FacilityTrustRecord, request: QueryRequest) -> int:
        ranks = [VERDICT_ORDER["supported"]]
        for capability in request.capabilities_filter or []:
            care = care_for_capability(capability)
            answer = assess(facility, care["id"]) if care else None
            if answer is not None:
                ranks.append(VERDICT_ORDER[answer.verdict])
        return max(ranks)

    def _matches_capabilities(self, facility: FacilityTrustRecord, request: QueryRequest) -> bool:
        """True when the facility claims every requested capability."""
        for capability in request.capabilities_filter or []:
            names = equivalent_capabilities(capability)
            if not any(
                claim.capability in names
                and claim.claim_present
                and claim.trust_score >= request.min_trust_score
                for claim in facility.capabilities
            ):
                return False
        return True

    def _with_distance(
        self, facility: FacilityTrustRecord, request: QueryRequest
    ) -> CandidateDistance:
        if request.user_lat is None or request.user_lon is None:
            return CandidateDistance(facility=facility, distance_km=None)
        return CandidateDistance(
            facility=facility,
            distance_km=haversine_km(
                request.user_lat,
                request.user_lon,
                facility.lat,
                facility.lon,
            ),
        )
