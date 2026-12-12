# BriefReady AI — REST API Documentation

Base URL (Local Development): `http://localhost:8000`  
Interactive Swagger UI: `/docs` | ReDoc: `/redoc`

---

## 1. `GET /api/health`

Returns backend health status and safe LLM readiness state.

**Response `200 OK`:**
```json
{
  "status": "ok",
  "version": "2.0.0",
  "environment": "development",
  "llm_provider": "Google Gemini",
  "llm_model": "gemini-2.5-flash",
  "llm_configured": true
}
```

---

## 2. `GET /api/config`

Returns safe public application configuration (never exposes secrets).

**Response `200 OK`:**
```json
{
  "app_name": "BriefReady AI API",
  "version": "2.0.0",
  "supported_languages": ["English", "Kannada", "Telugu", "Hindi"],
  "max_request_chars": 25000,
  "min_request_chars": 5,
  "llm_provider": "Google Gemini",
  "llm_model": "gemini-2.5-flash",
  "llm_configured": true,
  "pdf_export_enabled": true,
  "voice_input_supported_note": "Browser speech recognition uses the Web Speech API when supported by the user's browser."
}
```

---

## 3. `POST /api/analyze`

Runs the full 8-stage requirement engineering and deterministic verification pipeline.

**Request Body:**
```json
{
  "project_name": "NovaMart Storefront",
  "client_name": "Nova Retail Pvt Ltd",
  "raw_request": "Build a modern e-commerce website with login, payment and an admin panel.",
  "output_language": "English"
}
```

**Status Codes:**
- `200 OK`: Structured `AnalyzeResponse` containing `intake`, `summary`, `requirements`, `ambiguities`, `missing_decisions`, `contradictions`, `deliverables`, `questions`, and `brief`.
- `422 Unprocessable Entity`: Empty or invalid input, or input exceeding `max_request_chars`.
- `429 Too Many Requests`: Per-IP sliding window rate limit exceeded.
- `502 Bad Gateway`: Upstream LLM returned malformed or schema-invalid JSON after retries.
- `503 Service Unavailable`: `GEMINI_API_KEY` not configured or upstream Gemini API timeout/failure.

---

## 4. `POST /api/verify-evidence`

Deterministically verifies requirement quotations against `original_text` without calling any LLM.

**Request Body:**
```json
{
  "original_text": "Build a customer portal with email login.",
  "items": [
    { "id": "REQ-001", "evidence": "email login", "status": "confirmed" },
    { "id": "REQ-002", "evidence": "blockchain wallet", "status": "confirmed" }
  ]
}
```

---

## 5. `POST /api/generate-brief`

Rebuilds the 11-section `ProjectBrief` from edited requirements, ambiguities, missing decisions, contradictions, and deliverables.

---

## 6. `POST /api/generate-questions`

Synthesizes and prioritizes contextual client clarification questions (`high`, `medium`, `low`).

---

## 7. `POST /api/export/markdown`

Exports the project brief, deliverables checklist, and clarification questions as a Markdown document (`{ "filename": "...", "markdown": "..." }`).

---

## 8. `POST /api/export/pdf`

Generates and streams a formatted `application/pdf` binary attachment (`Content-Disposition: attachment; filename="...-brief.pdf"`).
