import json
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response

from app.agents.gemini_analyst import (
    LLMConfigurationError,
    LLMRateLimitError,
    LLMResponseError,
    LLMTimeoutError,
    LLMUpstreamError,
)
from app.api.auth_routes import require_authenticated_user
from app.core.config import Settings, get_settings
from app.core.rate_limit import enforce_rate_limit
from app.schemas.analysis import (
    AnalyzeRequest,
    AnalyzeResponse,
    ClarifyRequest,
    ClarifyResponse,
    ExportBriefRequest,
    GenerateBriefRequest,
    GenerateQuestionsRequest,
    GenerateQuestionsResponse,
    HealthResponse,
    MarkdownExportResponse,
    OutputLanguage,
    ProjectBrief,
    PublicConfigResponse,
    VerifyEvidenceRequest,
    VerifyEvidenceResponse,
)
from app.schemas.auth import AuthUser
from app.services.analyzer import AnalysisPipeline
from app.services.brief_builder import build_project_brief, synthesize_questions
from app.services.clarification import ClarificationPipeline
from app.services.evidence_verifier import verify_evidence_batch
from app.services.exporter import render_markdown, render_pdf, safe_filename

router = APIRouter(prefix="/api", tags=["BriefReady AI"])


def get_pipeline(settings: Settings = Depends(get_settings)) -> AnalysisPipeline:
    return AnalysisPipeline(settings=settings)


def get_clarification_pipeline(
    settings: Settings = Depends(get_settings),
) -> ClarificationPipeline:
    return ClarificationPipeline(settings=settings)


@router.get("/health", response_model=HealthResponse)
async def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    return HealthResponse(
        status="ok",
        version=settings.app_version,
        environment=settings.app_env,
        llm_provider="Google Gemini",
        llm_model=settings.gemini_model,
        llm_configured=settings.llm_configured,
    )


@router.get("/config", response_model=PublicConfigResponse)
async def public_config(settings: Settings = Depends(get_settings)) -> PublicConfigResponse:
    return PublicConfigResponse(
        app_name=settings.app_name,
        version=settings.app_version,
        supported_languages=list(OutputLanguage),
        max_request_chars=settings.max_request_chars,
        min_request_chars=settings.min_request_chars,
        llm_provider="Google Gemini",
        llm_model=settings.gemini_model,
        llm_configured=settings.llm_configured,
        pdf_export_enabled=True,
        voice_input_supported_note=(
            "Browser speech recognition uses the Web Speech API when supported by the user's browser."
        ),
    )


@router.get("/evaluation")
async def get_evaluation_report(
    _: AuthUser = Depends(require_authenticated_user),
) -> dict:
    report_path = Path(__file__).resolve().parents[2] / "evaluation" / "latest_report.json"
    if not report_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No evaluation report has been generated yet. Run evaluation.evaluate first.",
        )
    return json.loads(report_path.read_text(encoding="utf-8"))


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def analyze_request(
    payload: AnalyzeRequest,
    _: AuthUser = Depends(require_authenticated_user),
    settings: Settings = Depends(get_settings),
    pipeline: AnalysisPipeline = Depends(get_pipeline),
) -> AnalyzeResponse:
    if len(payload.raw_request) > settings.max_request_chars:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Client request exceeds maximum length of {settings.max_request_chars} characters.",
        )

    try:
        return await pipeline.run(payload)
    except LLMConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except LLMRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except LLMTimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(exc),
        ) from exc
    except LLMResponseError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc
    except LLMUpstreamError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post(
    "/clarify",
    response_model=ClarifyResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def clarify_request(
    payload: ClarifyRequest,
    _: AuthUser = Depends(require_authenticated_user),
    settings: Settings = Depends(get_settings),
    pipeline: ClarificationPipeline = Depends(get_clarification_pipeline),
) -> ClarifyResponse:
    if len(payload.client_reply) > settings.max_request_chars:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Client reply exceeds maximum length of {settings.max_request_chars} characters.",
        )

    try:
        return await pipeline.run(payload)
    except LLMConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except LLMRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except LLMTimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(exc),
        ) from exc
    except LLMResponseError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc
    except LLMUpstreamError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post("/verify-evidence", response_model=VerifyEvidenceResponse)
async def verify_evidence_endpoint(
    payload: VerifyEvidenceRequest,
    _: AuthUser = Depends(require_authenticated_user),
) -> VerifyEvidenceResponse:
    return verify_evidence_batch(payload.original_text, payload.items)


@router.post("/generate-brief", response_model=ProjectBrief)
async def generate_brief_endpoint(
    payload: GenerateBriefRequest,
    _: AuthUser = Depends(require_authenticated_user),
) -> ProjectBrief:
    return build_project_brief(
        project_name=payload.project_name,
        client_name=payload.client_name,
        requirements=payload.requirements,
        ambiguities=payload.ambiguities,
        missing_decisions=payload.missing_decisions,
        contradictions=payload.contradictions,
        deliverables=payload.deliverables,
    )


@router.post("/generate-questions", response_model=GenerateQuestionsResponse)
async def generate_questions_endpoint(
    payload: GenerateQuestionsRequest,
    _: AuthUser = Depends(require_authenticated_user),
) -> GenerateQuestionsResponse:
    questions = synthesize_questions(
        requirements=payload.requirements,
        ambiguities=payload.ambiguities,
        missing_decisions=payload.missing_decisions,
        contradictions=payload.contradictions,
    )
    return GenerateQuestionsResponse(questions=questions)


@router.post("/export/markdown", response_model=MarkdownExportResponse)
async def export_markdown_endpoint(
    payload: ExportBriefRequest,
    _: AuthUser = Depends(require_authenticated_user),
) -> MarkdownExportResponse:
    return MarkdownExportResponse(
        filename=safe_filename(payload.project_name, "md"),
        markdown=render_markdown(payload),
    )


@router.post("/export/pdf")
async def export_pdf_endpoint(
    payload: ExportBriefRequest,
    _: AuthUser = Depends(require_authenticated_user),
) -> Response:
    pdf_bytes = render_pdf(payload)
    filename = safe_filename(payload.project_name, "pdf")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
