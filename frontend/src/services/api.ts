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
  LoginResponse,
  LogoutResponse,
  MissingDecisionItem,
  OutputLanguage,
  ProjectBrief,
  PublicConfigResponse,
  RequirementItem,
  SessionStatusResponse,
  VerifyEvidenceResponse,
} from '../types/analysis';

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const API_BASE = RAW_BASE.replace(/\/api$/, '');
const AUTH_TOKEN_KEY = 'briefready_auth_token';
let memoryAuthToken: string | null = null;

function getAuthToken(): string | null {
  try {
    return window.sessionStorage.getItem(AUTH_TOKEN_KEY) || memoryAuthToken;
  } catch {
    return memoryAuthToken;
  }
}

function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
  try {
    if (token) {
      window.sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted browsers
  }
}

export type ApiErrorCategory =
  | 'network'
  | 'timeout'
  | 'rate_limit'
  | 'validation'
  | 'unauthorized'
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

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function classifyHttpError(
  status: number,
  detail: string
): { category: ApiErrorCategory; message: string; retryable: boolean } {
  const lower = detail.toLowerCase();
  if (status === 401) {
    return {
      category: 'unauthorized',
      message: detail || 'Session expired or authentication required. Please log in.',
      retryable: false,
    };
  }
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

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  options?: { triggerUnauthorizedOn401?: boolean }
): Promise<T> {
  const trigger401 = options?.triggerUnauthorizedOn401 ?? true;
  let response: Response;
  const authToken = getAuthToken();
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BriefReady-UI',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(init?.headers || {}),
      },
    });
  } catch {
    throw new ApiError(
      `Unable to reach the BriefReady AI backend server (${API_BASE || 'local /api proxy'}). Ensure the backend is running and your connection is active.`,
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
    if (response.status === 401 && trigger401) {
      setAuthToken(null);
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }
    const classified = classifyHttpError(response.status, detail);
    throw new ApiError(classified.message, response.status, classified.category, classified.retryable);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(
      'Received an invalid response format from the BriefReady AI server.',
      response.status,
      'upstream',
      true
    );
  }
}

export const api = {
  getHealth: () => requestJson<HealthResponse>('/api/health', undefined, { triggerUnauthorizedOn401: false }),
  getConfig: () => requestJson<PublicConfigResponse>('/api/config', undefined, { triggerUnauthorizedOn401: false }),

  login: async (email: string, password: string): Promise<LoginResponse> => {
    const res = await requestJson<LoginResponse>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      { triggerUnauthorizedOn401: false }
    );
    if (!res?.authenticated || !res?.user?.email) {
      throw new ApiError(
        'Received an invalid authentication response from the server.',
        502,
        'upstream',
        true
      );
    }
    setAuthToken(res.access_token || null);
    return res;
  },

  logout: async () => {
    try {
      return await requestJson<LogoutResponse>(
        '/api/auth/logout',
        { method: 'POST' },
        { triggerUnauthorizedOn401: false }
      );
    } finally {
      setAuthToken(null);
    }
  },

  getSession: () =>
    requestJson<SessionStatusResponse>('/api/auth/me', undefined, {
      triggerUnauthorizedOn401: false,
    }),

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
    const authToken = getAuthToken();
    const response = await fetch(`${API_BASE}/api/export/pdf`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BriefReady-UI',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (response.status === 401) {
      setAuthToken(null);
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
      throw new ApiError('Session expired. Please log in again.', 401, 'unauthorized', false);
    }
    if (!response.ok) {
      throw new ApiError(`PDF export failed (${response.status}).`, response.status, 'unknown', true);
    }
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match ? match[1] : 'project-brief.pdf';
    return { blob: await response.blob(), filename };
  },
};
