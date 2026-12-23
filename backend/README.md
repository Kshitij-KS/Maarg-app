# Maarg Backend

FastAPI service for the hospital portal, and for searching hospitals through an API.

## Local Development

Local development defaults to mock Gold fixtures:

```bash
cd backend
uvicorn app.api.server:app --reload --port 8000
```

Use `.env.example` as the environment template. Keep `HACKATHON_MODE=mock`
unless you have Databricks credentials and Gold tables ready.

## Hospital portal

Set `PORTAL_ADMIN_TOKEN` and `PORTAL_JWT_SECRET` in the server's settings, each to a long random value.
Portal records and photos are written to files under `fixtures/portal/`. On a host that wipes its disk
on restart, they are lost, so use a database before real hospitals sign up.

## Databricks Real Mode

Set these variables in local `.env` or backend deployment secrets:

```env
HACKATHON_MODE=real
DATABRICKS_SERVER_HOSTNAME=adb-...azuredatabricks.net
DATABRICKS_HTTP_PATH=/sql/1.0/warehouses/...
DATABRICKS_TOKEN=...
DATABRICKS_CATALOG=maarg
DATABRICKS_SCHEMA=truth_layer
DATABRICKS_FACILITY_TRUST_TABLE=gold_facility_trust
DATABRICKS_PIN_DESERT_TABLE=gold_pin_desert
```

When `HACKATHON_MODE=real`, the catalog queries Databricks SQL Warehouse Gold
tables first. If credentials, the connector, warehouse, or table reads fail,
the backend logs a warning and falls back to `backend/fixtures/mock_gold_*.json`
so the service stays up. `/healthz` still reports `real` when that happens, because
it shows the setting, not the data in use. Check the server log for the warning.

## Map Data

The map page should use:

- `GET /api/map/facilities?limit=500`
- `GET /api/desert`
- `GET /api/desert/summary`

`/api/map/facilities` reads facility Gold rows directly and does not use the
search endpoint's `top_k` limit.
