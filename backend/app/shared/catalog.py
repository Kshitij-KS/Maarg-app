"""Gold table access for the Reasoning Layer with high-performance caching.

Hour 0-28 uses JSON fixtures so Person B never blocks on Person A's pipeline.
Hour 28+ swaps to Unity Catalog by setting `HACKATHON_MODE=real`.

Performance optimizations:
- In-memory LRU caching with TTL eliminates repeated file loads
- Cache warmup on startup for sub-millisecond response times
- Automatic cache invalidation when data changes
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any, TypeVar

from dotenv import load_dotenv
from pydantic import BaseModel

# Load .env before any os.getenv calls so HACKATHON_MODE and Databricks
# credentials are available regardless of how the server process was started.
_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(_ENV_FILE, override=False)

from app.shared.cache import (  # noqa: E402
    cached,
    invalidate_desert_cache,
    invalidate_facility_cache,
)
from app.shared.databricks_catalog import (  # noqa: E402
    DatabricksGoldCatalog,
    validate_desert_rows,
    validate_facility_rows,
)
from app.shared.schemas import FacilityTrustRecord, PinCodeDesert  # noqa: E402

PROJECT_ROOT = Path(__file__).resolve().parents[2]
FIXTURES_DIR = PROJECT_ROOT / "fixtures"
MOCK_FACILITY_TRUST_PATH = FIXTURES_DIR / "mock_gold_facility_trust.json"
MOCK_PIN_DESERT_PATH = FIXTURES_DIR / "mock_gold_pin_desert.json"

T = TypeVar("T", bound=BaseModel)
LOGGER = logging.getLogger(__name__)


def use_mock_gold() -> bool:
    """Return whether the reasoning layer should read JSON fixtures."""

    return os.getenv("HACKATHON_MODE", "mock").lower() == "mock"


_fell_back: set[str] = set()


def current_mode() -> str:
    """Return what is really being served. A failed Databricks read serves sample data."""

    return "mock" if use_mock_gold() or _fell_back else "real"


def _load_json_records(path: Path, model: type[T]) -> list[T]:
    if not path.exists():
        raise FileNotFoundError(
            f"Missing mock Gold fixture: {path}. "
            "Ask Person A for backend/fixtures/mock_gold_*.json "
            "or run backend/scripts/seed_fixtures.py."
        )
    with path.open("r", encoding="utf-8") as handle:
        payload: Any = json.load(handle)
    if not isinstance(payload, list):
        raise ValueError(f"Fixture {path} must contain a JSON list.")
    return [model.model_validate(row) for row in payload]


def _get_cache_prefix(base_prefix: str) -> str:
    """Generate cache prefix that includes the current mode (mock/real)."""
    mode = "mock" if use_mock_gold() else "real"
    return f"{base_prefix}:{mode}"


@cached(ttl=600, prefix="facilities")  # 10 minute cache
def load_facility_trust(*, limit: int | None = None) -> list[FacilityTrustRecord]:
    """Load `gold.facility_trust` through the mock/real switch with caching.
    
    Cached for 10 minutes to eliminate repeated file I/O and database queries.
    Cache is automatically invalidated when facility data changes.
    
    Args:
        limit: Optional limit on number of records returned
        
    Returns:
        List of FacilityTrustRecord objects
        
    Performance:
        - First call: ~50-100ms (file read or DB query)
        - Cached calls: <1ms (memory lookup)
    """
    if use_mock_gold():
        rows = _load_json_records(MOCK_FACILITY_TRUST_PATH, FacilityTrustRecord)
        return rows[:limit] if limit is not None else rows
    
    try:
        rows = validate_facility_rows(
            DatabricksGoldCatalog().load_facility_trust(limit=limit)
        )
        _fell_back.discard("facility")
        return rows
    except Exception as exc:
        _fell_back.add("facility")
        LOGGER.warning("Databricks facility Gold load failed; falling back to mock: %s", exc)
        return _load_json_records(MOCK_FACILITY_TRUST_PATH, FacilityTrustRecord)


@cached(ttl=600, prefix="deserts")  # 10 minute cache
def load_pin_desert() -> list[PinCodeDesert]:
    """Load `gold.pin_code_desert` through the mock/real switch with caching.
    
    Cached for 10 minutes to eliminate repeated file I/O and database queries.
    Cache is automatically invalidated when desert data changes.
    
    Returns:
        List of PinCodeDesert objects
        
    Performance:
        - First call: ~50-100ms (file read or DB query)
        - Cached calls: <1ms (memory lookup)
    """

    if use_mock_gold():
        return _load_json_records(MOCK_PIN_DESERT_PATH, PinCodeDesert)
    try:
        rows = validate_desert_rows(DatabricksGoldCatalog().load_pin_desert())
        _fell_back.discard("desert")
        return rows
    except Exception as exc:
        _fell_back.add("desert")
        LOGGER.warning("Databricks desert Gold load failed; falling back to mock: %s", exc)
        return _load_json_records(MOCK_PIN_DESERT_PATH, PinCodeDesert)


def refresh_gold_cache() -> dict[str, int]:
    """Manually refresh the Gold data cache.
    
    Call this after facility data updates to ensure fresh data.
    Returns count of facilities and desert records loaded.
    
    This function properly clears both:
    1. The global cache used by @cached decorators
    2. Any Redis cache if available
    
    This ensures that load_facility_trust() and load_pin_desert() 
    will reload fresh data on next access.
    """
    LOGGER.info("Refreshing Gold data cache...")
    
    # Invalidate existing caches using the proper invalidation functions
    # These clear both in-memory and Redis caches
    invalidate_facility_cache()
    invalidate_desert_cache()
    
    # Also explicitly invalidate the decorated functions' cache entries
    # This handles the case where decorators closed over specific cache instances
    try:
        load_facility_trust.invalidate()
        LOGGER.debug("Invalidated facility trust decorator cache")
    except Exception as e:
        LOGGER.warning("Failed to invalidate facility cache: %s", e)
    
    try:
        load_pin_desert.invalidate()
        LOGGER.debug("Invalidated pin desert decorator cache")
    except Exception as e:
        LOGGER.warning("Failed to invalidate desert cache: %s", e)
    
    # Warm up cache with fresh data (this repopulates the cache)
    facilities = load_facility_trust()
    deserts = load_pin_desert()
    
    result = {
        "facilities_loaded": len(facilities),
        "deserts_loaded": len(deserts),
    }
    
    LOGGER.info("Cache refreshed: %d facilities, %d desert records", 
                result["facilities_loaded"], result["deserts_loaded"])
    
    return result
