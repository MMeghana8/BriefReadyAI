import type {
  AmbiguityItem,
  AnalyzeRequestPayload,
  AnalyzeResponse,
  ClarificationQuestion,
  ClarifyRequestPayload,
  ClarifyResponse,
  ContradictionItem,
  DeliverableItem,
  EvaluationReport,
  EvidenceCheckInput,
  HealthResponse,
  MissingDecisionItem,
  OutputLanguage,
  ProjectBrief,
  PublicConfigResponse,
  RequirementItem,
  VerifyEvidenceResponse,
} from '../types/analysis';

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const API_BASE = RAW_BASE.replace(/\/api$/, '');

export type ApiErrorCategory =
  | 'network'
  | 'timeout'
  | 'rate_limit'
  | 'validation'
  | 'configuration'
  | 'upstream'
  | 'unknown';

export class ApiError extends Error {
  status: number;
  category: ApiErrorCategory;
  retryable: boolean;

  constructor(
    message: string,
    status: number,
    category: ApiErrorCategory = 'unknown',
    retryable = false
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.category = category;
    this.retryable = retryable;
  }
}

function classifyHttpError(
  status: number,
  detail: string
): { category: ApiErrorCategory; message: string; retryable: boolean } {
  const lower = detail.toLowerCase();
  if (status === 422 || status === 400) {
    return { category: 'validation', message: detail, retryable: false };
  }
  if (status === 429) {
    return {
      category: 'rate_limit',
      message: detail || 'Too many requests. Please wait a few seconds before trying again.',
      retryable: true,
    };
  }
  if (status === 504) {
    return {
      category: 'timeout',
      message: detail || 'The AI request timed out. Your input is preserved — please retry.',
      retryable: true,
    };
  }
  if (status === 502) {
    return {
      category: 'upstream',
      message: detail || 'AI model returned an invalid structure. Please retry.',
      retryable: true,
    };
  }
  if (status === 503 && lower.includes('gemini_api_key')) {
    return { category: 'configuration', message: detail, retryable: false };
  }
  if (status === 503) {
    return {
      category: 'upstream',
      message: detail || 'AI service is temporarily busy. Your input is preserved — please retry.',
      retryable: true,
    };
  }
  return { category: 'unknown', message: detail, retryable: status >= 500 };
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
    });
  } catch {
    throw new ApiError(
      `Unable to reach the BriefReady AI backend server (${API_BASE || 'local /api proxy'}). Ensure the backend is running and your connection is active. Your input has been preserved.`,
      0,
      'network',
      true
    );
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    if (response.status === 404 && !API_BASE && typeof window !== 'undefined') {
      const host = window.location.hostname;
      if (host !== 'localhost' && host !== '127.0.0.1') {
        detail =
          'Backend API URL is not configured for this deployed frontend (404). Set VITE_API_BASE_URL and redeploy.';
      }
    }
    try {
      const errBody = await response.json();
      if (typeof errBody?.detail === 'string') {
        detail = errBody.detail;
      } else if (Array.isArray(errBody?.detail) && errBody.detail[0]?.msg) {
        detail = errBody.detail[0].msg;
      }
    } catch {
      // Keep default detail message
    }
    const classified = classifyHttpError(response.status, detail);
    throw new ApiError(classified.message, response.status, classified.category, classified.retryable);
  }

  return (await response.json()) as T;
}

export const api = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),
  getConfig: () => requestJson<PublicConfigResponse>('/api/config'),
  getEvaluationReport: () => requestJson<EvaluationReport>('/api/evaluation'),

  analyzeRequest: (payload: AnalyzeRequestPayload) =>
    requestJson<AnalyzeResponse>('/api/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  clarifyRequest: (payload: ClarifyRequestPayload) =>
    requestJson<ClarifyResponse>('/api/clarify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyEvidence: (originalText: string, items: EvidenceCheckInput[]) =>
    requestJson<VerifyEvidenceResponse>('/api/verify-evidence', {
      method: 'POST',
      body: JSON.stringify({ original_text: originalText, items }),
    }),

  generateBrief: (payload: {
    project_name: string;
    client_name?: string | null;
    output_language: OutputLanguage;
    requirements: RequirementItem[];
    ambiguities: AmbiguityItem[];
    missing_decisions: MissingDecisionItem[];
    contradictions: ContradictionItem[];
    deliverables: DeliverableItem[];
  }) =>
    requestJson<ProjectBrief>('/api/generate-brief', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateQuestions: (payload: {
    output_language: OutputLanguage;
    requirements: RequirementItem[];
    ambiguities: AmbiguityItem[];
    missing_decisions: MissingDecisionItem[];
    contradictions: ContradictionItem[];
  }) =>
    requestJson<{ questions: ClarificationQuestion[] }>('/api/generate-questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exportMarkdown: (payload: {
    project_name: string;
    client_name?: string | null;
    analyzed_at?: string;
    brief: ProjectBrief;
    deliverables: DeliverableItem[];
    questions: ClarificationQuestion[];
  }) =>
    requestJson<{ filename: string; markdown: string }>('/api/export/markdown', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  exportPdf: async (payload: {
    project_name: string;
    client_name?: string | null;
    analyzed_at?: string;
    brief: ProjectBrief;
    deliverables: DeliverableItem[];
    questions: ClarificationQuestion[];
  }): Promise<{ blob: Blob; filename: string }> => {
    const response = await fetch(`${API_BASE}/api/export/pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new ApiError(`PDF export failed (${response.status}).`, response.status, 'unknown', true);
    }
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : 'project-brief.pdf';
    return { blob: await response.blob(), filename };
  },
};
