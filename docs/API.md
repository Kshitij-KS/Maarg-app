# Maarg API

The public website doesn't need this API: it ships its own copy of the records. Only the hospital portal calls the backend. Use this API to search from another app.

Shared models are in `backend/app/shared/schemas.py`. Only add to them; never rename or remove a field. Models used by single endpoints are in `backend/app/api/schemas.py`. With the backend running, `/docs` lists every endpoint.

## Endpoints

### `POST /api/query`

Searches for hospitals. Returns a `QueryResponse`:

- `candidates`: hospital records that match.
- `citations_per_candidate`: sentences from each record that support or weaken the answer.
- `critic_verdict`: `supported`, `partial` or `unsupported`.
- `critic_reasoning`: the verdict in plain words.
- `trace_id`: use it with the timeline endpoint.

### `GET /api/facility/{facility_id}/evidence`

What one hospital's record says.

- `signals`: one row for each kind of care, with its scores, likely range, flags and number of quotes.
- `evidence`: the exact sentences, with their position in the record.
- `flag_summary` and `audit_summary`: the same in plain words.

### `GET /api/desert/summary`

Where care is missing. Optional filters: `capability`, `state`.

- `top_deserts`: the worst PIN codes first.
- `critical_pin_count`: rows with a `desert_score` of 0.85 or more.
- `population_at_risk`: people living in those PIN codes.
- `by_state`, `by_capability`: totals.

### `GET /api/trace/{trace_id}/timeline`

The steps behind one search, with the time each took.

### `GET /api/demo-moments` and `GET /api/frontend-contract`

Three example searches with their expected results, and a machine-readable copy of this page.

## Limits

| What | Limit for one address |
| --- | --- |
| `POST /api/query` | 60 a minute, 500 characters, up to 100 hospitals |
| Everything else | 300 a minute, 64 KB a request |

Over the limit, the API answers `429` with a `Retry-After` header.

## Rules for anything built on it

- Show the likely range, not only the score.
- Put the evidence beside every claim.
- Never hide a `partial` verdict or a flag. That warning is the point.
- If a field is missing, add it to the API. Don't make up a value.
- Label sample data as sample data.

## Records the tests rely on

| ID | Why it matters |
| --- | --- |
| `F00001` | Its record supports a C-section. |
| `F00002` | It claims C-sections but has no anaesthetist. |
| `F00042` | Dialysis with a score of 0.78 and a likely range of 0.66 to 0.86. |
| `855107` | A PIN code in Bihar far from emergency birth care. |
