export type RequirementCategory =
  | 'functional'
  | 'non_functional'
  | 'technical'
  | 'constraint'
  | 'deadline'
  | 'responsibility'
  | 'objective'
  | 'deliverable'
  | 'feature';

export type RequirementStatus = 'confirmed' | 'unclear' | 'missing';

export type PriorityLevel = 'high' | 'medium' | 'low';

export type ResolutionStatus = 'unresolved' | 'resolved';

export type OutputLanguage = 'English' | 'Kannada' | 'Telugu' | 'Hindi';

export interface AnalyzeRequestPayload {
  project_name: string;
  client_name?: string;
  raw_request: string;
  output_language: OutputLanguage;
}

export interface RequirementItem {
  id: string;
  title: string;
  description: string;
  category: RequirementCategory;
  status: RequirementStatus;
  evidence: string;
  evidence_verified: boolean;
  verification_note?: string | null;
  match_type: string;
  priority: PriorityLevel;
}

export interface AmbiguityItem {
  id: string;
  statement: string;
  reason: string;
  evidence: string;
  evidence_verified: boolean;
  question: string;
}

export interface MissingDecisionItem {
  id: string;
  title: string;
  reason: string;
  priority: PriorityLevel;
  suggested_question: string;
}

export interface ContradictionItem {
  id: string;
  description: string;
  evidence_a: string;
  evidence_b: string;
  evidence_a_verified: boolean;
  evidence_b_verified: boolean;
  resolution_status: ResolutionStatus;
  question: string;
}

export interface DeliverableItem {
  id: string;
  title: string;
  description: string;
  evidence: string;
  evidence_verified: boolean;
  completed: boolean;
}

export interface ClarificationQuestion {
  id: string;
  question: string;
  reason: string;
  related_requirement: string;
  priority: PriorityLevel;
}

export interface ProjectBrief {
  project_overview: string;
  project_objectives: string[];
  confirmed_scope: string[];
  functional_requirements: string[];
  non_functional_requirements: string[];
  deliverables: string[];
  technical_constraints: string[];
  timeline: string;
  responsibilities: string[];
  unresolved_decisions: string[];
  acceptance_criteria: string[];
}

export interface AnalysisSummary {
  total_requirements: number;
  confirmed_count: number;
  unclear_count: number;
  missing_count: number;
  ambiguity_count: number;
  contradiction_count: number;
  verified_evidence_count: number;
  unverified_evidence_count: number;
}

export interface IntakeMetadata {
  original_text: string;
  normalized_text: string;
  detected_language: string;
  output_language: OutputLanguage;
  word_count: number;
  char_count: number;
  multilingual_notice?: string | null;
}

export interface AnalyzeResponse {
  analysis_id: string;
  project_name: string;
  client_name?: string | null;
  analyzed_at: string;
  model_used: string;
  intake: IntakeMetadata;
  summary: AnalysisSummary;
  requirements: RequirementItem[];
  ambiguities: AmbiguityItem[];
  missing_decisions: MissingDecisionItem[];
  contradictions: ContradictionItem[];
  deliverables: DeliverableItem[];
  questions: ClarificationQuestion[];
  brief: ProjectBrief;
}

export interface HealthResponse {
  status: string;
  version: string;
  environment: string;
  llm_provider: string;
  llm_model: string;
  llm_configured: boolean;
}

export interface PublicConfigResponse {
  app_name: string;
  version: string;
  supported_languages: OutputLanguage[];
  max_request_chars: number;
  min_request_chars: number;
  llm_provider: string;
  llm_model: string;
  llm_configured: boolean;
  pdf_export_enabled: boolean;
  voice_input_supported_note: string;
}

export interface EvidenceCheckInput {
  id: string;
  title?: string;
  evidence: string;
  status: RequirementStatus;
}

export interface EvidenceCheckResult {
  id: string;
  evidence: string;
  original_status: RequirementStatus;
  resulting_status: RequirementStatus;
  evidence_verified: boolean;
  match_type: string;
  start_index?: number | null;
  end_index?: number | null;
  verification_note: string;
}

export interface VerifyEvidenceResponse {
  total_checked: number;
  verified_count: number;
  rejected_count: number;
  results: EvidenceCheckResult[];
}
