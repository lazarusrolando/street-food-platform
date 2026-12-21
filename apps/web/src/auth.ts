import { API_BASE_URL } from "./apiBaseUrl";
const API = API_BASE_URL;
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

let sessionVersion = 0;
export function saveSession(session: AuthSession) {
  if (getSession()?.user.id !== session.user.id) sessionVersion++;
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}
export function clearSession() {
  sessionVersion++;
  sessionStorage.removeItem(SESSION_KEY);
}

let refreshing: { version: number; token: string; pending: Promise<AuthSession | null> } | null = null;

async function renew(prior: AuthSession, version: number): Promise<AuthSession | null> {
  const token = prior.tokens.refresh_token;
  const sameSession = () => sessionVersion === version && getSession()?.user.id === prior.user.id;
  const response = await fetch(`${API}/auth/refresh`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: token }),
  });
  if (!response.ok) {
    if (response.status === 401 && sameSession() && getSession()?.tokens.refresh_token === token) clearSession();
    return null;
  }
  const tokens = await response.json() as TokenPair;
  if (!sameSession()) {
    // A sign-out may overlap rotation. Revoke the replacement without restoring it.
    if (tokens.refresh_token) void revoke(tokens.refresh_token);
    return null;
  }
  const current = getSession();
  if (!current || current.tokens.refresh_token !== token) return current;
  const session = { ...current, tokens };
  saveSession(session);
  return session;
}

export async function authenticatedFetch(path: string, init: RequestInit = {}, retryUnauthorized = true) {
  const session = getSession();
  if (!session) return fetch(`${API}${path}`, init);
  const version = sessionVersion;
  const send = (access: string) => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${access}`);
    return fetch(`${API}${path}`, { ...init, headers });
  };
  const response = await send(session.tokens.access_token);
  if (!retryUnauthorized || response.status !== 401 || !session.tokens.refresh_token || init.signal?.aborted) return response;
  const current = getSession();
  if (sessionVersion !== version || current?.user.id !== session.user.id) return response;
  if (current.tokens.access_token !== session.tokens.access_token) return send(current.tokens.access_token);
  if (refreshing?.version !== version || refreshing.token !== current.tokens.refresh_token) {
    const pending = renew(current, version);
    refreshing = { version, token: current.tokens.refresh_token, pending };
    const clear = () => { if (refreshing?.pending === pending) refreshing = null; };
    void pending.then(clear, clear);
  }
  const updated = await refreshing.pending;
  if (!updated || sessionVersion !== version || getSession()?.user.id !== session.user.id || init.signal?.aborted) return response;
  return send(updated.tokens.access_token);
}

async function revoke(refreshToken: string) {
  try {
    await fetch(`${API}/auth/logout`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  } catch { /* Local sign-out remains effective when offline. */ }
}

export async function signOut() {
  const session = getSession();
  clearSession();
  if (session?.tokens.refresh_token) await revoke(session.tokens.refresh_token);
}
