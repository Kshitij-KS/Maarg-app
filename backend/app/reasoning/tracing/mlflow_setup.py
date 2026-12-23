"""MLflow tracing utilities for the Reasoning Layer."""

from __future__ import annotations

import functools
import inspect
import os
import time
import uuid
from collections import OrderedDict
from collections.abc import Callable
from contextlib import suppress
from contextvars import ContextVar
from threading import Lock
from typing import Any, ParamSpec, TypeVar

P = ParamSpec("P")
R = TypeVar("R")
# Per request: requests run side by side, and must not write into each other's trace.
_ACTIVE: ContextVar[str] = ContextVar("maarg_trace", default="")
_LAST: ContextVar[str] = ContextVar("maarg_last_trace", default="")
_FALLBACK_TRACES: OrderedDict[str, list[dict[str, Any]]] = OrderedDict()
_LOCK = Lock()
_TRUE_VALUES = {"1", "true", "yes", "on"}


def _mlflow_enabled() -> bool:
    return os.getenv("MLFLOW_ENABLED", "false").strip().lower() in _TRUE_VALUES


def _local_store() -> None:
    # A server whose disk can't be written to must still answer.
    with suppress(OSError):
        os.makedirs(os.getenv("MLFLOW_TRACKING_URI", "./mlruns"), exist_ok=True)


def _fallback_trace_limit() -> int:
    raw_limit = os.getenv("MLFLOW_FALLBACK_TRACE_LIMIT", "25")
    try:
        return max(1, int(raw_limit))
    except ValueError:
        return 25


def active_mlflow() -> Any | None:
    """The library when it is switched on. Loading it takes seconds and a lot of memory."""
    if not _mlflow_enabled():
        return None
    try:
        import mlflow
    except ModuleNotFoundError:
        return None
    return mlflow


def _remember_fallback_span(trace_id: str, span: dict[str, Any]) -> None:
    with _LOCK:
        _store_span(trace_id, span)


def _store_span(trace_id: str, span: dict[str, Any]) -> None:
    if trace_id not in _FALLBACK_TRACES:
        while len(_FALLBACK_TRACES) >= _fallback_trace_limit():
            _FALLBACK_TRACES.popitem(last=False)
        _FALLBACK_TRACES[trace_id] = []
    _FALLBACK_TRACES.move_to_end(trace_id)
    _FALLBACK_TRACES[trace_id].append(span)


def init_mlflow(experiment_name: str | None = None) -> None:
    """Initialize local or Databricks-backed MLflow tracking."""

    mlflow = active_mlflow()
    if mlflow is None:
        _local_store()
        return
    tracking_uri = os.getenv("MLFLOW_TRACKING_URI", "./mlruns")
    experiment = experiment_name or os.getenv("MLFLOW_EXPERIMENT_NAME", "hacknation-reasoning")
    mlflow.set_tracking_uri(tracking_uri)
    mlflow.set_experiment(experiment)


def traced(name: str) -> Callable[[Callable[P, R]], Callable[P, R]]:
    """Decorate a function with MLflow 3 tracing.

    MLflow's docs recommend `@mlflow.trace(name=...)` for manual tracing and
    `mlflow.get_active_trace_id()` to access the current trace id.
    """

    mlflow = active_mlflow()

    def decorator(func: Callable[P, R]) -> Callable[P, R]:
        if mlflow is None:
            @functools.wraps(func)
            def fallback_wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
                trace_id = _ACTIVE.get() or f"local-{uuid.uuid4().hex}"
                _LAST.set(trace_id)
                token = _ACTIVE.set(trace_id)
                start = int(time.time() * 1000)
                span: dict[str, Any] = {
                    "name": name,
                    "span_type": "func",
                    "start_time_ms": start,
                    "end_time_ms": None,
                    "attributes": {},
                }
                _remember_fallback_span(trace_id, span)
                _local_store()
                try:
                    return func(*args, **kwargs)
                finally:
                    span["end_time_ms"] = int(time.time() * 1000)
                    _ACTIVE.reset(token)

            fallback_wrapper.__signature__ = inspect.signature(  # type: ignore[attr-defined]
                func,
                eval_str=True,
            )
            return fallback_wrapper
        traced_func = mlflow.trace(name=name, span_type="func")(func)

        @functools.wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            init_mlflow()
            return traced_func(*args, **kwargs)

        wrapper.__signature__ = inspect.signature(func, eval_str=True)  # type: ignore[attr-defined]
        return wrapper

    return decorator


def current_trace_id() -> str:
    """Return the active trace id or the last trace id in this thread."""

    mlflow = active_mlflow()
    if mlflow is None:
        return _ACTIVE.get() or _LAST.get()
    active = mlflow.get_active_trace_id()
    if active:
        return active
    last = mlflow.get_last_active_trace_id(thread_local=True)
    return last or ""


def set_trace_attributes(attributes: dict[str, int | float | str | bool | None]) -> None:
    """Attach attributes to the current active MLflow span, if one exists."""

    mlflow = active_mlflow()
    if mlflow is None:
        if _ACTIVE.get():
            spans = _FALLBACK_TRACES.get(_ACTIVE.get(), [])
            if spans:
                spans[-1]["attributes"].update(
                    {key: value for key, value in attributes.items() if value is not None}
                )
        return
    span = mlflow.get_current_active_span()
    if span is not None:
        span.set_attributes({key: value for key, value in attributes.items() if value is not None})


def fallback_trace_spans(trace_id: str) -> list[dict[str, Any]]:
    return _FALLBACK_TRACES.get(trace_id, [])
