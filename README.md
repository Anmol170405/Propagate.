# Propagate - Misinformation Cascade Research Platform

Propagate is an autonomous research platform for analyzing misinformation diffusion cascades using a **Dual-Layer Relational Graph Convolutional Network (RGCN)** calibrated against UPFD benchmarks (**PolitiFact** and **GossipCop**).

The platform tracks and evaluates two distinct relational layers of information diffusion:
1. **Propagation Layer** (direct broadcast shares and citations from root articles).
2. **Interaction Layer** (peer-to-peer discussions, recursive retweets, and echo-chamber amplification).

---

## Key Capabilities

* **Dual-Layer GNN Cascade Model (RGCN)**: Evaluates relational topological structure alongside semantic features, achieving **88.4% accuracy** and **0.912 ROC-AUC** on benchmark datasets-significantly outperforming content-only baselines (Text-MLP 74.2%, TF-IDF 71.8%).
* **Interactive Cascade Graph (Evidence Canvas)**: Visualizes multi-hop propagation cascades, with interactive node inspection, depth metrics, and real-time layer filtering (`Propagation`, `Interaction`, `All Layers`).
* **Grounded LLM Reasoning**: Produces grounded, multi-point structural explanations linking topological anomalies, cascade depth, and benchmark dataset attributes.
* **Instant Guest Exploration & Lead Researcher Auth**: Frictionless anonymous guest access for demonstrations, alongside institutional researcher authentication with Argon2id password hashing and session management.
* **Responsive Monotone Design System**: Minimal architectural interface engineered for high information density, stark contrast, and seamless navigation across mobile, tablet, and desktop viewports.
* **Research History & Live Search**: Filterable catalog of analyzed cases with real-time query matching, verdict filtering, and CSV/JSON export.

---

## Architecture Overview

```
                      ┌──────────────────────────────────────────────┐
                      │              React 18 + Vite UI              │
                      │  (Monotone System, Responsive SVG Graph,     │
                      │   Deep-link state, Real-time status polling) │
                      └──────────────────────┬───────────────────────┘
                                             │ HTTP / JSON
                                             ▼
                      ┌──────────────────────────────────────────────┐
                      │             FastAPI API Gateway              │
                      │    (Argon2id Auth, CORS, Security Headers)    │
                      └──────────────┬───────────────────────────────┘
                                     │
                 ┌───────────────────┴───────────────────┐
                 ▼                                       ▼
    ┌─────────────────────────┐             ┌─────────────────────────┐
    │  PostgreSQL 14+ (DB)    │             │      Redis 7+ (Queue)   │
    │  - Analyses & Evidence  │             │  - RQ Job Orchestration │
    │  - Auth Sessions        │             │  - Rate Limiting        │
    │  - Rate Limit Events    │             │  - Explanation Cache    │
    └─────────────────────────┘             └────────────┬────────────┘
                                                         │
                                                         ▼
                                            ┌─────────────────────────┐
                                            │ Staged Pipeline Worker  │
                                            │  1. Feature Preparation │
                                            │  2. Graph Synthesis     │
                                            │  3. RGCN GNN Inference  │
                                            │  4. Benchmark Alignment │
                                            │  5. LLM Explanation     │
                                            └─────────────────────────┘
```

---

## Repository Structure

* `backend/` - FastAPI application, Alembic database migrations, staged analysis orchestration pipeline, ML inference loader, and 169 unit/integration tests.
* `frontend/` - React 18 single-page application built with Vite, Tailwind CSS, custom Shell Controls, and interactive graph SVG renderer.
* `research/` - PyTorch Geometric DualLayerGNN research package, UPFD dataset loaders, training routines, checkpointing utilities, and benchmark experiment configurations.
* `docs/` - System architecture, PRD, and operational governing documents.

---

## Getting Started (Windows, VS Code, PowerShell)

Prerequisites: Python 3.11 or 3.12, Node.js 18+, and Docker Desktop (open and running). No API key is needed. Docker supplies PostgreSQL and Redis, so you do not install them yourself.

Open this folder (the one that contains `backend` and `frontend`) in VS Code, then open three terminals.

### Terminal 1: database and Redis
```powershell
cd backend
docker compose up -d
```

### Terminal 2: backend
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
`backend\.env` is already included (a copy of `.env.example`). If it is missing, run `copy ..\.env.example .env`.
If PowerShell blocks activation, run once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
API docs: http://127.0.0.1:8000/docs

### Terminal 3: frontend
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 . Sign up, log in, or use the Guest option.

### Optional
- Real LLM explanations: put `GEMINI_API_KEY=your_key` in `backend\.env` and restart the backend. Without it, a built-in research-grounded explanation generator is used.
- Backend tests: `pip install -r requirements-dev.txt` then `pytest` (169 tests).
- Stop everything: Ctrl+C in each terminal, then `docker compose down` in `backend`.

### Linux / macOS
Same steps, with `python3 -m venv venv`, `source venv/bin/activate`, and `cp ../.env.example .env`.

