# BriefReady AI — System Architecture

## Overview

BriefReady AI is a full-stack requirement engineering and project scope analysis platform built with a **React + TypeScript + Vite** frontend and a **FastAPI + Pydantic v2** backend backed by **Google Gemini** (`google-genai`) and a **deterministic Python Evidence Verification Engine**.

## Core Architectural Principle

> Never invent requirements. Never present an AI assumption as a client-confirmed requirement.

Every confirmed requirement must be supported by an exact, verifiable quotation from the original client input. Evidence verification is performed deterministically in Python—never delegated to a second LLM call.

## 8-Stage Processing Pipeline

```
Client Input (Raw Text + Project Name + Output Language)
   │
   ▼
[Stage 1] Intake Processor (services/intake.py)
   │  - Preserves exact NFC-normalized original_text
   │  - Strips redundant line whitespace into normalized_text
   │  - Detects input script (English / Kannada / Telugu / Hindi)
   ▼
[Stages 2–5] Single-Model Structured Analyst (agents/gemini_analyst.py)
   │  - Single Gemini structured JSON call (temperature 0.1, response_schema)
   │  - Stage 2: Requirement Analyst (REQ-001...)
   │  - Stage 3: Ambiguity Detector (AMB-001...)
   │  - Stage 4: Missing Information Detector (MISS-001...)
   │  - Stage 5: Contradiction Detector (CON-001..., unresolved)
   ▼
[Stage 6] Deterministic Evidence Verification Engine (services/evidence_verifier.py)
   │  - Exact substring + normalized punctuation/whitespace matching
   │  - Any 'confirmed' item without verified verbatim evidence is REJECTED to 'unclear'
   │  - Verifies ambiguities, deliverables, and both sides of contradictions
   ▼
[Stage 7] Brief Builder (services/brief_builder.py)
   │  - Builds 11-section ProjectBrief strictly from verified confirmed scope
   │  - Unconfirmed/missing details are explicitly marked "To be confirmed"
   ▼
[Stage 8] Clarification Question Synthesizer (services/brief_builder.py)
   │  - Prioritises questions (High: Contradictions/Blockers, Medium: Ambiguities, Low)
   ▼
Interactive 9-Tab Dashboard + Editable Brief + Markdown/PDF Export
```

## Security & Reliability

- **Backend-only API Credentials:** `GEMINI_API_KEY` is read exclusively from backend environment variables via `pydantic-settings` and never exposed to the browser or logged.
- **Resilience:** Configurable timeouts (`GEMINI_TIMEOUT_SECONDS`), exponential retry backoff (`GEMINI_MAX_RETRIES`), strict Pydantic v2 validation, and sliding-window per-IP rate limiting (`core/rate_limit.py`).
- **Local Persistence:** Active drafts, edited project briefs, deliverables checklists, and saved analyses persist in browser `localStorage` without mandatory login.
