from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field, field_validator


class RequirementCategory(str, Enum):
    FUNCTIONAL = "functional"
    NON_FUNCTIONAL = "non_functional"
    TECHNICAL = "technical"
    CONSTRAINT = "constraint"
    DEADLINE = "deadline"
    RESPONSIBILITY = "responsibility"
    OBJECTIVE = "objective"
    DELIVERABLE = "deliverable"
    FEATURE = "feature"


class RequirementStatus(str, Enum):
    CONFIRMED = "confirmed"
    UNCLEAR = "unclear"
    MISSING = "missing"


class PriorityLevel(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class ResolutionStatus(str, Enum):
    UNRESOLVED = "unresolved"
    RESOLVED = "resolved"


class OutputLanguage(str, Enum):
    ENGLISH = "English"
    KANNADA = "Kannada"
    TELUGU = "Telugu"
    HINDI = "Hindi"


class AnalyzeRequest(BaseModel):
    project_name: str = Field(..., min_length=1, max_length=150)
    client_name: Optional[str] = Field(default=None, max_length=150)
    raw_request: str = Field(..., min_length=1, max_length=25000)
    output_language: OutputLanguage = Field(default=OutputLanguage.ENGLISH)

    @field_validator("project_name")
    @classmethod
    def validate_project_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Project name cannot be empty.")
        return cleaned

    @field_validator("client_name")
    @classmethod
    def validate_client_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    @field_validator("raw_request")
    @classmethod
    def validate_raw_request(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Client request text cannot be empty.")
        if len(v.strip()) < 5:
            raise ValueError("Client request is too short to analyse. Please provide at least 5 characters.")
        return v


class RequirementItem(BaseModel):
    id: str
    title: str
    description: str
    category: RequirementCategory = RequirementCategory.FUNCTIONAL
    status: RequirementStatus = RequirementStatus.UNCLEAR
    evidence: str = ""
    evidence_verified: bool = False
    verification_note: Optional[str] = None
    match_type: str = "none"
    priority: PriorityLevel = PriorityLevel.MEDIUM


class AmbiguityItem(BaseModel):
    id: str
    statement: str
    reason: str
    evidence: str = ""
    evidence_verified: bool = False
    question: str
    resolved: bool = False
    resolution_evidence: Optional[str] = None


class MissingDecisionItem(BaseModel):
    id: str
    title: str
    reason: str
    priority: PriorityLevel = PriorityLevel.MEDIUM
    suggested_question: str
    resolved: bool = False
    resolution_evidence: Optional[str] = None


class ContradictionItem(BaseModel):
    id: str
    description: str
    evidence_a: str
    evidence_b: str
    evidence_a_verified: bool = False
    evidence_b_verified: bool = False
    resolution_status: ResolutionStatus = ResolutionStatus.UNRESOLVED
    question: str


class DeliverableItem(BaseModel):
    id: str
    title: str
    description: str
    evidence: str = ""
    evidence_verified: bool = False
    completed: bool = False


class ClarificationQuestion(BaseModel):
    id: str
    question: str
    reason: str
    related_requirement: str
    priority: PriorityLevel = PriorityLevel.MEDIUM


class ProjectBrief(BaseModel):
    project_overview: str
    project_objectives: List[str] = Field(default_factory=list)
    confirmed_scope: List[str] = Field(default_factory=list)
    functional_requirements: List[str] = Field(default_factory=list)
    non_functional_requirements: List[str] = Field(default_factory=list)
    deliverables: List[str] = Field(default_factory=list)
    technical_constraints: List[str] = Field(default_factory=list)
    timeline: str = "To be confirmed"
    responsibilities: List[str] = Field(default_factory=list)
    unresolved_decisions: List[str] = Field(default_factory=list)
    acceptance_criteria: List[str] = Field(default_factory=list)


class AnalysisSummary(BaseModel):
    total_requirements: int
    confirmed_count: int
    unclear_count: int
    missing_count: int
    ambiguity_count: int
    contradiction_count: int
    verified_evidence_count: int
    unverified_evidence_count: int


class IntakeMetadata(BaseModel):
    original_text: str
    normalized_text: str
    detected_language: str
    output_language: OutputLanguage
    word_count: int
    char_count: int
    multilingual_notice: Optional[str] = None


class ReplyMatchOutcome(str, Enum):
    ANSWERED_COMPLETELY = "answered_completely"
    ANSWERED_PARTIALLY = "answered_partially"
    UNANSWERED = "unanswered"
    CONFLICT = "conflict"
    NEW_REQUIREMENT = "new_requirement"


class ChangeLogEntry(BaseModel):
    id: str
    timestamp: str
    target_id: str
    target_type: str
    previous_title: str
    updated_title: str
    previous_status: str
    new_status: str
    match_outcome: ReplyMatchOutcome
    evidence: str = ""
    evidence_verified: bool = False
    note: str = ""


class AnalyzeResponse(BaseModel):
    analysis_id: str
    project_name: str
    client_name: Optional[str] = None
    analyzed_at: str
    model_used: str
    intake: IntakeMetadata
    summary: AnalysisSummary
    requirements: List[RequirementItem]
    ambiguities: List[AmbiguityItem]
    missing_decisions: List[MissingDecisionItem]
    contradictions: List[ContradictionItem]
    deliverables: List[DeliverableItem]
    questions: List[ClarificationQuestion]
    brief: ProjectBrief
    change_log: List[ChangeLogEntry] = Field(default_factory=list)
    reply_history: List[str] = Field(default_factory=list)


class ClarifyRequest(BaseModel):
    project_name: str = Field(..., min_length=1, max_length=150)
    client_name: Optional[str] = Field(default=None, max_length=150)
    original_text: str = Field(..., min_length=1, max_length=25000)
    output_language: OutputLanguage = Field(default=OutputLanguage.ENGLISH)
    client_reply: str = Field(..., min_length=1, max_length=25000)
    requirements: List[RequirementItem] = Field(default_factory=list)
    ambiguities: List[AmbiguityItem] = Field(default_factory=list)
    missing_decisions: List[MissingDecisionItem] = Field(default_factory=list)
    contradictions: List[ContradictionItem] = Field(default_factory=list)
    deliverables: List[DeliverableItem] = Field(default_factory=list)
    change_log: List[ChangeLogEntry] = Field(default_factory=list)
    reply_history: List[str] = Field(default_factory=list)

    @field_validator("client_reply")
    @classmethod
    def validate_client_reply(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Client reply cannot be empty.")
        if len(v.strip()) < 3:
            raise ValueError("Client reply is too short to analyse.")
        return v


class ClarifyResponse(BaseModel):
    reply_text: str
    clarified_at: str
    model_used: str
    summary: AnalysisSummary
    requirements: List[RequirementItem]
    ambiguities: List[AmbiguityItem]
    missing_decisions: List[MissingDecisionItem]
    contradictions: List[ContradictionItem]
    deliverables: List[DeliverableItem]
    questions: List[ClarificationQuestion]
    brief: ProjectBrief
    new_changes: List[ChangeLogEntry]
    change_log: List[ChangeLogEntry]
    reply_history: List[str]


class EvidenceCheckInput(BaseModel):
    id: str
    title: Optional[str] = None
    evidence: str = ""
    status: RequirementStatus = RequirementStatus.CONFIRMED


class VerifyEvidenceRequest(BaseModel):
    original_text: str = Field(..., min_length=1, max_length=25000)
    items: List[EvidenceCheckInput] = Field(..., min_length=1, max_length=200)


class EvidenceCheckResult(BaseModel):
    id: str
    evidence: str
    original_status: RequirementStatus
    resulting_status: RequirementStatus
    evidence_verified: bool
    match_type: str
    start_index: Optional[int] = None
    end_index: Optional[int] = None
    verification_note: str


class VerifyEvidenceResponse(BaseModel):
    total_checked: int
    verified_count: int
    rejected_count: int
    results: List[EvidenceCheckResult]


class GenerateBriefRequest(BaseModel):
    project_name: str = Field(..., min_length=1, max_length=150)
    client_name: Optional[str] = Field(default=None, max_length=150)
    output_language: OutputLanguage = OutputLanguage.ENGLISH
    requirements: List[RequirementItem] = Field(default_factory=list)
    ambiguities: List[AmbiguityItem] = Field(default_factory=list)
    missing_decisions: List[MissingDecisionItem] = Field(default_factory=list)
    contradictions: List[ContradictionItem] = Field(default_factory=list)
    deliverables: List[DeliverableItem] = Field(default_factory=list)


class GenerateQuestionsRequest(BaseModel):
    output_language: OutputLanguage = OutputLanguage.ENGLISH
    requirements: List[RequirementItem] = Field(default_factory=list)
    ambiguities: List[AmbiguityItem] = Field(default_factory=list)
    missing_decisions: List[MissingDecisionItem] = Field(default_factory=list)
    contradictions: List[ContradictionItem] = Field(default_factory=list)


class GenerateQuestionsResponse(BaseModel):
    questions: List[ClarificationQuestion]


class ExportBriefRequest(BaseModel):
    project_name: str = Field(..., min_length=1, max_length=150)
    client_name: Optional[str] = Field(default=None, max_length=150)
    analyzed_at: Optional[str] = None
    brief: ProjectBrief
    deliverables: List[DeliverableItem] = Field(default_factory=list)
    questions: List[ClarificationQuestion] = Field(default_factory=list)


class MarkdownExportResponse(BaseModel):
    filename: str
    markdown: str


class HealthResponse(BaseModel):
    status: str
    version: str
    environment: str
    llm_provider: str
    llm_model: str
    llm_configured: bool


class PublicConfigResponse(BaseModel):
    app_name: str
    version: str
    supported_languages: List[OutputLanguage]
    max_request_chars: int
    min_request_chars: int
    llm_provider: str
    llm_model: str
    llm_configured: bool
    pdf_export_enabled: bool
    voice_input_supported_note: str
