import asyncio
import json
from pathlib import Path
from unittest.mock import patch

from app.agents.gemini_analyst import GeminiAnalyst
from app.api.routes import get_pipeline
from app.core.config import Settings
from app.services.analyzer import AnalysisPipeline


def _settings(retries: int = 0) -> Settings:
    return Settings(
        app_env="test",
        gemini_api_key="test-key",
        gemini_model="gemini-3.5-flash-lite",
        gemini_max_retries=retries,
        gemini_timeout_seconds=1,
    )


def test_timeout_returns_504_without_exposing_stack_trace(client):
    settings = _settings(retries=0)
    pipeline = AnalysisPipeline(settings=settings, analyst=GeminiAnalyst(settings))
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline

    async def fake_wait_for(coro, timeout):
        coro.close()
        raise asyncio.TimeoutError()

    with patch("app.agents.gemini_analyst.asyncio.wait_for", side_effect=fake_wait_for):
        resp = client.post(
            "/api/analyze",
            json={"project_name": "TimeoutCase", "raw_request": "Build an online booking tool."},
        )
    assert resp.status_code == 504
    assert "timed out" in resp.json()["detail"].lower()


def test_rate_limit_from_llm_returns_429(client):
    settings = _settings(retries=0)
    pipeline = AnalysisPipeline(settings=settings, analyst=GeminiAnalyst(settings))
    client.app.dependency_overrides[get_pipeline] = lambda: pipeline

    with patch.object(
        GeminiAnalyst,
        "_call_sync",
        side_effect=RuntimeError("429 RESOURCE_EXHAUSTED quota exceeded"),
    ):
        resp = client.post(
            "/api/analyze",
            json={"project_name": "RateLimitCase", "raw_request": "Build an online booking tool."},
        )
    assert resp.status_code == 429
    assert "rate limit" in resp.json()["detail"].lower()


def test_evaluation_dataset_has_at_least_15_cases():
    dataset_path = Path(__file__).resolve().parents[1] / "evaluation" / "dataset.json"
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    assert len(dataset) >= 15
    categories = {c["category"] for c in dataset}
    assert {"clear", "vague", "missing", "contradictory", "multilingual", "short", "complex"}.issubset(
        categories
    )
    languages = {c["language"] for c in dataset}
    assert {"English", "Hindi", "Kannada", "Telugu"}.issubset(languages)
