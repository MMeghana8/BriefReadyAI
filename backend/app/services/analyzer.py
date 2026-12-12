from datetime import datetime, timezone
import uuid
from app.agents.gemini_analyst import GeminiAnalyst
from app.core.config import Settings
from app.schemas.analysis import (
    AmbiguityItem,
    AnalyzeRequest,
    AnalyzeResponse,
    ClarificationQuestion,
    ContradictionItem,
    DeliverableItem,
    MissingDecisionItem,
    RequirementItem,
)
from app.services.brief_builder import build_project_brief, synthesize_questions
from app.services.evidence_verifier import (
    compute_summary,
    verify_ambiguities,
    verify_contradictions,
    verify_deliverables,
    verify_requirements,
)
from app.services.intake import process_intake


class AnalysisPipeline:
    """
    Coordinates the 8-stage BriefReady AI requirement engineering pipeline:
    1. Intake Processor
    2-5. Single-model LLM Extraction (Requirements, Ambiguities, Missing, Contradictions)
    6. Deterministic Python Evidence Verification Engine
    7. Brief Builder
    8. Clarification Question Synthesizer
    """

    def __init__(self, settings: Settings, analyst: GeminiAnalyst | None = None) -> None:
        self.settings = settings
        self.analyst = analyst or GeminiAnalyst(settings)

    async def run(self, request: AnalyzeRequest) -> AnalyzeResponse:
        # Stage 1: Intake
        intake = process_intake(request.raw_request, request.output_language)

        # Stages 2-5: Single-model structured extraction
        llm_out = await self.analyst.analyze(
            project_name=request.project_name,
            client_name=request.client_name,
            original_text=intake.original_text,
            output_language=request.output_language,
        )

        # Convert LLM items into domain schemas
        raw_reqs = [
            RequirementItem(
                id=item.id,
                title=item.title,
                description=item.description,
                category=item.category,
                status=item.status,
                evidence=item.evidence,
                priority=item.priority,
            )
            for item in llm_out.requirements
        ]
        raw_ambiguities = [
            AmbiguityItem(
                id=item.id,
                statement=item.statement,
                reason=item.reason,
                evidence=item.evidence,
                question=item.question,
            )
            for item in llm_out.ambiguities
        ]
        missing_decisions = [
            MissingDecisionItem(
                id=item.id,
                title=item.title,
                reason=item.reason,
                priority=item.priority,
                suggested_question=item.suggested_question,
            )
            for item in llm_out.missing_decisions
        ]
        raw_contradictions = [
            ContradictionItem(
                id=item.id,
                description=item.description,
                evidence_a=item.evidence_a,
                evidence_b=item.evidence_b,
                resolution_status=item.resolution_status,
                question=item.question,
            )
            for item in llm_out.contradictions
        ]
        raw_deliverables = [
            DeliverableItem(
                id=item.id,
                title=item.title,
                description=item.description,
                evidence=item.evidence,
                completed=False,
            )
            for item in llm_out.deliverables
        ]
        llm_questions = [
            ClarificationQuestion(
                id=item.id,
                question=item.question,
                reason=item.reason,
                related_requirement=item.related_requirement,
                priority=item.priority,
            )
            for item in llm_out.questions
        ]

        # Stage 6: Deterministic Python Evidence Verification
        verified_reqs = verify_requirements(intake.original_text, raw_reqs)
        verified_ambiguities = verify_ambiguities(intake.original_text, raw_ambiguities)
        verified_contradictions = verify_contradictions(intake.original_text, raw_contradictions)
        verified_deliverables = verify_deliverables(intake.original_text, raw_deliverables)

        # Stage 7: Brief Generator (strictly grounded in verified items)
        brief = build_project_brief(
            project_name=request.project_name,
            client_name=request.client_name,
            requirements=verified_reqs,
            ambiguities=verified_ambiguities,
            missing_decisions=missing_decisions,
            contradictions=verified_contradictions,
            deliverables=verified_deliverables,
            llm_overview=llm_out.project_overview,
            llm_acceptance_criteria=llm_out.acceptance_criteria,
        )

        # Stage 8: Contextual Question Synthesizer
        questions = synthesize_questions(
            requirements=verified_reqs,
            ambiguities=verified_ambiguities,
            missing_decisions=missing_decisions,
            contradictions=verified_contradictions,
            existing_questions=llm_questions,
        )

        summary = compute_summary(verified_reqs, verified_ambiguities, verified_contradictions)

        return AnalyzeResponse(
            analysis_id=str(uuid.uuid4()),
            project_name=request.project_name,
            client_name=request.client_name,
            analyzed_at=datetime.now(timezone.utc).isoformat(),
            model_used=self.settings.gemini_model,
            intake=intake,
            summary=summary,
            requirements=verified_reqs,
            ambiguities=verified_ambiguities,
            missing_decisions=missing_decisions,
            contradictions=verified_contradictions,
            deliverables=verified_deliverables,
            questions=questions,
            brief=brief,
        )
