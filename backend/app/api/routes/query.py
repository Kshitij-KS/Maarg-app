"""Query endpoint for the v2 API."""

from __future__ import annotations

from math import isfinite

from fastapi import APIRouter, Body, HTTPException

from app.reasoning.pipeline import ReasoningPipeline
from app.reasoning.tracing.mlflow_setup import set_trace_attributes, traced
from app.shared.schemas import QueryRequest, QueryResponse

router = APIRouter(prefix="/api", tags=["query"])
pipeline = ReasoningPipeline()
QUERY_BODY = Body(...)


def _check(request: QueryRequest) -> None:
    """The shared model is a locked contract, so its limits live here."""
    numbers = (request.user_lat, request.user_lon, request.max_distance_km, request.min_trust_score)
    problem = None
    if len(request.text) > 500:
        problem = "Use 500 characters or fewer."
    elif not all(value is None or isfinite(value) for value in numbers):
        problem = "Numbers must be real numbers."
    elif not -90 <= (request.user_lat or 0) <= 90 or not -180 <= (request.user_lon or 0) <= 180:
        problem = "That is not a place on Earth."
    elif (request.max_distance_km or 0) < 0:
        problem = "Distance can't be negative."
    elif not 0 <= request.top_k <= 100:
        problem = "Ask for up to 100 hospitals."
    elif any(len(name) > 60 for name in request.capabilities_filter or []) or (
        len(request.capabilities_filter or []) > 30
    ):
        problem = "Too many kinds of care."
    if problem:
        raise HTTPException(status_code=422, detail=problem)


@router.post("/query", response_model=QueryResponse)
@traced("api.query")
def query(request: QueryRequest = QUERY_BODY) -> QueryResponse:
    _check(request)
    response = pipeline.answer_query(request)
    set_trace_attributes(
        {
            "candidate_count": len(response.candidates),
            "critic_verdict": response.critic_verdict,
        }
    )
    return response
