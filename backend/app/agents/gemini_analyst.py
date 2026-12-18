import asyncio
import json
import re
from typing import List, Optional
from google import genai
from google.genai import types
from pydantic import BaseModel, Field, ValidationError

from app.core.config import Settings
from app.schemas.analysis import (
    AmbiguityItem,
    ContradictionItem,
    MissingDecisionItem,
    OutputLanguage,
    PriorityLevel,
    ReplyMatchOutcome,
    RequirementCategory,
    RequirementItem,
    RequirementStatus,
    ResolutionStatus,
)


class LLMConfigurationError(Exception):
    """Raised when the Gemini API key is missing or unconfigured."""


class LLMUpstreamError(Exception):
    """Raised when the Gemini API fails or times out after retries."""


class LLMTimeoutError(LLMUpstreamError):
    """Raised when the Gemini API times out after retries."""


class LLMRateLimitError(LLMUpstreamError):
    """Raised when the Gemini API rejects requests due to rate limits."""


class LLMResponseError(Exception):
    """Raised when the Gemini API returns unparseable or schema-invalid JSON."""


class LLMRequirement(BaseModel):
    id: str
    title: str
    description: str
    category: RequirementCategory = RequirementCategory.FUNCTIONAL
    status: RequirementStatus = RequirementStatus.UNCLEAR
    evidence: str = ""
    priority: PriorityLevel = PriorityLevel.MEDIUM


class LLMAmbiguity(BaseModel):
    id: str
    statement: str
    reason: str
    evidence: str = ""
    question: str


class LLMMissingDecision(BaseModel):
    id: str
    title: str
    reason: str
    priority: PriorityLevel = PriorityLevel.MEDIUM
    suggested_question: str


class LLMContradiction(BaseModel):
    id: str
    description: str
    evidence_a: str
    evidence_b: str
    resolution_status: ResolutionStatus = ResolutionStatus.UNRESOLVED
    question: str


class LLMDeliverable(BaseModel):
    id: str
    title: str
    description: str
    evidence: str = ""


class LLMQuestion(BaseModel):
    id: str
    question: str
    reason: str
    related_requirement: str
    priority: PriorityLevel = PriorityLevel.MEDIUM


class LLMAnalysisOutput(BaseModel):
    project_overview: str
    acceptance_criteria: List[str] = Field(default_factory=list)
    requirements: List[LLMRequirement] = Field(default_factory=list)
    ambiguities: List[LLMAmbiguity] = Field(default_factory=list)
    missing_decisions: List[LLMMissingDecision] = Field(default_factory=list)
    contradictions: List[LLMContradiction] = Field(default_factory=list)
    deliverables: List[LLMDeliverable] = Field(default_factory=list)
    questions: List[LLMQuestion] = Field(default_factory=list)


class LLMReplyMatch(BaseModel):
    target_id: str
    target_type: str  # "requirement" | "ambiguity" | "missing" | "contradiction"
    outcome: ReplyMatchOutcome
    updated_title: Optional[str] = None
    updated_description: Optional[str] = None
    evidence: str = ""
    conflict_question: Optional[str] = None
    note: str = ""


class LLMClarifyOutput(BaseModel):
    matches: List[LLMReplyMatch] = Field(default_factory=list)
    new_requirements: List[LLMRequirement] = Field(default_factory=list)
    new_deliverables: List[LLMDeliverable] = Field(default_factory=list)
    project_overview: Optional[str] = None


SYSTEM_INSTRUCTION = """You are BriefReady AI, a principal software requirement engineer.
Your job is to analyse an unstructured client project request and produce a strictly structured JSON analysis.

CRITICAL NON-HALLUCINATION RULES:
1. NEVER invent requirements or present assumptions as client-confirmed facts.
2. For every item in `requirements`, `ambiguities`, `deliverables`, and `contradictions`:
   - `evidence` (and `evidence_a`, `evidence_b`) MUST be copied CHARACTER-FOR-CHARACTER VERBATIM from ORIGINAL_REQUEST.
   - NEVER paraphrase, translate, or fix spelling/punctuation inside `evidence`, `evidence_a`, or `evidence_b`.
   - If a requirement has NO verbatim supporting quotation in ORIGINAL_REQUEST, set `evidence` to "" and `status` to "missing" or "unclear" (NEVER "confirmed").
3. Stage 2 (Requirement Analyst): Extract explicit features, functional requirements, non-functional requirements, deliverables, technical requirements, constraints, deadlines, responsibilities, and explicit objectives. Assign sequential IDs REQ-001, REQ-002, ...
   - Only assign `status: "confirmed"` to concrete, unambiguous requirements with verbatim evidence.
   - Any vague, subjective, or unmeasurable requirement (e.g., "modern", "attractive", "user-friendly", "fast", "finish it quickly", "scalable", "soon") MUST have `status: "unclear"`, NEVER `"confirmed"`, even when quoted verbatim.
4. Stage 3 (Ambiguity Detector): Flag vague/subjective terms (e.g., "modern", "attractive", "user-friendly", "fast", "secure", "scalable", "easy to use", "soon", "complete", "quickly") with IDs AMB-001, AMB-002, ... Explain why each is ambiguous and provide a specific clarification question. Do NOT invent metrics.
5. Stage 4 (Missing Information Detector): Identify critical missing decisions (e.g., number of pages, user roles, payment provider, deployment platform, expected deadline, required integrations, acceptance criteria) with IDs MISS-001, MISS-002, ... Note that missing does not automatically mean mandatory.
6. Stage 5 (Contradiction Detector): Detect conflicting statements inside ORIGINAL_REQUEST (e.g., conflicting page counts, timelines, budgets, or scope). Assign IDs CON-001, CON-002, ... Show both verbatim quotations in `evidence_a` and `evidence_b`, keep `resolution_status` as "unresolved", never pick a winner, and generate a clarification question.
7. Stage 7 & 8 (Brief Overview & Questions): Provide a concise `project_overview`, conservative `acceptance_criteria` (marking unconfirmed parts "To be confirmed"), `deliverables` (DEL-001...), and prioritised contextual `questions` (Q-001...) ranked by impact on scope, cost, implementation, and delivery.
"""


def _build_user_prompt(
    project_name: str,
    client_name: Optional[str],
    original_text: str,
    output_language: OutputLanguage,
) -> str:
    return (
        f"PROJECT_NAME: {project_name}\n"
        f"CLIENT_NAME: {client_name or 'Not specified'}\n"
        f"OUTPUT_LANGUAGE: {output_language.value}\n\n"
        "LANGUAGE INSTRUCTIONS:\n"
        f"- Write `project_overview`, `title`, `description`, `reason`, `question`, `suggested_question`, and `acceptance_criteria` in {output_language.value}.\n"
        "- Keep `evidence`, `evidence_a`, `evidence_b`, and `statement` STRICTLY VERBATIM in the exact language and characters of ORIGINAL_REQUEST.\n\n"
        "ORIGINAL_REQUEST:\n"
        "<<<START_REQUEST>>>\n"
        f"{original_text}\n"
        "<<<END_REQUEST>>>\n"
    )


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, flags=re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    return cleaned


FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-3.6-flash"]

CLARIFY_SYSTEM_INSTRUCTION = """You are BriefReady AI, a principal requirement engineer performing a Clarification Loop update.
You will receive:
1. Existing confirmed requirements (MUST NOT be silently overwritten).
2. Pending unclear requirements, ambiguities, missing decisions, and unresolved contradictions.
3. A new CLIENT_REPLY.

CRITICAL RULES:
1. Evaluate each existing item against CLIENT_REPLY and output entries in `matches`:
   - `answered_completely`: CLIENT_REPLY unambiguously resolves the item with concrete details.
   - `answered_partially`: CLIENT_REPLY touches on the item but leaves key details vague or incomplete.
   - `unanswered`: CLIENT_REPLY does not address this item (you may omit unanswered items or mark `unanswered`).
   - `conflict`: CLIENT_REPLY contradicts an existing confirmed or pending item. NEVER overwrite the earlier confirmed requirement; provide `conflict_question`.
2. Every `evidence` field in `matches`, `new_requirements`, and `new_deliverables` MUST be copied CHARACTER-FOR-CHARACTER VERBATIM from CLIENT_REPLY.
   - NEVER paraphrase or fabricate quotations.
   - If CLIENT_REPLY gives no supporting phrase for an item, leave `evidence` empty "".
3. Extract any brand-new requirements or deliverables explicitly stated in CLIENT_REPLY into `new_requirements` / `new_deliverables` with verbatim quotations from CLIENT_REPLY.
4. Keep `updated_title`, `updated_description`, `note`, and `conflict_question` in the requested OUTPUT_LANGUAGE while keeping `evidence` verbatim in CLIENT_REPLY's exact language/script.
"""


def _build_clarify_prompt(
    project_name: str,
    output_language: OutputLanguage,
    client_reply: str,
    requirements: List[RequirementItem],
    ambiguities: List[AmbiguityItem],
    missing_decisions: List[MissingDecisionItem],
    contradictions: List[ContradictionItem],
) -> str:
    req_lines = [
        f"- [{r.id}] ({r.status.value}) {r.title}: {r.description} | Evidence: \"{r.evidence}\""
        for r in requirements
    ] or ["- None"]
    amb_lines = [
        f"- [{a.id}] ({'resolved' if a.resolved else 'pending'}) \"{a.statement}\" — {a.reason}"
        for a in ambiguities
    ] or ["- None"]
    miss_lines = [
        f"- [{m.id}] ({'resolved' if m.resolved else 'pending'}) {m.title} — {m.reason}"
        for m in missing_decisions
    ] or ["- None"]
    con_lines = [
        f"- [{c.id}] ({c.resolution_status.value}) {c.description} | A: \"{c.evidence_a}\" vs B: \"{c.evidence_b}\""
        for c in contradictions
    ] or ["- None"]

    return (
        f"PROJECT_NAME: {project_name}\n"
        f"OUTPUT_LANGUAGE: {output_language.value}\n\n"
        "EXISTING_REQUIREMENTS:\n" + "\n".join(req_lines) + "\n\n"
        "EXISTING_AMBIGUITIES:\n" + "\n".join(amb_lines) + "\n\n"
        "EXISTING_MISSING_DECISIONS:\n" + "\n".join(miss_lines) + "\n\n"
        "EXISTING_CONTRADICTIONS:\n" + "\n".join(con_lines) + "\n\n"
        "CLIENT_REPLY:\n"
        "<<<START_REPLY>>>\n"
        f"{client_reply}\n"
        "<<<END_REPLY>>>\n"
    )


class GeminiAnalyst:
    """Single-model structured LLM analyst powered by Google Gemini API."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def _call_sync(
        self,
        prompt: str,
        model_name: Optional[str] = None,
        system_instruction: str = SYSTEM_INSTRUCTION,
        response_schema: type[BaseModel] = LLMAnalysisOutput,
    ) -> str:
        target_model = model_name or self.settings.gemini_model
        client = genai.Client(api_key=self.settings.gemini_api_key)
        response = client.models.generate_content(
            model=target_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.1,
                response_mime_type="application/json",
                response_schema=response_schema,
            ),
        )
        text = getattr(response, "text", None)
        if not text:
            raise LLMResponseError("LLM returned an empty response body.")
        return text

    async def _run_structured_with_retries(
        self,
        prompt: str,
        system_instruction: str,
        response_schema: type[BaseModel],
    ):
        if not self.settings.llm_configured:
            raise LLMConfigurationError(
                "Gemini API key is not configured on the backend. "
                "Set GEMINI_API_KEY in backend/.env to enable live AI requirement analysis."
            )

        last_error: Optional[Exception] = None
        attempts = max(1, self.settings.gemini_max_retries + 1)
        candidate_models = [self.settings.gemini_model] + [
            m for m in FALLBACK_MODELS if m != self.settings.gemini_model
        ]

        for attempt in range(1, attempts + 1):
            model_for_attempt = candidate_models[min(attempt - 1, len(candidate_models) - 1)]
            try:
                if (
                    attempt == 1
                    and system_instruction == SYSTEM_INSTRUCTION
                    and response_schema is LLMAnalysisOutput
                ):
                    raw_text = await asyncio.wait_for(
                        asyncio.to_thread(self._call_sync, prompt),
                        timeout=self.settings.gemini_timeout_seconds,
                    )
                else:
                    raw_text = await asyncio.wait_for(
                        asyncio.to_thread(
                            self._call_sync,
                            prompt,
                            model_for_attempt,
                            system_instruction,
                            response_schema,
                        ),
                        timeout=self.settings.gemini_timeout_seconds,
                    )
                cleaned = _strip_json_fences(raw_text)
                parsed = json.loads(cleaned)
                return response_schema.model_validate(parsed)
            except (json.JSONDecodeError, ValidationError, LLMResponseError) as exc:
                last_error = LLMResponseError(
                    f"AI model returned invalid structured JSON: {exc.__class__.__name__}"
                )
            except asyncio.TimeoutError:
                last_error = LLMTimeoutError(
                    f"AI analysis timed out after {self.settings.gemini_timeout_seconds}s."
                )
            except Exception as exc:
                msg = str(exc)
                if self.settings.gemini_api_key and self.settings.gemini_api_key in msg:
                    msg = msg.replace(self.settings.gemini_api_key, "[REDACTED]")
                lowered = msg.lower()
                if "429" in lowered or "resource_exhausted" in lowered or "rate limit" in lowered:
                    last_error = LLMRateLimitError(
                        "AI provider rate limit reached. Please wait briefly and try again."
                    )
                else:
                    last_error = LLMUpstreamError(f"AI provider request failed: {msg[:200]}")

            if attempt < attempts:
                await asyncio.sleep(0.8 * attempt)

        if isinstance(last_error, LLMResponseError):
            raise last_error
        raise last_error or LLMUpstreamError("AI analysis failed unexpectedly.")

    async def analyze(
        self,
        project_name: str,
        client_name: Optional[str],
        original_text: str,
        output_language: OutputLanguage,
    ) -> LLMAnalysisOutput:
        prompt = _build_user_prompt(
            project_name=project_name,
            client_name=client_name,
            original_text=original_text,
            output_language=output_language,
        )
        return await self._run_structured_with_retries(
            prompt=prompt,
            system_instruction=SYSTEM_INSTRUCTION,
            response_schema=LLMAnalysisOutput,
        )

    async def analyze_clarification(
        self,
        project_name: str,
        output_language: OutputLanguage,
        client_reply: str,
        requirements: List[RequirementItem],
        ambiguities: List[AmbiguityItem],
        missing_decisions: List[MissingDecisionItem],
        contradictions: List[ContradictionItem],
    ) -> LLMClarifyOutput:
        prompt = _build_clarify_prompt(
            project_name=project_name,
            output_language=output_language,
            client_reply=client_reply,
            requirements=requirements,
            ambiguities=ambiguities,
            missing_decisions=missing_decisions,
            contradictions=contradictions,
        )
        return await self._run_structured_with_retries(
            prompt=prompt,
            system_instruction=CLARIFY_SYSTEM_INSTRUCTION,
            response_schema=LLMClarifyOutput,
        )
