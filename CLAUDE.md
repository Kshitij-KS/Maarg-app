# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Maarg** finds the nearest hospital in India whose own record supports the care someone needs, and shows the evidence. It currently ships sample data, labelled on every screen.

- Care rules live in `backend/app/shared/care_rules.json`. Python (`app/shared/assessment.py`) and TypeScript (`frontend/lib/assess.ts`) must give the same answers; both are tested against `backend/tests/fixtures/assessment_cases.json`.
- After changing fixtures or rules, run `npm run data` in `frontend/`.
- Public wording lives in `frontend/lib/copy.ts`, English beside Hindi.
- Offer only 112 until a hospital's number has been verified by a person. Never invent hospitals, numbers or metrics.

**Team split**: Person A owns the Truth Layer (`backend/app/shared/`, backend fixtures, Gold tables). Person B owns the Reasoning Layer (`backend/app/reasoning/`, `backend/app/api/`). This repo is Person B's lane.

## Backend Commands

```bash
# Setup
cd backend
python -m venv .venv
source .venv/Scripts/activate          # Windows: .venv\Scripts\Activate.ps1
pip install -e ".[dev]"
cp .env.example .env

# Run API server
uvicorn app.api.server:app --reload --port 8000

# Tests
pytest                                 # all tests
pytest tests/reasoning/                # reasoning agents only
pytest tests/api/                      # API endpoints only
pytest tests/reasoning/test_pipeline.py  # single file

# Lint / type-check
ruff check app tests scripts
mypy app/shared                        # mypy scope is shared/ only

# Demo smoke test (writes backend/outputs/hour8_smoke.json)
python -m app.reasoning.demo
```

## Frontend Commands

```bash
cd frontend
npm install
npm run dev        # http://localhost:3000
npm run build
npm run lint
npm run typecheck
npm test           # Vitest
```

> **Warning**: This project uses Next.js 15 + React 19, which have breaking changes from prior versions. Before writing any Next.js code, read the relevant guide in `frontend/node_modules/next/dist/docs/`.

## Key Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `HACKATHON_MODE` | `mock` | `mock` = JSON fixtures; `real` = Databricks |
| `MLFLOW_TRACKING_URI` | `./mlruns` | Local MLflow store |
| `MLFLOW_EXPERIMENT_NAME` | `hacknation-reasoning` | Experiment name |
| `DATABRICKS_HOST` / `DATABRICKS_TOKEN` | (empty) | Required for `HACKATHON_MODE=real` |

## Architecture

### Agent Pipeline

```
QueryRequest
  → Coordinator     (intent extraction + regex-based routing)
  → GeoReasoner     (haversine distance filtering, trust scoring)
  → VectorClient    (citation extraction stub)
  → Critic          (citation grounding verification)
  → QueryResponse   (candidates + citations + confidence interval + trace_id)
```

Orchestrated by `backend/app/reasoning/pipeline.py:ReasoningPipeline`.

### API Layer (`backend/app/api/`)

FastAPI server with routes at:
- `POST /api/query` — primary facility search
- `GET /api/facility/{id}/evidence` — audit detail page
- `GET /api/desert/summary` — map data (PIN code deserts)
- `GET /api/demo-moments` — example searches and what each should return
- `GET /api/trace/{id}/timeline` — MLflow trace deep-link
- `GET /api/frontend-contract` — live API contract spec

### Schema Contract (`backend/app/shared/schemas.py`)

**LOCKED after Hour 2.** Core models: `FacilityTrustRecord`, `CapabilityClaim`, `Citation`, `QueryRequest`, `QueryResponse`, `PinCodeDesert`. Append-only additions are OK; any breaking change requires a 5-min sync with Person A and a PR title prefixed `SCHEMA CHANGE:`.

### Limits and security

`backend/app/api/guard.py` runs on every request: rate limits, size limits, security headers. Attack tests are in `backend/tests/api/test_guard.py`.

### Mock vs. Real Mode

- `HACKATHON_MODE=mock` (default): reads `backend/fixtures/mock_gold_facility_trust.json` and `backend/fixtures/mock_gold_pin_desert.json`.
- `HACKATHON_MODE=real`: swaps to Databricks Unity Catalog via `databricks-sdk`.
- The switch is handled in `backend/app/api/adapters/gold_reader.py`.

### MLflow Tracing

Every agent function and API handler is decorated with `@traced("name")` from `backend/app/reasoning/tracing/mlflow_setup.py`. The `trace_id` in `QueryResponse` lets the frontend deep-link to the MLflow UI. Local store is `backend/mlruns/` when run from `backend/` (gitignored).

### Frontend (`frontend/`)

Next.js 15 App Router. Public screens are in `components/site/` and run entirely in the browser from files in `public/data/` and `public/places/`. `app/hi/` serves them in Hindi. Only `app/portal/` calls the backend, with React Query. One map sits behind every public screen (`components/map/`, `lib/stage.ts`): a tiny built-in one first, then MapLibre with OpenFreeMap tiles. `public/sw.js` is the offline copy, `lib/csp.ts` lists what pages may load.

## Sacred Demo Facilities

The smoke test and demo runner depend on these fixture IDs: **F00001**, **F00002**, **F00042**, PIN **855107**. Don't remove or rename them in fixtures.
