const API_BASE = String(import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'ntunhs_auth_token';

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getStoredToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; }
  catch { return ''; }
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

// All requests have a bounded lifetime. A caller can cancel obsolete read queries.
// Never automatically retry writes: a timed-out write might have reached the server.
export async function apiRequest(path, { anonymous = false, timeoutMs = 120000, signal, ...options } = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const token = anonymous ? '' : getStoredToken();
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body != null && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (anonymous) headers.delete('Authorization');
  else if (token) headers.set('Authorization', `Bearer ${token}`);

  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort(signal.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options, method, headers, signal: controller.signal,
      ...(anonymous ? { credentials: 'omit' } : {})
    });
    const data = await res.json().catch(() => null);
    if (controller.signal.aborted) throw controller.signal.reason;
    if (!res.ok) throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
    if (res.status === 204 || res.status === 205) return {};
    if (data === null) throw new ApiError('Invalid API response', res.status);
    return data;
  } catch (err) {
    if (timedOut) throw new ApiError(method === 'GET' ? 'Request timed out' : 'Write request timed out; verify its result before retrying');
    throw err;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
