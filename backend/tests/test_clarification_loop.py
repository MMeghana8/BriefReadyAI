from app.agents.gemini_analyst import GeminiAnalyst, LLMClarifyOutput
from app.api.routes import get_clarification_pipeline
from app.core.config import Settings
from app.services.clarification import ClarificationPipeline


def _mock_settings() -> Settings:
    return Settings(
        app_env="test",
        gemini_api_key="test-key",
        gemini_model="gemini-3.5-flash-lite",
        gemini_max_retries=1,
        gemini_timeout_seconds=5,
    )


def _override_clarify(client, payload_dict: dict):
    llm_out = LLMClarifyOutput.model_validate(payload_dict)

    class StubClarifyAnalyst(GeminiAnalyst):
        async def analyze_clarification(self, **kwargs):
            return llm_out

    settings = _mock_settings()
    pipeline = ClarificationPipeline(settings=settings, analyst=StubClarifyAnalyst(settings))
    client.app.dependency_overrides[get_clarification_pipeline] = lambda: pipeline


def _base_state():
    return {
        "project_name": "NovaMart",
        "client_name": "Nova Retail",
        "original_text": "Build an e-commerce website with login. Make it attractive. Use PostgreSQL.",
        "output_language": "English",
        "requirements": [
            {
                "id": "REQ-001",
                "title": "User Login",
                "description": "Users can log in.",
                "category": "functional",
                "status": "confirmed",
                "evidence": "login",
                "evidence_verified": True,
                "match_type": "exact",
                "priority": "high",
            },
            {
                "id": "REQ-002",
                "title": "PostgreSQL Database",
                "description": "Backend database uses PostgreSQL.",
                "category": "technical",
                "status": "confirmed",
                "evidence": "Use PostgreSQL.",
                "evidence_verified": True,
                "match_type": "exact",
                "priority": "high",
            },
            {
                "id": "REQ-003",
                "title": "Attractive Visual Design",
                "description": "Subjective visual expectation.",
                "category": "non_functional",
                "status": "unclear",
                "evidence": "Make it attractive.",
                "evidence_verified": True,
                "match_type": "exact",
                "priority": "medium",
            },
            {
                "id": "REQ-004",
                "title": "Performance Target",
                "description": "Response speed expectation.",
                "category": "non_functional",
                "status": "unclear",
                "evidence": "",
                "evidence_verified": False,
                "match_type": "none",
                "priority": "low",
            },
        ],
        "ambiguities": [
            {
                "id": "AMB-001",
                "statement": "Make it attractive",
                "reason": "Design direction is undefined.",
                "evidence": "Make it attractive.",
                "evidence_verified": True,
                "question": "What visual style should we follow?",
            }
        ],
        "missing_decisions": [
            {
                "id": "MISS-001",
                "title": "Payment Gateway",
                "reason": "No payment gateway specified.",
                "priority": "high",
                "suggested_question": "Which payment gateway should we integrate?",
            }
        ],
        "contradictions": [],
        "deliverables": [
            {
                "id": "DEL-001",
                "title": "Storefront Website",
                "description": "Responsive web storefront",
                "evidence": "e-commerce website",
                "evidence_verified": True,
                "completed": True,
            }
        ],
        "change_log": [],
        "reply_history": [],
    }


def test_clarification_complete_partial_unanswered_and_changelog(client):
    reply = (
        "For the visual design, follow a minimalist white-and-navy theme like Stripe. "
        "Payments should support something popular, maybe later we pick one. "
        "Also add PDF receipt downloads."
    )
    _override_clarify(
        client,
        {
            "matches": [
                {
                    "target_id": "REQ-003",
                    "target_type": "requirement",
                    "outcome": "answered_completely",
                    "updated_title": "Minimalist White-and-Navy Visual Theme",
                    "updated_description": "Follow a minimalist white-and-navy theme inspired by Stripe.",
                    "evidence": "follow a minimalist white-and-navy theme like Stripe.",
                    "note": "Client clarified exact visual style.",
                },
                {
                    "target_id": "REQ-004",
                    "target_type": "requirement",
                    "outcome": "unanswered",
                    "evidence": "",
                },
                {
                    "target_id": "MISS-001",
                    "target_type": "missing",
                    "outcome": "answered_partially",
                    "evidence": "support something popular, maybe later we pick one.",
                    "note": "Client did not commit to a specific payment provider.",
                },
            ],
            "new_requirements": [
                {
                    "id": "REQ-999",
                    "title": "PDF Receipt Downloads",
                    "description": "Customers can download PDF receipts.",
                    "category": "functional",
                    "status": "confirmed",
                    "evidence": "add PDF receipt downloads.",
                    "priority": "medium",
                }
            ],
            "new_deliverables": [
                {
                    "id": "DEL-002",
                    "title": "PDF Receipt Generator",
                    "description": "Generates downloadable PDF receipts.",
                    "evidence": "add PDF receipt downloads.",
                }
            ],
        },
    )

    state = _base_state()
    resp = client.post("/api/clarify", json={**state, "client_reply": reply})
    assert resp.status_code == 200
    data = resp.json()

    by_id = {r["id"]: r for r in data["requirements"]}
    # Previously confirmed REQ-001 & REQ-002 remain untouched
    assert by_id["REQ-001"]["status"] == "confirmed"
    assert by_id["REQ-002"]["status"] == "confirmed"

    # REQ-003 completely answered with verified reply quote -> confirmed
    assert by_id["REQ-003"]["status"] == "confirmed"
    assert by_id["REQ-003"]["evidence_verified"] is True
    assert "white-and-navy" in by_id["REQ-003"]["evidence"]

    # REQ-004 unanswered -> remains unclear
    assert by_id["REQ-004"]["status"] == "unclear"

    # MISS-001 partially answered -> remains unresolved
    assert data["missing_decisions"][0]["resolved"] is False

    # New requirement with valid quote in reply -> confirmed
    assert by_id["REQ-005"]["status"] == "confirmed"
    assert by_id["REQ-005"]["evidence_verified"] is True

    # Existing deliverable completion state preserved & new deliverable added
    delivs = {d["title"]: d for d in data["deliverables"]}
    assert delivs["Storefront Website"]["completed"] is True
    assert delivs["PDF Receipt Generator"]["evidence_verified"] is True

    # Change log created with timestamps and outcomes
    assert len(data["change_log"]) == 3
    assert data["change_log"][0]["previous_status"] == "unclear"
    assert data["change_log"][0]["new_status"] == "confirmed"
    assert data["change_log"][0]["timestamp"]
    assert "white-and-navy" in " ".join(data["brief"]["confirmed_scope"])


def test_clarification_rejects_unsupported_quote_and_preserves_confirmed_on_conflict(client):
    reply = "Actually, switch the database to MongoDB instead of PostgreSQL, and use Razorpay."
    _override_clarify(
        client,
        {
            "matches": [
                {
                    "target_id": "REQ-002",
                    "target_type": "requirement",
                    "outcome": "conflict",
                    "updated_title": "MongoDB Database",
                    "evidence": "switch the database to MongoDB",
                    "conflict_question": "Initial request specified PostgreSQL, while your reply asks for MongoDB. Which database should be used?",
                    "note": "Conflict with REQ-002.",
                },
                {
                    "target_id": "REQ-003",
                    "target_type": "requirement",
                    "outcome": "answered_completely",
                    "updated_title": "Material Design",
                    "evidence": "follow Google Material 3 guidelines strictly",
                    "note": "Fabricated quote not in reply.",
                },
            ],
            "new_requirements": [
                {
                    "id": "REQ-998",
                    "title": "GraphQL API",
                    "description": "Fabricated API style.",
                    "category": "technical",
                    "status": "confirmed",
                    "evidence": "must expose a GraphQL endpoint",
                    "priority": "high",
                }
            ],
            "new_deliverables": [],
        },
    )

    state = _base_state()
    resp = client.post("/api/clarify", json={**state, "client_reply": reply})
    assert resp.status_code == 200
    data = resp.json()

    by_id = {r["id"]: r for r in data["requirements"]}
    # Earlier confirmed REQ-002 MUST NOT be overwritten
    assert by_id["REQ-002"]["status"] == "confirmed"
    assert by_id["REQ-002"]["title"] == "PostgreSQL Database"
    assert by_id["REQ-002"]["evidence"] == "Use PostgreSQL."

    # Conflict flagged as unresolved ContradictionItem with both quotes
    assert len(data["contradictions"]) == 1
    con = data["contradictions"][0]
    assert con["resolution_status"] == "unresolved"
    assert con["evidence_a"] == "Use PostgreSQL."
    assert con["evidence_b"] == "switch the database to MongoDB"
    assert con["evidence_b_verified"] is True

    # Unsupported quote on REQ-003 rejected -> stays unclear
    assert by_id["REQ-003"]["status"] == "unclear"
    assert by_id["REQ-003"]["evidence_verified"] is False

    # Fabricated new requirement REQ-005 downgraded to unclear
    assert by_id["REQ-005"]["status"] == "unclear"
    assert by_id["REQ-005"]["evidence_verified"] is False
    assert "GraphQL" not in "\n".join(data["brief"]["confirmed_scope"])

    # Change log records conflict + rejections
    outcomes = [c["match_outcome"] for c in data["change_log"]]
    assert "conflict" in outcomes
    assert "new_requirement" in outcomes


def test_clarification_resolves_missing_decision_with_verified_quote(client):
    reply = "Let's integrate Razorpay for all Indian rupee payments."
    _override_clarify(
        client,
        {
            "matches": [
                {
                    "target_id": "MISS-001",
                    "target_type": "missing",
                    "outcome": "answered_completely",
                    "updated_title": "Razorpay Payment Gateway",
                    "updated_description": "Integrate Razorpay for INR payments.",
                    "evidence": "integrate Razorpay for all Indian rupee payments.",
                    "note": "Payment gateway confirmed.",
                }
            ],
            "new_requirements": [],
            "new_deliverables": [],
        },
    )

    state = _base_state()
    resp = client.post("/api/clarify", json={**state, "client_reply": reply})
    assert resp.status_code == 200
    data = resp.json()

    assert data["missing_decisions"][0]["resolved"] is True
    assert "Razorpay" in data["missing_decisions"][0]["resolution_evidence"]
    # Question for MISS-001 should no longer remain open
    assert all(q["related_requirement"] != "MISS-001" for q in data["questions"])
    assert any(r["title"] == "Razorpay Payment Gateway" and r["status"] == "confirmed" for r in data["requirements"])


def test_clarification_empty_reply_returns_422(client):
    state = _base_state()
    resp = client.post("/api/clarify", json={**state, "client_reply": "   "})
    assert resp.status_code == 422
