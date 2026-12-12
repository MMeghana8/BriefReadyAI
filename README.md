# BriefReady AI

> **From Vague Ideas to Verified Project Briefs.**  
> *AI-powered Requirement Engineering and Project Scope Analysis Platform — CodeEncoders Hackathon (Round 2)*

---

## 1. Project Overview

BriefReady AI is a full-stack SaaS web application built for software agencies, freelancers, and project managers. It transforms unstructured, vague, or contradictory client requests into structured, editable, and **evidence-backed** project briefs.

## 2. Problem Statement

Clients often communicate project scope informally:

> *"Build a modern e-commerce website with login, payment and an admin panel. Make it attractive and finish it quickly."*

This causes:
- Developers guessing missing details and making unstated assumptions.
- Overlooked non-functional and operational requirements.
- Unnoticed contradictions across client messages.
- Scope creep, missed deadlines, and costly rework.

## 3. Proposed Solution

BriefReady AI enforces one core engineering principle:

> **Never invent requirements. Never present an AI assumption as a client-confirmed requirement.**

Every confirmed requirement must be backed by a verbatim quotation from the original client request, verified deterministically in Python—never by a second LLM call.

## 4. System Architecture

See [docs/architecture.md](docs/architecture.md) for the full pipeline diagram.

- **Stage 1 — Intake Processor:** Preserves exact NFC-normalized `original_text`, builds `normalized_text`, computes word/character metrics, and detects input script.
- **Stages 2–5 — Single-Model Structured Analyst (Google Gemini):** Extracts requirements (`REQ-*`), vague expressions/ambiguities (`AMB-*`), missing decisions (`MISS-*`), contradictions (`CON-*`), deliverables (`DEL-*`), and contextual clarification questions (`Q-*`) in one structured JSON call.
- **Stage 6 — Deterministic Evidence Verification Engine:** Checks every quotation in Python against `original_text` (exact and typographic/whitespace-normalized matching). Any `confirmed` item without verified verbatim evidence is automatically rejected and downgraded to `unclear`.
- **Stage 7 — Brief Builder:** Generates an 11-section editable project brief strictly grounded in verified items, marking unconfirmed details `"To be confirmed"`.
- **Stage 8 — Question Synthesizer:** Deduplicates and ranks clarification questions by scope/cost/delivery impact (`high`, `medium`, `low`).

## 5. Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React, React Router, TanStack Query, React Hook Form, Vitest + React Testing Library.
- **Backend:** Python, FastAPI, Pydantic v2, Uvicorn, Google GenAI SDK (`google-genai`), `fpdf2` (PDF export), `pytest`.
- **Persistence:** Browser `localStorage` for workspace drafts, saved analyses, edited briefs, and deliverables checklists (no mandatory sign-up required).
- **Deployment:** Vercel (`frontend/vercel.json`) + Render (`render.yaml`).

## 6. Core Features & Implementation Status

### Fully Implemented
- Project Input Workspace (`Brief Generator` at `/generate`) with React Hook Form validation, live word/character counter, confirmation dialog on clear, and 3 quick-load examples (English, Contradictory SaaS, Kannada).
- 5-page SaaS navigation (`Home`, `Brief Generator`, `Analysis Results`, `Edit Brief`, `Export`) powered by React Router.
- Real Google Gemini structured JSON integration (`backend/app/agents/gemini_analyst.py`) with timeout handling, retry backoff, and strict Pydantic schema validation.
- Deterministic Python Evidence Verification Engine (`backend/app/services/evidence_verifier.py`) rejecting unsupported confirmed requirements.
- `Analysis Results` page (`/results`) showing all 6 analysis sections (`Confirmed Requirements`, `Unclear & Ambiguities`, `Missing Decisions`, `Contradictions`, `Evidence Verification Engine`, `Client Clarification Questions`).
- Inline Requirement Card editing and deletion with confirmation dialogs.
- `Edit Brief` page (`/edit`) pairing the editable 11-section Project Brief (`ProjectBriefEditor`) with the interactive `DeliverablesChecklist`.
- `Export` page (`/export`) with clipboard copy (Brief, Checklist, Questions) and `.md` / `.pdf` downloads.
- Multilingual output support (`English`, `Kannada`, `Telugu`, `Hindi`) while verifying evidence strictly against original source text.
- Browser Web Speech API voice dictation (`useSpeechInput`) with language mapping and manual fallback.

### Deployment / Environment Notes
- Live Gemini analysis requires setting `GEMINI_API_KEY` in `backend/.env` (kept strictly server-side).
- Production hosting on Render & Vercel is configured via `render.yaml` and `frontend/vercel.json`; live public deployment requires connecting your GitHub repo and setting `GEMINI_API_KEY`, `ALLOWED_ORIGINS`, and `VITE_API_BASE_URL` in your hosting dashboards.

## 7. API Documentation

See [docs/api-documentation.md](docs/api-documentation.md) for all endpoints (`GET /api/health`, `GET /api/config`, `POST /api/analyze`, `POST /api/verify-evidence`, `POST /api/generate-brief`, `POST /api/generate-questions`, `POST /api/export/markdown`, `POST /api/export/pdf`).

## 8. Local Installation & Running

### Backend
```bash
cd backend
python -m venv .venv
# Windows:
.\.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env   # Add your real GEMINI_API_KEY
uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests to `http://localhost:8000` during local development.

## 9. Environment Variables

### Backend (`backend/.env`)
| Variable | Description | Default / Example |
|---|---|---|
| `GEMINI_API_KEY` | Google Gemini API key (backend only, required for live AI) | `your_google_gemini_api_key_here` |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.5-flash` |
| `GEMINI_TIMEOUT_SECONDS` | Per-attempt LLM request timeout | `45` |
| `GEMINI_MAX_RETRIES` | Retries on transient upstream/JSON errors | `2` |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins | `http://localhost:5173,http://127.0.0.1:5173` |
| `MAX_REQUEST_CHARS` | Maximum client request input length | `25000` |
| `RATE_LIMIT_PER_MINUTE` | Per-IP rate limit on `/api/analyze` | `30` |

### Frontend (`frontend/.env.local` or Vercel Environment Variables)
| Variable | Description | Default / Example |
|---|---|---|
| `VITE_API_BASE_URL` | Backend base URL in production (leave empty in dev to use Vite proxy) | `https://your-backend.onrender.com` |

## 10. Testing

See [docs/testing-report.md](docs/testing-report.md) for executed test suites and verification results.

```bash
# Backend tests (12/12 passing)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend tests (6/6 passing) and production build
cd frontend
npm test
npm run build
```

## 11. Deployment Instructions (Render + Vercel)

1. Push the repository to GitHub (`.env` is excluded via `.gitignore`).
2. **Backend (Render):**
   - Create a New Web Service (or Blueprint using `render.yaml`) pointing to `backend/`.
   - Set environment variables: `GEMINI_API_KEY`, `APP_ENV=production`, `ALLOWED_ORIGINS=https://<your-vercel-domain>.vercel.app`.
   - Verify `https://<your-render-service>.onrender.com/api/health`.
3. **Frontend (Vercel):**
   - Import the repository with Root Directory set to `frontend`.
   - Set environment variable: `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`.
   - Deploy and verify end-to-end analysis against the live backend.

## 12. Round 1 vs Round 2 Improvements

- Replaced prototype/static workflows with an 8-stage FastAPI + Google Gemini structured analysis pipeline.
- Added the deterministic Python Evidence Verification Engine to eliminate hallucinated confirmed requirements.
- Built the full 9-tab SaaS workspace with inline brief editing, deliverables checklist, priority-filtered questions, Markdown/PDF export, multilingual support, voice input, and automated backend/frontend test suites.

## 13. Round 3 Roadmap

- Persistent team workspace storage with optional project sharing links.
- Side-by-side diff view between client request revisions and updated briefs.
- Native Unicode font embedding for non-Latin scripts in exported PDFs.
- Direct integrations with Jira, Linear, and Notion for exporting verified tasks.
