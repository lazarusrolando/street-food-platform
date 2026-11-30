import axios from "axios";

const hostname = typeof window === "undefined" ? "localhost" : window.location.hostname || "localhost";
const apiBaseUrl = import.meta.env.VITE_API_URL || `http://${hostname}:8000/api/v1`;
export const api = axios.create({ baseURL: apiBaseUrl, timeout: 15_000 });
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("admin_access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
let refreshing: Promise<string | null> | null = null;
api.interceptors.response.use((response) => response, async (error) => {
  const original = error.config;
  if (error.response?.status !== 401 || !original || original._retry || /\/auth\/(login|register|refresh|logout)/.test(original.url || "")) throw error;
  original._retry = true;
  refreshing ??= (async () => {
    const refreshToken = sessionStorage.getItem("admin_refresh_token");
    if (!refreshToken) return null;
    try {
      const { data } = await axios.post(`${api.defaults.baseURL}/auth/refresh`, { refresh_token: refreshToken });
      sessionStorage.setItem("admin_access_token", data.access_token);
      sessionStorage.setItem("admin_refresh_token", data.refresh_token);
      return data.access_token as string;
    } catch { return null; }
  })();
  const token = await refreshing;
  refreshing = null;
  if (!token) {
    sessionStorage.removeItem("admin_access_token"); sessionStorage.removeItem("admin_refresh_token");
    window.dispatchEvent(new Event("admin-session-expired"));
    throw error;
  }
  original.headers.Authorization = `Bearer ${token}`;
  return api(original);
});
export const message = (error: unknown) => axios.isAxiosError(error)
  ? error.response?.data?.detail?.message || "Request failed. Check the API and try again."
  : "Something went wrong.";

export type Report = { id: string; reporter_name: string; target_type: string; target_id: string; reason: string; details?: string; status: string; created_at: string };
export type Vendor = { id: string; name: string; vendor_type: string; verification_level: string; is_active: boolean; status: string; created_at: string };
export type User = { id: string; email?: string; phone_number?: string; display_name: string; platform_role: string; is_active: boolean; created_at: string };
