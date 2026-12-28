import type {
  CatalogResponse,
  CheckRequest,
  CheckResponse,
  DiagnoseRequest,
  DiagnoseResponse,
  ErrorEnvelope,
  EvaluateRequest,
  EvaluateResponse,
  HealthResponse,
  QuestionRequest,
  QuestionResponse,
  StartSessionRequest,
  StartSessionResponse,
  TeachRequest,
  TeachResponse,
} from '../types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly detail: string;

  constructor(status: number, envelope: ErrorEnvelope) {
    super(envelope.detail);
    this.name = 'ApiError';
    this.status = status;
    this.code = envelope.code;
    this.retryable = envelope.retryable;
    this.detail = envelope.detail;
  }
}

function isErrorEnvelope(value: unknown): value is Partial<ErrorEnvelope> {
  return typeof value === 'object' && value !== null && 'detail' in value;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });
  } catch {
    throw new ApiError(0, {
      detail:
        'Could not reach the LearnGraph server. Check your connection and try again.',
      code: 'NETWORK_ERROR',
      retryable: true,
    });
  }

  const contentType = response.headers.get('content-type') ?? '';
  let payload: unknown = null;

  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  } else {
    try {
      const text = await response.text();
      if (text) payload = { detail: text };
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (isErrorEnvelope(payload) && typeof payload.detail === 'string') {
      throw new ApiError(response.status, {
        detail: payload.detail,
        code: typeof payload.code === 'string' ? payload.code : `HTTP_${response.status}`,
        retryable:
          typeof payload.retryable === 'boolean'
            ? payload.retryable
            : response.status >= 500 || response.status === 429,
      });
    }

    throw new ApiError(response.status, {
      detail: `Server returned an unexpected error (${response.status}).`,
      code: `HTTP_${response.status}`,
      retryable: response.status >= 500 || response.status === 429,
    });
  }

  return payload as T;
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/health', { method: 'GET' });
}

export function getCatalog(): Promise<CatalogResponse> {
  return request<CatalogResponse>('/api/catalog', { method: 'GET' });
}

export function startSession(body: StartSessionRequest): Promise<StartSessionResponse> {
  return request<StartSessionResponse>('/api/session', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function diagnoseSubmission(body: DiagnoseRequest): Promise<DiagnoseResponse> {
  return request<DiagnoseResponse>('/api/diagnose', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function submitCheckAnswers(body: CheckRequest): Promise<CheckResponse> {
  return request<CheckResponse>('/api/check', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function requestLesson(body: TeachRequest): Promise<TeachResponse> {
  return request<TeachResponse>('/api/teach', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function requestQuestion(body: QuestionRequest): Promise<QuestionResponse> {
  return request<QuestionResponse>('/api/question', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function evaluateAnswer(body: EvaluateRequest): Promise<EvaluateResponse> {
  return request<EvaluateResponse>('/api/evaluate', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
