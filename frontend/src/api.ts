export const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

export function getToken() { return localStorage.getItem('devxp_token') || ''; }
export function setToken(token: string) { localStorage.setItem('devxp_token', token); }
export function clearSession() { localStorage.removeItem('devxp_token'); localStorage.removeItem('devxp_user'); localStorage.removeItem('devxp_pending_user'); }
export function getSavedUser(): any { try { return JSON.parse(localStorage.getItem('devxp_user') || 'null'); } catch { return null; } }
export function saveUser(user: any) { localStorage.setItem('devxp_user', JSON.stringify(user)); }

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${API_URL}${path}`, { ...options, headers, credentials: 'include' });
  const raw = await response.text();
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) {
    const detail = data?.detail || data?.message || `Request failed (${response.status})`;
    throw new Error(Array.isArray(detail) ? detail.map((e: any) => e.msg).join(', ') : String(detail));
  }
  return data as T;
}
