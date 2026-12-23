"""Composable reasoning pipeline shared by API, smoke tests, and demo runner."""

from __future__ import annotations

from app.reasoning.agents.coordinator import Coordinator
from app.reasoning.agents.critic import Critic
from app.reasoning.agents.geo_reasoner import GeoReasoner
from app.reasoning.llm.agent import LLMReasoningAgent
from app.reasoning.retrieval.vector_client import VectorClient
from app.reasoning.tracing.mlflow_setup import current_trace_id, set_trace_attributes, traced
from app.shared.assessment import match_not_covered
from app.shared.catalog import load_facility_trust, load_pin_desert
from app.shared.places import find_place
from app.shared.schemas import FacilityTrustRecord, PinCodeDesert, QueryRequest, QueryResponse


class ReasoningPipeline:
    """Single source of truth for answering requests over Gold records."""

    def __init__(
        self,
        coordinator: Coordinator | None = None,
        geo_reasoner: GeoReasoner | None = None,
        vector_client: VectorClient | None = None,
        critic: Critic | None = None,
        llm_agent: LLMReasoningAgent | None = None,
    ) -> None:
        self.coordinator = coordinator or Coordinator()
        self.geo_reasoner = geo_reasoner or GeoReasoner()
        self.vector_client = vector_client or VectorClient()
        self.critic = critic or Critic()
        self.llm_agent = llm_agent or LLMReasoningAgent()

    @traced("pipeline.answer_query")
    def answer_query(self, request: QueryRequest) -> QueryResponse:
        intent, routed = self.coordinator.route(
            request.text,
            user_lat=request.user_lat,
            user_lon=request.user_lon,
            max_distance_km=request.max_distance_km,
            min_trust_score=request.min_trust_score,
            capabilities_filter=request.capabilities_filter,
            top_k=request.top_k,
        )
        routed = self._llm_parse_or_fallback(routed)
        not_covered = not routed.capabilities_filter and bool(match_not_covered(request.text))
        candidates = [] if not_covered else self.geo_reasoner.find_candidates(routed)
        citations = {
            candidate.facility_id: self.vector_client.citations_from_facility(
                candidate, routed.text
            )
            for candidate in candidates
        }
        verdict, reasoning = self.critic.verify(routed, candidates)
        verdict, reasoning = self._llm_explain_or_fallback(
            routed, candidates, verdict, reasoning
        )
        if not_covered:
            verdict = "unsupported"
            reasoning = (
                "Maarg has no records for this kind of care. If life is in danger, call 112."
            )
        elif request.user_lat is None and routed.user_lat is None:
            place = find_place(request.text)
            if place.unknown:
                reasoning = (
                    f'We could not find "{place.unknown}", so distance is not used. {reasoning}'
                )
            elif place.ambiguous:
                reasoning = (
                    f"More than one place has that name ({'; '.join(place.ambiguous)}), "
                    f"so distance is not used. {reasoning}"
                )
        set_trace_attributes(
            {
                "intent": intent,
                "candidate_count": len(candidates),
                "critic_verdict": verdict,
            }
        )
        return QueryResponse(
            query=routed.text,
            candidates=candidates,
            citations_per_candidate=citations,
            critic_verdict=verdict,
            critic_reasoning=reasoning,
            trace_id=current_trace_id(),
        )

    def _llm_parse_or_fallback(self, request: QueryRequest) -> QueryRequest:
        try:
            return self.llm_agent.parse_query(request)
        except Exception as exc:
            set_trace_attributes(
                {"llm_parse_used": False, "llm_parse_fallback": type(exc).__name__}
            )
            return request

    def _llm_explain_or_fallback(
        self,
        request: QueryRequest,
        candidates: list[FacilityTrustRecord],
        verdict: str,
        reasoning: str,
    ) -> tuple[str, str]:
        try:
            llm_verdict, llm_reasoning = self.llm_agent.explain(
                request, candidates, verdict, reasoning
            )
            # A language model may add doubt. It may never remove it.
            order = ["supported", "partial", "unsupported"]
            if order.index(llm_verdict) < order.index(verdict):
                return verdict, reasoning
            return llm_verdict, llm_reasoning
        except Exception as exc:
            set_trace_attributes(
                {"llm_explain_used": False, "llm_explain_fallback": type(exc).__name__}
            )
            return verdict, reasoning

    @traced("pipeline.audit_facility")
    def audit_facility(self, facility_id: str) -> FacilityTrustRecord | None:
        facility = next(
            (record for record in load_facility_trust() if record.facility_id == facility_id),
            None,
        )
        set_trace_attributes({"facility_found": facility is not None})
        return facility

    @traced("pipeline.pin_desert")
    def pin_desert(self, pin_code: str) -> list[PinCodeDesert]:
        rows = [record for record in load_pin_desert() if record.pin_code == pin_code]
        set_trace_attributes({"pin_code": pin_code, "desert_row_count": len(rows)})
        return rows
