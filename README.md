# Propagate - Misinformation Cascade Analysis Platform

Propagate is a full-stack research platform that takes a piece of content (pasted text, a web URL, a PDF or a TXT file), runs it through a staged analysis pipeline built around a dual-layer relational graph neural network (R-GCN), and returns a Fake/Real verdict, a rendered cascade graph and a grounded written explanation.

The two relational layers follow the UPFD benchmark convention (PolitiFact and GossipCop):

- Propagation layer: direct shares from the root article.
- Interaction layer: user-to-user re-shares and echo-chamber amplification.

## Project status: read this first

This repository is a working software system. It is not yet a validated classifier, and this README says so plainly so that no claim here is stronger than the evidence.

- Verified and tested: the application, the pipeline, authentication, security controls, the API and the UI (169 automated backend tests pass).
- Placeholder: the model artifact in `research/model_checkpoints/` is an untrained, randomly initialised network. It was written by `research/create_model_checkpoint.py`, which builds the model, saves it after zero optimiser steps, and hardcodes the metric values stored in `manifest.json`. Those numbers are not evaluation results.
- Synthesised, not observed: for a live submission there is no real social cascade, so the graph is built from one of two fixed UPFD-style topology templates (see Known limitations). The GNN runs on that synthetic graph.
- Not yet produced: trained weights and measured accuracy, F1 and ROC-AUC on UPFD. The training and evaluation code and experiment configs exist in `research/`, but results from a real UPFD run are not stored in this repository.

## Screenshots

### Interface

<p align="center">
  <img src="docs/screenshots/01-login.png" width="49%" alt="Login" />
  <img src="docs/screenshots/03-workspace-light.png" width="49%" alt="Workspace, light mode" />
</p>
<p align="center"><sub>Login (left) and the workspace in light mode (right)</sub></p>

<p align="center">
  <img src="docs/screenshots/04-workspace-dark.png" width="49%" alt="Workspace, dark mode" />
  <img src="docs/screenshots/02-input-article.png" width="49%" alt="Input article" />
</p>
<p align="center"><sub>Workspace in dark mode (left) and the article input screen (right)</sub></p>

### Results

**Fake verdict** for a passage with sensational language:

<p align="center">
  <img src="docs/screenshots/05-fake-prediction.png" width="49%" alt="Fake prediction" />
  <img src="docs/screenshots/06-fake-graph.png" width="49%" alt="Fake prediction cascade graph" />
</p>
<p align="center"><sub>Verdict and explanation (left) and the cascade graph (right)</sub></p>

**Real verdict** for a passage with attributed, sourced reporting:

<p align="center">
  <img src="docs/screenshots/07-real-prediction.png" width="49%" alt="Real prediction" />
  <img src="docs/screenshots/08-real-graph.png" width="49%" alt="Real prediction cascade graph" />
</p>
<p align="center"><sub>Verdict and explanation (left) and the cascade graph (right)</sub></p>

These screenshots come from the local development setup. The graphs are synthesised from fixed templates, not observed cascades (see Known limitations).

## Key capabilities

Each item states the problem, the approach, how it is built, and what was actually measured or verified.

### 1. Relation-typed dual-layer GNN inference

- Problem: content-only models ignore how information spreads.
- Approach: an R-GCN with two relation types (direct share, inherited share) over a root-first cascade graph.
- Implementation: PyTorch Geometric `RGCNConv`, 128-dimensional node features, 64 hidden channels, dropout 0.2, 45,313 parameters. Loaded through a versioned model loader that checks the artifact manifest.
- Verified: the model loads, runs a forward pass per request and returns a score and verdict. A full analysis (submit to complete) took 0.04 to 0.26 seconds on a local CPU (5 runs, short text, explanation stage excluded).
- Not verified: predictive accuracy, because the shipped weights are untrained.

### 2. Staged asynchronous analysis pipeline

- Problem: analysis involves parsing, graph building, inference and an LLM call, which should not block a web request.
- Approach: the API replies immediately with HTTP 202 and a reference id, and a worker advances the job through named stages that the client can poll.
- Implementation: stages `preparing_features`, `building_graph`, `running_model`, `finalizing`, then a separate explanation stage on its own queue, so a slow or failed LLM call never fails the verdict. Redis and RQ run the queues. If no worker process is running (local development), the job runs in a background thread so it never stalls in `pending`.
- Resilience: jobs stuck in `pending` or `processing` for more than 30 minutes (for example after a crashed worker) stop counting against a user's concurrency limit.

### 3. Hardened content ingestion

- Problem: accepting URLs and files from users is an attack surface.
- Approach: validate and bound every input before a parser touches it.
- Implementation: text, URL, PDF and TXT inputs share one preprocessing module. URL fetching revalidates the target on every redirect hop to block SSRF, with a 10 second timeout, at most 5 redirects and a 10 MB streamed size cap. Uploads are capped at 10 MB and extracted text at 2,000,000 characters as decompression-bomb protection. HTML extraction uses trafilatura and PDF extraction uses pypdf.
- Verified: covered by unit tests in `backend/tests/unit/shared_preprocessing/` (extraction, file validation, normalisation, URL fetch, pipeline).

### 4. Grounded explanation layer with a no-fabrication rule

- Problem: LLM explanations can invent claims.
- Approach: the model never decides the verdict, and the explanation may only cite fields that exist in a structured evidence payload.
- Implementation: an LLM adapter behind a provider interface. The payload contains only pipeline outputs (verdict, score, cascade depth, edge counts, model version). The response is validated against a JSON schema and regenerated up to 2 times if it is ungrounded. Gemini is optional (`GEMINI_API_KEY`). Without a key, a deterministic local explanation generator is used. A daily token budget (200,000) is enforced.
- Caveat: the local generator's wording contains fixed benchmark figures that are not measured results (see Known limitations).

### 5. Authentication and security controls

- Implementation: Argon2id password hashing, server-side sessions in PostgreSQL, HttpOnly and Secure SameSite=Lax cookies, login throttling after 5 failed attempts in 20 minutes, single-use password reset tokens with a 30 minute lifetime, a timing-equalisation step against user enumeration, a strict CORS allowlist, and security headers (Content-Security-Policy, and HSTS outside development).
- Abuse control: per-user limits of 20 analyses per hour and 3 concurrent analyses.
- Verified: integration tests cover authentication, throttling, rate limits and security headers, and check that no plaintext password reaches the logs.

### 6. Reproducibility and versioning

- Implementation: every analysis stores the model version, preprocessing version, graph-construction version and calibration version. The model artifact has a manifest (configs, seed, dataset version). The active model is selected by an exact version string, never "latest".
- Schema: 6 tables managed by 3 Alembic migrations.

### 7. Interactive evidence canvas

- Implementation: React 18 and Vite single-page app with Tailwind. Graph layout and rendering happen client-side in SVG from server-filtered data (capped at 50 nodes). Layer filter (All, Propagation, Interaction), node inspection, an accessible table view of the same graph, reduced-motion setting, shareable result link, JSON and CSV export, searchable history, and a light and dark theme.

### 8. Test and quality coverage

- 169 backend tests: 112 unit, 56 integration, 1 end-to-end. Ruff and mypy are configured.
- Approximate size: backend 4,600 lines, backend tests 2,800, frontend 4,300, research package 5,000.

## Architecture overview

### System context

```mermaid
flowchart LR
    U[Browser: React SPA] -->|JSON over HTTP, cookie session| API[FastAPI API]
    API --> PG[(PostgreSQL)]
    API --> R[(Redis)]
    R --> W[RQ worker or in-process thread]
    W --> PG
    W --> ML[ML inference module: R-GCN]
    W --> LLM[LLM adapter]
    LLM -->|optional| G[Gemini API]
    API --> FS[URL and file ingestion]
    FS -->|SSRF-checked fetch| WEB[Public web]
```

### Request lifecycle for one analysis

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant D as PostgreSQL
    participant Q as Redis queue
    participant W as Worker
    C->>A: POST /analyses (text or url)
    A->>D: auth, rate limit check, create analysis row
    A->>Q: enqueue analysis job
    A-->>C: 202 with reference id, status pending
    Q->>W: run analysis pipeline
    W->>D: stage preparing_features
    W->>D: stage building_graph
    W->>D: stage running_model
    W->>D: stage finalizing, status complete
    W->>Q: enqueue explanation job
    C->>A: GET /analyses/id/status (polling)
    A-->>C: processing and stage name
    Q->>W: run explanation stage
    W->>D: store grounded explanation
    C->>A: GET /analyses/id
    A-->>C: verdict, graph, explanation
```

### Layers and module boundaries (backend/app)

- `api/v1`: HTTP routing and request validation only.
- `auth`: signup, login, sessions, throttling, password reset.
- `shared_preprocessing`: text, URL, PDF and file extraction with all input limits.
- `analysis_orchestration`: job submission, staged pipeline, deduplication, rate limits, visibility rules.
- `graph_processor`: builds the graph payload returned to the client (node ids, edges, relevance, root index, truncation flag).
- `ml_inference`: model loader with manifest checks, caching and the inference call.
- `llm_adapter`: evidence builder, provider interface, schema validation, regeneration.
- `db`: SQLAlchemy models and Alembic migrations.
- `core`: configuration, Redis and queue clients, security headers.

### Key design decisions and trade-offs

- Modular monolith instead of microservices: one deployable unit with strict module boundaries. Simple to run and test, and the boundaries leave room to split later.
- Queue for slow work, with a thread fallback: RQ and Redis keep the API responsive and allow more workers. The thread fallback keeps single-machine development simple, at the cost of sharing the API process.
- Two queues: explanation work is isolated so an LLM outage degrades the explanation only, not the verdict.
- Server-side cookie sessions: instant revocation and no token in browser storage, at the cost of a database read per request. SameSite=Lax means an API on a different site would not receive the cookie, so the SPA and API must share a site (the dev server proxies `/api`).
- Provider interface for the LLM: swapping or removing the provider does not touch the pipeline, and the system fails loudly rather than inventing an explanation.
- Exact version pinning: results can be traced to the model, preprocessing and graph logic that produced them.

### Data model

- `users`, `auth_sessions`, `password_reset_tokens` for identity.
- `analyses` (verdict, score, status, stage, versions, explanation) and `analysis_references` (public reference id mapped to the owner).
- `rate_limit_events` for throttling and abuse control.

### Failure handling

- Invalid or blocked input is rejected before parsing, with a bounded error.
- A failed job is stored as `failed` with a reason. A stale job is excluded from concurrency counting after 30 minutes.
- An unavailable LLM leaves the analysis complete with `explanation_status: unavailable`, and a retry endpoint exists.

### Scaling notes (not load tested)

- API processes are stateless apart from the database and Redis, so they can be replicated. Workers scale by running more RQ processes.
- The model is cached in memory per process, so each process pays the model load once.

## Known limitations

- The model artifact is untrained and its stored metrics are placeholders. The sidebar badge ("88.4% Acc"), the workspace text that says the model outperforms text-only baselines, and the local explanation text all quote figures that come from those placeholders, not from a measured run.
- The live graph is synthesised from one of two fixed topologies (18 nodes with depth 4 and an inherited-share majority, or 15 nodes with depth 2 and a direct-share majority). The choice is made by a keyword heuristic over sensational and attribution terms, exclamation marks and capitalisation. It is not a measured social cascade.
- Password reset emails are not sent: no email provider is configured, and the reset link is printed to the server console in development.
- Not load tested. Single-machine development setup only.

## Getting started (Windows)

Prerequisites: Python 3.11 or 3.12, Node.js 18+, and Docker Desktop (open and running). No API key is required.

### Fastest way

Double-click `run.bat` in the project root (or run `.\run.bat` in a terminal). The first run installs everything and takes a while because of PyTorch. Later runs start in a few seconds. It starts the Docker services, applies migrations, opens a backend window and a frontend window, and opens http://localhost:5173 in your browser.

To stop: close the two server windows, then run `docker compose down` inside `backend`.

### Manual steps

```powershell
# Terminal 1: database and Redis
cd backend
docker compose up -d

# Terminal 2: backend
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 3: frontend
cd frontend
npm install
npm run dev
```

If `backend\.env` is missing, create it with `copy ..\.env.example .env` (run inside `backend`). If PowerShell blocks activation, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once. API documentation: http://127.0.0.1:8000/docs

Optional: set `GEMINI_API_KEY` in `backend\.env` for LLM-written explanations.

### Linux and macOS

Use `python3 -m venv venv`, `source venv/bin/activate` and `cp ../.env.example .env`. The other commands are the same.

### Backend tests

```
cd backend
pip install -r requirements-dev.txt
pytest
```

## Repository structure

- `backend/`: FastAPI application, Alembic migrations, pipeline, ML inference loader and 169 tests.
- `frontend/`: React 18 single-page application (Vite, Tailwind, SVG graph renderer).
- `research/`: PyTorch Geometric research package, UPFD loaders, baselines, training and checkpoint code, experiment configs.
- `docs/`: product requirements, architecture and governing rules.

## License

MIT License. Developed as an academic and research platform.