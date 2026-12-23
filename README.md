# Maarg

**Find the nearest hospital in India whose own record supports the care you need, and see the evidence.**

Live: [maarg-app-iota.vercel.app](https://maarg-app-iota.vercel.app)

> **Maarg currently shows sample data.** The hospital records are made up for testing. In an emergency in India, call **112**.

<p>
  <img src="docs/images/ask.png" width="230" alt="A map of India with a pin for each group of hospitals. Below it, Maarg asks what you need help with." />
  <img src="docs/images/results.png" width="230" alt="Results for a C-section near Madhepura. A map shows you, the nearest hospital and the way there. Below it is a plain answer." />
  <img src="docs/images/evidence.png" width="230" alt="An evidence page, with a line on the map from Madhepura, warning that Saharsa Medical Centre has no anaesthetist, with the quote from its record." />
</p>

## What it does

A list that says "C-section available" doesn't mean a hospital can do one. A C-section needs an operating theatre and an anaesthetist. Maarg reads the record for those things and gives one of three answers:

| Answer | Meaning |
| --- | --- |
| **Record supports it** | The record names what the care needs, and nothing contradicts it. |
| **Check first** | The hospital says it does this, but the proof is thin. |
| **Don't rely on it** | Something essential is missing, or the record says no. |

Every answer comes with the original sentences it is based on. Within 100 km, supported hospitals come first and unsafe ones stay visible with a warning.

Maarg can't tell you whether a bed or doctor is free right now, or whether a record is out of date.

### Screens

- **Ask and results** (`/`, `/search`): a map with a pin for every hospital. Choose the care and the place, or type "dialysis in Mumbai". Works with about 19,000 PIN codes and 7,000 places, and in Hindi. You can also list real hospitals nearby from OpenStreetMap, which Maarg has not checked.
- **Evidence** (`/audit/F00001`): what supports the answer, what's missing, and the scores one tap deeper.
- **Emergency** (`/emergency`): calls 112 and gives you the words to read out. Maarg never dials a hospital, because no hospital number has been verified.
- **Where care is missing** (`/map`): how far each PIN code is from supported care.
- **Install it**: Maarg can be added to a phone's home screen from its first page, in English or Hindi. No app store needed.
- **For hospitals** (`/portal/login`): hospitals register and send corrections with photo proof. A person reviews each one.

Every public screen is also in Hindi under `/hi`.

## How it works

```
frontend/  Next.js. Ships the records, rules and places with the site,
           so searching never waits for a server.
backend/   FastAPI. The hospital portal, and the same search as an API.
```

**Built for bad connections.** The first map is India drawn from its own PIN codes, about 6 KB. The street map loads after the page is ready, and never on data saver unless you ask. After one visit, search and the emergency screen work offline.

**Limits on misuse.** The API caps how often and how much anyone can send, checks what uploaded files really are, and signs out everyone if a stolen session is reused. Browsers block any script or connection the site doesn't name. The attacks we test for are in [`test_guard.py`](backend/tests/api/test_guard.py). No site is safe from everything: a large flood needs a service in front of the API.

The care rules are in one file, [`backend/app/shared/care_rules.json`](backend/app/shared/care_rules.json). Python and TypeScript both read it, and both are tested against [the same expected answers](backend/tests/fixtures/assessment_cases.json).

**A clinician should review these rules before anyone relies on them.**

## Run it

You need Node 22 and Python 3.11 or newer.

```bash
cd frontend
npm install
npm run dev          # http://localhost:3000
```

That is enough for everything except the hospital portal. For the portal and the API:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
cp .env.example .env                                # then set the two PORTAL_ values
uvicorn app.api.server:app --reload --port 8000
```

### Settings

| Setting | Where | What it does |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | frontend | Address of the backend. Only the portal uses it. |
| `PORTAL_ADMIN_TOKEN` | backend | Key for reviewers. Reviewing is off without it. |
| `PORTAL_JWT_SECRET` | backend | Signs portal sessions. Without it, a restart signs everyone out. |
| `HACKATHON_MODE` | backend | `mock` reads the sample files, `real` reads Databricks. The name is kept so existing deployments don't break. |

### Tests

```bash
cd frontend && npm test && npm run typecheck && npm run lint
cd backend && pytest
```

## Use real hospital data

1. Confirm the licence lets you publish it.
2. Export it in the shape of [`schemas.py`](backend/app/shared/schemas.py).
3. In `frontend/`, run:

   ```bash
   npm run data -- --facilities=hospitals.json --coverage=coverage.json --real --source="Name, date"
   ```

`--real` removes the sample label from every screen, so use it only for real records. See [data sources](docs/DATA_SOURCES.md).

To search from another app, see the [API guide](docs/API.md).

## Made by

- **Kshitij Singh**: [LinkedIn](https://www.linkedin.com/in/kshitij-singh-ks/), [GitHub](https://github.com/Kshitij-KS)
