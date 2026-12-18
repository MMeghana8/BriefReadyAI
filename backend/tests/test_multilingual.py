from app.agents.gemini_analyst import GeminiAnalyst, LLMAnalysisOutput
from app.api.routes import get_pipeline
from app.core.config import Settings
from app.schemas.analysis import OutputLanguage
from app.services.analyzer import AnalysisPipeline


def _setup_lang_stub(client, payload_dict: dict):
    llm_out = LLMAnalysisOutput.model_validate(payload_dict)

    class StubAnalyst(GeminiAnalyst):
        async def analyze(self, **kwargs):
            return llm_out

    settings = Settings(app_env="test", gemini_api_key="test-key")
    pipeline = AnalysisPipeline(settings=settings, analyst=StubAnalyst(settings))
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline


def test_multilingual_hindi_verbatim_evidence(client):
    raw_hi = "हमें एक ऑनलाइन डॉक्टर अपॉइंटमेंट बुकिंग वेबसाइट चाहिए जिसमें OTP लॉगिन और Razorpay पेमेंट हो।"
    _setup_lang_stub(
        client,
        {
            "project_overview": "ऑनलाइन डॉक्टर अपॉइंटमेंट बुकिंग वेबसाइट।",
            "acceptance_criteria": ["OTP लॉगिन और Razorpay पेमेंट कार्य करना चाहिए।"],
            "requirements": [
                {
                    "id": "REQ-001",
                    "title": "OTP लॉगिन",
                    "description": "उपयोगकर्ता OTP के माध्यम से लॉगिन कर सकेंगे।",
                    "category": "functional",
                    "status": "confirmed",
                    "evidence": "OTP लॉगिन",
                    "priority": "high",
                },
                {
                    "id": "REQ-002",
                    "title": "Razorpay पेमेंट",
                    "description": "Razorpay द्वारा ऑनलाइन भुगतान।",
                    "category": "functional",
                    "status": "confirmed",
                    "evidence": "Razorpay पेमेंट हो।",
                    "priority": "high",
                },
            ],
            "ambiguities": [],
            "missing_decisions": [],
            "contradictions": [],
            "deliverables": [],
            "questions": [],
        },
    )

    resp = client.post(
        "/api/analyze",
        json={
            "project_name": "MediBook Hindi",
            "raw_request": raw_hi,
            "output_language": OutputLanguage.HINDI.value,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["intake"]["detected_language"] == "Hindi"
    assert data["summary"]["confirmed_count"] == 2
    assert all(r["evidence_verified"] is True for r in data["requirements"])


def test_multilingual_telugu_verbatim_evidence_and_rejected_translation(client):
    raw_te = "మాకు స్కూల్ ఫీజు చెల్లింపు పోర్టల్ కావాలి. ఇందులో UPI చెల్లింపు మరియు రసీదు డౌన్‌లోడ్ ఉండాలి."
    _setup_lang_stub(
        client,
        {
            "project_overview": "స్కూల్ ఫీజు చెల్లింపు పోర్టల్.",
            "acceptance_criteria": ["To be confirmed"],
            "requirements": [
                {
                    "id": "REQ-001",
                    "title": "UPI చెల్లింపు",
                    "description": "తల్లిదండ్రులు UPI ద్వారా ఫీజు చెల్లించవచ్చు.",
                    "category": "functional",
                    "status": "confirmed",
                    "evidence": "UPI చెల్లింపు",
                    "priority": "high",
                },
                {
                    "id": "REQ-002",
                    "title": "Translated English Quote Should Fail",
                    "description": "AI tried to verify against translated English text.",
                    "category": "functional",
                    "status": "confirmed",
                    "evidence": "receipt download",
                    "priority": "medium",
                },
            ],
            "ambiguities": [],
            "missing_decisions": [],
            "contradictions": [],
            "deliverables": [],
            "questions": [],
        },
    )

    resp = client.post(
        "/api/analyze",
        json={
            "project_name": "FeePay Telugu",
            "raw_request": raw_te,
            "output_language": OutputLanguage.TELUGU.value,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["intake"]["detected_language"] == "Telugu"
    by_id = {r["id"]: r for r in data["requirements"]}
    assert by_id["REQ-001"]["status"] == "confirmed"
    assert by_id["REQ-001"]["evidence_verified"] is True
    # Translated quote NOT in original Telugu text MUST be rejected!
    assert by_id["REQ-002"]["status"] == "unclear"
    assert by_id["REQ-002"]["evidence_verified"] is False
