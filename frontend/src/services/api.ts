import type {
  AuthResponse,
  ChatMessage,
  ChatSession,
  ComparisonResult,
  DashboardOverview,
  LiteratureReviewResult,
  Paper,
  PptTemplateStyle,
  PresentationDeck,
  ReportRecord,
  ReportType,
  ResearchGapResult,
  StructuredSummary,
  SummaryType,
  User,
} from '../types';
import { auth as firebaseAuth } from './firebase';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8000';

const TOKEN_KEY = 'literamind_access_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function getAuthToken(): Promise<string | null> {
  if (firebaseAuth?.currentUser) {
    try {
      return await firebaseAuth.currentUser.getIdToken();
    } catch {
      return getStoredToken();
    }
  }
  return getStoredToken();
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  isFormData = false
): Promise<T> {
  const token = await getAuthToken();
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      `Cannot connect to backend API (${API_BASE_URL}). Verify the backend is awake and CORS allows ${window.location.origin}.`,
      0
    );
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data?.detail === 'string') {
        message = data.detail;
      } else if (data?.message) {
        message = data.message;
      }
    } catch {
      // keep fallback message
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export const api = {
  // Authentication
  register: (payload: { email: string; password: string; full_name: string }) =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  forgotPassword: (email: string) =>
    request<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  me: () => request<User>('/auth/me'),

  // Dashboard
  getDashboardOverview: () => request<DashboardOverview>('/dashboard/overview'),

  // Papers
  uploadPapers: (files: File[], projectName?: string) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    if (projectName?.trim()) {
      formData.append('project_name', projectName.trim());
    }
    return request<{ papers: Paper[]; failed: { filename: string; reason: string }[] }>(
      '/papers/upload',
      {
        method: 'POST',
        body: formData,
      },
      true
    );
  },

  listPapers: (params?: { search?: string; year?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.year && params.year !== 'all') query.set('year', params.year);
    if (params?.status && params.status !== 'all') query.set('status', params.status);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return request<Paper[]>(`/papers${suffix}`);
  },

  getPaper: (paperId: string) => request<Paper>(`/papers/${paperId}`),

  deletePaper: (paperId: string) =>
    request<{ deleted: boolean; id: string }>(`/papers/${paperId}`, {
      method: 'DELETE',
    }),

  // Chat sessions & AI chat
  listChatSessions: () => request<ChatSession[]>('/ai/chat/sessions'),

  deleteChatSession: (sessionId: string) =>
    request<{ deleted: boolean }>(`/ai/chat/sessions/${sessionId}`, {
      method: 'DELETE',
    }),

  chat: (payload: {
    question: string;
    paper_ids: string[];
    session_id?: string | null;
  }) =>
    request<{ session_id: string; message: ChatMessage }>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  chatStream: async (
    payload: {
      question: string;
      paper_ids: string[];
      session_id?: string | null;
    },
    onEvent: (event: {
      type: 'token' | 'citations' | 'done' | 'error';
      delta?: string;
      session_id?: string;
      message?: ChatMessage;
      detail?: string;
    }) => void
  ) => {
    const token = await getAuthToken();
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const response = await fetch(`${API_BASE_URL}/ai/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok || !response.body) {
      let msg = `Chat stream failed (${response.status})`;
      try {
        const err = await response.json();
        if (err?.detail) msg = err.detail;
      } catch {
        // ignore
      }
      throw new ApiError(msg, response.status);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const parsed = JSON.parse(jsonStr);
          onEvent(parsed);
        } catch {
          // ignore malformed SSE chunk
        }
      }
    }
  },

  // Summarizer
  summarizePaper: (payload: { paper_id: string; summary_type: SummaryType }) =>
    request<StructuredSummary>('/ai/summarize', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Comparison
  comparePapers: (payload: { paper_ids: string[] }) =>
    request<ComparisonResult>('/ai/compare', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Literature review
  generateLiteratureReview: (payload: { paper_ids: string[]; topic?: string }) =>
    request<LiteratureReviewResult>('/ai/literature-review', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Research gaps
  analyzeResearchGaps: (payload: { paper_ids: string[] }) =>
    request<ResearchGapResult>('/ai/research-gap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Reports
  generateReport: (payload: {
    title: string;
    report_type: ReportType;
    paper_ids: string[];
    content: unknown;
  }) =>
    request<ReportRecord>('/reports/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listReports: () => request<ReportRecord[]>('/reports'),

  downloadReport: async (reportId: string, filename = 'LiteraMind-Report.pdf') => {
    const token = await getAuthToken();
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const response = await fetch(`${API_BASE_URL}/reports/${reportId}/download`, {
      headers,
    });
    if (!response.ok) {
      throw new ApiError('Failed to download PDF report', response.status);
    }
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export async function generatePresentationDeck(payload: {
  paperIds: string[];
  templateStyle: PptTemplateStyle;
  subtitle: string;
  institution: string;
  department: string;
  presenters: string;
  projectGuide: string;
  customTitle?: string;
  templateFile?: File | null;
}): Promise<PresentationDeck> {
  const formData = new FormData();
  formData.append('paper_ids', JSON.stringify(payload.paperIds));
  formData.append('template_style', payload.templateStyle);
  formData.append('subtitle', payload.subtitle);
  formData.append('institution', payload.institution);
  formData.append('department', payload.department);
  formData.append('presenters', payload.presenters);
  formData.append('project_guide', payload.projectGuide);
  if (payload.customTitle?.trim()) {
    formData.append('custom_title', payload.customTitle.trim());
  }
  if (payload.templateFile) {
    formData.append('template_file', payload.templateFile);
  }
  return request<PresentationDeck>(
    '/ai/presentations/generate',
    {
      method: 'POST',
      body: formData,
    },
    true
  );
}

export async function downloadPresentationPptx(deckId: string, filename = 'LiteraMind-Presentation.pptx') {
  const token = await getAuthToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}/ai/presentations/${deckId}/download`, {
    headers,
  });
  if (!response.ok) {
    throw new ApiError('Failed to download PPTX file', response.status);
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.pptx') ? filename : `${filename}.pptx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
