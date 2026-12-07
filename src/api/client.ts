// In-memory session token store only (never localStorage or sessionStorage).
// HttpOnly pp_session cookie is also set by the backend for reload persistence.
let inMemorySessionToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setSessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

export function registerUnauthorizedHandler(fn: (() => void) | null): void {
  onUnauthorizedHandler = fn;
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'PetalAndPlan');
  if (inMemorySessionToken && !headers.has('X-App-Session')) {
    headers.set('X-App-Session', inMemorySessionToken);
  }
  if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(input, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  if (res.status === 401 && !input.startsWith('/api/auth/')) {
    inMemorySessionToken = null;
    onUnauthorizedHandler?.();
  }

  return res;
}

export async function apiJson<T>(input: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(input, init);
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}
