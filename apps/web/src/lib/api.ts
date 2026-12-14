export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? '/api/v1'
    : 'http://localhost:4000/api/v1');

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const STORAGE_KEY = 'ps_auth_session_v1';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    phone?: string | null;
    role: 'owner' | 'broker' | 'prospective_tenant' | 'active_tenant' | 'facility_manager' | 'admin';
  };
}

export function getStoredSession(): StoredSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session: StoredSession | null): void {
  if (typeof window === 'undefined') return;
  if (!session) {
    window.localStorage.removeItem(STORAGE_KEY);
  } else {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }
}

async function tryRefreshToken(session: StoredSession): Promise<StoredSession | null> {
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const next: StoredSession = {
      ...session,
      accessToken: json.data.accessToken,
      refreshToken: json.data.refreshToken,
    };
    setStoredSession(next);
    return next;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<T> {
  const { skipAuth, headers, ...rest } = options;
  const session = skipAuth ? null : getStoredSession();

  const buildHeaders = (token?: string) => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headers || {}),
  });

  let res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: buildHeaders(session?.accessToken),
  });

  if (res.status === 401 && session?.refreshToken && !skipAuth) {
    const refreshed = await tryRefreshToken(session);
    if (refreshed) {
      res = await fetch(`${API_BASE}${path}`, {
        ...rest,
        headers: buildHeaders(refreshed.accessToken),
      });
    } else {
      setStoredSession(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('ps:auth-expired'));
      }
    }
  } else if (res.status === 401 && !skipAuth && session) {
    setStoredSession(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ps:auth-expired'));
    }
  }

  const text = await res.text();
  let parsed: { success?: boolean; data?: T; error?: { code?: string; message?: string; details?: unknown } } = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiClientError(res.status, 'PARSE_ERROR', 'Unexpected server response');
  }

  if (!res.ok || parsed.success === false) {
    throw new ApiClientError(
      res.status,
      parsed.error?.code || 'REQUEST_FAILED',
      parsed.error?.message || `Request failed (${res.status})`,
      parsed.error?.details
    );
  }

  return parsed.data as T;
}

export async function apiFetchWithMeta<T, M = Record<string, unknown>>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {}
): Promise<{ data: T; meta?: M }> {
  const { skipAuth, headers, ...rest } = options;
  const session = skipAuth ? null : getStoredSession();

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      ...(headers || {}),
    },
  });

  const parsed = await res.json();
  if (!res.ok || parsed.success === false) {
    throw new ApiClientError(
      res.status,
      parsed.error?.code || 'REQUEST_FAILED',
      parsed.error?.message || 'Request failed'
    );
  }
  return { data: parsed.data as T, meta: parsed.meta as M };
}
