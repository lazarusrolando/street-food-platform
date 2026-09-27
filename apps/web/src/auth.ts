const API = (import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1").replace(/\/$/, "");
const SESSION_KEY = "namma-saapadu-session";

export type AuthUser = { id: string; email: string | null; display_name: string; preferred_language: string; platform_role: string };
export type TokenPair = { access_token: string; token_type: string; expires_in: number; refresh_token: string; refresh_expires_in: number };
export type AuthSession = { user: AuthUser; tokens: TokenPair };

export function getSession(): AuthSession | null {
  try {
    const value = sessionStorage.getItem(SESSION_KEY);
    return value ? JSON.parse(value) as AuthSession : null;
  } catch { return null; }
}

export function saveSession(session: AuthSession) { sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
export function clearSession() { sessionStorage.removeItem(SESSION_KEY); }

export async function authenticatedFetch(path: string, init: RequestInit = {}) {
  const session = getSession();
  if (!session) return fetch(`${API}${path}`, init);
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${session.tokens.access_token}`);
  let response = await fetch(`${API}${path}`, { ...init, headers });
  if (response.status !== 401 || !session.tokens.refresh_token) return response;
  const refreshed = await fetch(`${API}/auth/refresh`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.tokens.refresh_token }),
  });
  if (!refreshed.ok) { clearSession(); return response; }
  const tokens = await refreshed.json() as TokenPair;
  saveSession({ ...session, tokens });
  const retryHeaders = new Headers(init.headers);
  retryHeaders.set("Authorization", `Bearer ${tokens.access_token}`);
  response = await fetch(`${API}${path}`, { ...init, headers: retryHeaders });
  return response;
}

export async function signOut() {
  const session = getSession();
  clearSession();
  if (!session?.tokens.refresh_token) return;
  try {
    await fetch(`${API}/auth/logout`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: session.tokens.refresh_token }),
    });
  } catch { /* Local sign-out remains effective when offline. */ }
}
