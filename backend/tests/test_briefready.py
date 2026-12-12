import json
from types import SimpleNamespace
from unittest.mock import patch

from app.agents.gemini_analyst import GeminiAnalyst, LLMAnalysisOutput
from app.api.routes import get_pipeline
from app.core.config import Settings
from app.main import app as global_app
from app.schemas.analysis import (
    EvidenceCheckInput,
    OutputLanguage,
    RequirementStatus,
)
from app.services.analyzer import AnalysisPipeline
from app.services.evidence_verifier import match_evidence_in_text


def _mock_settings(key: str = "test-key", retries: int = 1, timeout: int = 5) -> Settings:
    return Settings(
        app_env="test",
        gemini_api_key=key,
        gemini_model="gemini-2.5-flash",
        gemini_max_retries=retries,
        gemini_timeout_seconds=timeout,
    )


def _override_with_llm_payload(client, payload_dict: dict):
    llm_output = LLMAnalysisOutput.model_validate(payload_dict)

    class StubAnalyst(GeminiAnalyst):
        async def analyze(self, **kwargs):
            return llm_output

    settings = _mock_settings()
    pipeline = AnalysisPipeline(settings=settings, analyst=StubAnalyst(settings))
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline
    return client


def test_health_and_config_endpoints(client):
    health = client.get("/api/health")
    assert health.status_code == 200
    h_data = health.json()
    assert h_data["status"] == "ok"
    assert h_data["llm_provider"] == "Google Gemini"

    cfg = client.get("/api/config")
    assert cfg.status_code == 200
    c_data = cfg.json()
    assert "English" in c_data["supported_languages"]
    assert "Kannada" in c_data["supported_languages"]
    assert "Telugu" in c_data["supported_languages"]
    assert "Hindi" in c_data["supported_languages"]
    assert "gemini_api_key" not in json.dumps(c_data).lower()


# TEST 1: Clear request
def test_1_clear_request_verified_confirmed(client):
    raw = (
        "Build a B2B SaaS invoicing portal with email/password login, "
        "PDF invoice export, and role-based access for admins and accountants. "
        "Launch deadline is 15 March 2027."
    )
    payload = {
        "project_overview": "A B2B SaaS invoicing portal with role-based access and PDF export.",
        "acceptance_criteria": ["Users can log in with email/password and export PDF invoices."],
        "requirements": [
            {
                "id": "REQ-001",
                "title": "Email/Password Login",
                "description": "Users must authenticate using email and password.",
                "category": "functional",
                "status": "confirmed",
                "evidence": "email/password login",
                "priority": "high",
            },
            {
                "id": "REQ-002",
                "title": "PDF Invoice Export",
                "description": "System supports exporting invoices to PDF.",
                "category": "functional",
                "status": "confirmed",
                "evidence": "PDF invoice export",
                "priority": "high",
            },
            {
                "id": "REQ-003",
                "title": "Launch Deadline",
                "description": "Target launch on 15 March 2027.",
                "category": "deadline",
                "status": "confirmed",
                "evidence": "Launch deadline is 15 March 2027.",
                "priority": "high",
            },
        ],
        "ambiguities": [],
        "missing_decisions": [],
        "contradictions": [],
        "deliverables": [
            {
                "id": "DEL-001",
                "title": "B2B SaaS Invoicing Portal",
                "description": "Web portal with authentication and PDF export.",
                "evidence": "B2B SaaS invoicing portal",
            }
        ],
        "questions": [],
    }
    _override_with_llm_payload(client, payload)

    resp = client.post(
        "/api/analyze",
        json={
            "project_name": "InvoiceFlow",
            "client_name": "Acme Corp",
            "raw_request": raw,
            "output_language": "English",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["summary"]["confirmed_count"] == 3
    assert data["summary"]["verified_evidence_count"] == 3
    assert all(r["evidence_verified"] is True for r in data["requirements"])
    assert "15 March 2027" in data["brief"]["timeline"]


# TEST 2: Vague request
def test_2_vague_request_flags_ambiguities(client):
    raw = "Build a modern e-commerce website with login, payment and an admin panel. Make it attractive and finish it quickly."
    payload = {
        "project_overview": "An e-commerce website request containing several subjective design and schedule terms.",
        "acceptance_criteria": ["To be confirmed after client clarifies visual and performance targets."],
        "requirements": [
            {
                "id": "REQ-001",
                "title": "User Login",
                "description": "Customers can log in.",
                "category": "functional",
                "status": "confirmed",
                "evidence": "login",
                "priority": "high",
            },
            {
                "id": "REQ-002",
                "title": "Attractive Modern UI",
                "description": "Subjective visual expectation without design guidelines.",
                "category": "non_functional",
                "status": "unclear",
                "evidence": "Make it attractive",
                "priority": "medium",
            },
        ],
        "ambiguities": [
            {
                "id": "AMB-001",
                "statement": "Make it attractive",
                "reason": "Visual design direction, brand colors, and references are undefined.",
                "evidence": "Make it attractive",
                "question": "Do you have brand guidelines or reference websites for the visual style?",
            },
            {
                "id": "AMB-002",
                "statement": "finish it quickly",
                "reason": "No concrete target launch date or sprint milestone is specified.",
                "evidence": "finish it quickly",
                "question": "What exact calendar date or timeframe is required for launch?",
            },
        ],
        "missing_decisions": [],
        "contradictions": [],
        "deliverables": [],
        "questions": [],
    }
    _override_with_llm_payload(client, payload)

    resp = client.post(
        "/api/analyze",
        json={"project_name": "ShopLite", "raw_request": raw},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["summary"]["ambiguity_count"] == 2
    assert data["ambiguities"][0]["evidence_verified"] is True
    assert len(data["questions"]) >= 2


# TEST 3: Missing deadline
def test_3_missing_deadline_flagged_as_to_be_confirmed(client):
    raw = "Create an internal inventory tracker with barcode scanning and CSV export."
    payload = {
        "project_overview": "Internal inventory tracker with barcode scanning and CSV export.",
        "acceptance_criteria": ["To be confirmed"],
        "requirements": [
            {
                "id": "REQ-001",
                "title": "Barcode Scanning",
                "description": "Scan inventory items via barcode.",
                "category": "functional",
                "status": "confirmed",
                "evidence": "barcode scanning",
                "priority": "high",
            }
        ],
        "ambiguities": [],
        "missing_decisions": [
            {
                "id": "MISS-001",
                "title": "Expected Deadline",
                "reason": "No target launch date or milestone schedule was specified.",
                "priority": "high",
                "suggested_question": "What is the expected delivery deadline or phased release schedule?",
            }
        ],
        "contradictions": [],
        "deliverables": [],
        "questions": [],
    }
    _override_with_llm_payload(client, payload)

    resp = client.post(
        "/api/analyze",
        json={"project_name": "InvTrack", "raw_request": raw},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["brief"]["timeline"] == "To be confirmed"
    assert len(data["missing_decisions"]) == 1
    assert any("Expected Deadline" in u for u in data["brief"]["unresolved_decisions"])


# TEST 4: Contradictory requirements
def test_4_contradictory_requirements_stay_unresolved(client):
    raw = "The website should have five pages for our startup. Make sure the website must contain eight pages in total."
    payload = {
        "project_overview": "Startup website with conflicting page count instructions.",
        "acceptance_criteria": ["To be confirmed once page count is resolved."],
        "requirements": [],
        "ambiguities": [],
        "missing_decisions": [],
        "contradictions": [
            {
                "id": "CON-001",
                "description": "Conflicting page-count requirements.",
                "evidence_a": "The website should have five pages",
                "evidence_b": "the website must contain eight pages",
                "resolution_status": "unresolved",
                "question": "Should the website include five pages or eight pages, and which three pages differ?",
            }
        ],
        "deliverables": [],
        "questions": [],
    }
    _override_with_llm_payload(client, payload)

    resp = client.post(
        "/api/analyze",
        json={"project_name": "StartupSite", "raw_request": raw},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["summary"]["contradiction_count"] == 1
    con = data["contradictions"][0]
    assert con["resolution_status"] == "unresolved"
    assert con["evidence_a_verified"] is True
    assert con["evidence_b_verified"] is True
    assert data["questions"][0]["priority"] == "high"


# TEST 5: Unsupported AI-generated evidence (CORE DIFFERENTIATOR)
def test_5_fabricated_ai_evidence_is_rejected_deterministically(client):
    raw = "Build a customer feedback portal where users can submit ratings."
    payload = {
        "project_overview": "Customer feedback portal.",
        "acceptance_criteria": [],
        "requirements": [
            {
                "id": "REQ-001",
                "title": "Submit Ratings",
                "description": "Users can submit feedback ratings.",
                "category": "functional",
                "status": "confirmed",
                "evidence": "users can submit ratings",
                "priority": "high",
            },
            {
                "id": "REQ-002",
                "title": "OAuth2 SSO Integration",
                "description": "AI hallucinated SSO requirement not in text.",
                "category": "technical",
                "status": "confirmed",
                "evidence": "enterprise OAuth2 SSO with Okta",
                "priority": "high",
            },
            {
                "id": "REQ-003",
                "title": "Empty Evidence Confirmed",
                "description": "Confirmed without any quotation.",
                "category": "functional",
                "status": "confirmed",
                "evidence": "",
                "priority": "medium",
            },
        ],
        "ambiguities": [],
        "missing_decisions": [],
        "contradictions": [],
        "deliverables": [],
        "questions": [],
    }
    _override_with_llm_payload(client, payload)

    resp = client.post(
        "/api/analyze",
        json={"project_name": "FeedbackHub", "raw_request": raw},
    )
    assert resp.status_code == 200
    data = resp.json()
    # Only REQ-001 can remain confirmed; REQ-002 & REQ-003 MUST be rejected to unclear!
    assert data["summary"]["confirmed_count"] == 1
    assert data["summary"]["unclear_count"] == 2
    assert data["summary"]["unverified_evidence_count"] == 2

    by_id = {r["id"]: r for r in data["requirements"]}
    assert by_id["REQ-001"]["status"] == "confirmed"
    assert by_id["REQ-001"]["evidence_verified"] is True

    assert by_id["REQ-002"]["status"] == "unclear"
    assert by_id["REQ-002"]["evidence_verified"] is False
    assert "Rejected from Confirmed" in by_id["REQ-002"]["verification_note"]

    assert by_id["REQ-003"]["status"] == "unclear"
    assert by_id["REQ-003"]["evidence_verified"] is False

    confirmed_scope_text = "\n".join(data["brief"]["confirmed_scope"])
    assert "OAuth2 SSO" not in confirmed_scope_text


# TEST 6: Empty input
def test_6_empty_input_returns_422(client):
    resp = client.post(
        "/api/analyze",
        json={"project_name": "EmptyTest", "raw_request": "   "},
    )
    assert resp.status_code == 422

    resp_short = client.post(
        "/api/analyze",
        json={"project_name": "ShortTest", "raw_request": "hi"},
    )
    assert resp_short.status_code == 422


# TEST 7: Invalid JSON response from LLM
def test_7_invalid_json_from_llm_returns_502(client):
    settings = _mock_settings(key="secret-should-not-leak", retries=1)
    analyst = GeminiAnalyst(settings)
    pipeline = AnalysisPipeline(settings=settings, analyst=analyst)
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline

    with patch.object(GeminiAnalyst, "_call_sync", return_value="{bad json: not valid"):
        resp = client.post(
            "/api/analyze",
            json={"project_name": "BadJson", "raw_request": "Build a CRM app with contacts."},
        )
    assert resp.status_code == 502
    assert "secret-should-not-leak" not in resp.text
    assert "invalid structured json" in resp.json()["detail"].lower()


# TEST 8: LLM API failure & missing key
def test_8_llm_api_failure_and_missing_key(client):
    # Case A: Missing API key
    settings_no_key = _mock_settings(key="")
    pipeline_no_key = AnalysisPipeline(settings=settings_no_key)
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline_no_key

    resp_no_key = client.post(
        "/api/analyze",
        json={"project_name": "NoKey", "raw_request": "Build a booking system."},
    )
    assert resp_no_key.status_code == 503
    assert "GEMINI_API_KEY" in resp_no_key.json()["detail"]

    # Case B: Upstream exception with secret in message is sanitized
    settings_fail = _mock_settings(key="AIzaFakeSecretKey123", retries=0)
    pipeline_fail = AnalysisPipeline(settings=settings_fail)
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline_fail

    with patch.object(
        GeminiAnalyst,
        "_call_sync",
        side_effect=RuntimeError("503 upstream failure for key AIzaFakeSecretKey123"),
    ):
        resp_fail = client.post(
            "/api/analyze",
            json={"project_name": "UpstreamFail", "raw_request": "Build a booking system."},
        )
    assert resp_fail.status_code == 503
    assert "AIzaFakeSecretKey123" not in resp_fail.text


# TEST 9: Non-English request (Kannada / Hindi / Telugu)
def test_9_non_english_request_verifies_verbatim_script(client):
    raw_kn = "ನಮಗೆ ಆನ್‌ಲೈನ್ ದಿನಸಿ ಆರ್ಡರ್ ಮಾಡುವ ಆಪ್ ಬೇಕು. ಇದರಲ್ಲಿ UPI ಪೇಮೆಂಟ್ ಇರಬೇಕು."
    payload = {
        "project_overview": "ಆನ್‌ಲೈನ್ ದಿನಸಿ ಆರ್ಡರ್ ಅಪ್ಲಿಕೇಶನ್ (UPI ಪೇಮೆಂಟ್ ಸಹಿತ).",
        "acceptance_criteria": ["UPI ಪೇಮೆಂಟ್ ಕಾರ್ಯನಿರ್ವಹಿಸಬೇಕು; ಉಳಿದ ವಿವರಗಳು To be confirmed."],
        "requirements": [
            {
                "id": "REQ-001",
                "title": "UPI ಪೇಮೆಂಟ್",
                "description": "ಗ್ರಾಹಕರು UPI ಮೂಲಕ ಹಣ ಪಾವತಿಸಬಹುದು.",
                "category": "functional",
                "status": "confirmed",
                "evidence": "UPI ಪೇಮೆಂಟ್ ಇರಬೇಕು",
                "priority": "high",
            }
        ],
        "ambiguities": [],
        "missing_decisions": [],
        "contradictions": [],
        "deliverables": [],
        "questions": [],
    }
    _override_with_llm_payload(client, payload)

    resp = client.post(
        "/api/analyze",
        json={
            "project_name": "KiranaApp",
            "raw_request": raw_kn,
            "output_language": OutputLanguage.KANNADA.value,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["intake"]["detected_language"] == "Kannada"
    assert data["intake"]["multilingual_notice"] is not None
    assert data["summary"]["confirmed_count"] == 1
    assert data["requirements"][0]["evidence_verified"] is True


# TEST 10: Evidence quotation containing punctuation and Unicode characters
def test_10_unicode_and_punctuation_deterministic_matching(client):
    original = 'Build a fast portal — supporting ₹ pricing, "UPI" & card-payments; 99.9% uptime!'

    # Exact Unicode & punctuation
    ok_exact, match_type, _, _ = match_evidence_in_text(
        original, 'supporting ₹ pricing, "UPI" & card-payments;'
    )
    assert ok_exact is True
    assert match_type == "exact"

    # Typographic curly quotes & em-dash variation normalized deterministically
    ok_norm, norm_type, _, _ = match_evidence_in_text(
        original, "portal - supporting ₹ pricing, “UPI” & card-payments"
    )
    assert ok_norm is True
    assert norm_type == "normalized"

    # Batch verify endpoint test
    resp = client.post(
        "/api/verify-evidence",
        json={
            "original_text": original,
            "items": [
                {"id": "REQ-001", "evidence": "₹ pricing, \"UPI\"", "status": "confirmed"},
                {"id": "REQ-002", "evidence": "blockchain wallet", "status": "confirmed"},
            ],
        },
    )
    assert resp.status_code == 200
    v_data = resp.json()
    assert v_data["verified_count"] == 1
    assert v_data["rejected_count"] == 1
    assert v_data["results"][1]["resulting_status"] == "unclear"


def test_brief_questions_and_exports(client):
    sample_brief = {
        "project_overview": "E-commerce platform brief.",
        "project_objectives": ["Launch online store"],
        "confirmed_scope": ["[REQ-001] User Login"],
        "functional_requirements": ["[REQ-001] User Login: Users log in."],
        "non_functional_requirements": ["To be confirmed"],
        "deliverables": ["Web Application"],
        "technical_constraints": ["To be confirmed"],
        "timeline": "To be confirmed",
        "responsibilities": ["To be confirmed"],
        "unresolved_decisions": ["[MISS-001] Payment gateway (To be confirmed)"],
        "acceptance_criteria": ["To be confirmed"],
    }
    md_resp = client.post(
        "/api/export/markdown",
        json={
            "project_name": "ShopReady",
            "client_name": "ACME",
            "brief": sample_brief,
            "deliverables": [
                {
                    "id": "DEL-001",
                    "title": "Storefront",
                    "description": "Responsive storefront",
                    "evidence": "website",
                    "evidence_verified": True,
                    "completed": True,
                }
            ],
            "questions": [
                {
                    "id": "Q-001",
                    "question": "Which payment gateway?",
                    "reason": "Missing payment provider",
                    "related_requirement": "MISS-001",
                    "priority": "high",
                }
            ],
        },
    )
    assert md_resp.status_code == 200
    assert "# Project Brief: ShopReady" in md_resp.json()["markdown"]
    assert "[x] **Storefront**" in md_resp.json()["markdown"]

    pdf_resp = client.post(
        "/api/export/pdf",
        json={
            "project_name": "ShopReady — ₹",
            "client_name": "ACME",
            "brief": sample_brief,
            "deliverables": [],
            "questions": [],
        },
    )
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF")
