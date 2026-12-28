import { ApiEnvelope } from './types';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

let inMemoryCsrfToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export function setCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

async function ensureCsrfToken(): Promise<string | null> {
  const fromCookie = readCookie('csrfToken');
  if (fromCookie) {
    inMemoryCsrfToken = fromCookie;
    return fromCookie;
  }
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  try {
    const res = await fetch(`${API_URL}/auth/csrf-token`, { credentials: 'include' });
    if (res.ok) {
      const json = (await res.json()) as ApiEnvelope<{ csrfToken: string }>;
      inMemoryCsrfToken = json.data?.csrfToken || null;
      return inMemoryCsrfToken;
    }
  } catch {
    // ignore
  }
  return null;
}

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (res) => {
        if (res.ok) {
          const json = (await res.json()) as ApiEnvelope<{ csrfToken?: string }>;
          if (json.data?.csrfToken) inMemoryCsrfToken = json.data.csrfToken;
          return true;
        }
        return false;
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export class ApiError extends Error {
  status: number;
  errors?: Array<{ field?: string; message: string }>;
  constructor(message: string, status: number, errors?: Array<{ field?: string; message: string }>) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { retryOnAuth?: boolean } = {}
): Promise<ApiEnvelope<T>> {
  const { retryOnAuth = true, headers: customHeaders, ...rest } = options;
  const method = (rest.method || 'GET').toUpperCase();
  const isStateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  const headers = new Headers(customHeaders);
  if (rest.body && !(rest.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (isStateChanging) {
    const csrf = await ensureCsrfToken();
    if (csrf) headers.set('x-csrf-token', csrf);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    method,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retryOnAuth && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiFetch<T>(path, { ...options, retryOnAuth: false });
    }
  }

  const json = (await res.json().catch(() => ({
    success: false,
    message: 'Unexpected server response',
  }))) as ApiEnvelope<T>;

  if (!res.ok || !json.success) {
    throw new ApiError(json.message || 'Request failed', res.status, json.errors);
  }

  return json;
}
