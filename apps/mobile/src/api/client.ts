import axios from "axios";
import { useLanguage, type Key } from "../i18n";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";
import { Platform } from "react-native";

const configuredUrl = Constants.expoConfig?.extra?.apiBaseUrl as string | undefined;
const apiOverrideKey = "mobile_api_base_url";
class ConnectionError extends Error { constructor(readonly key: Key) { super(key); } }

function expoDevelopmentApiUrl(): string | null {
  if (!__DEV__) return null;
  const hostUri = (Constants.expoConfig as { hostUri?: string } | null)?.hostUri;
  if (!hostUri) return null;
  // Strip any Expo scheme (exp://, http://, https://) and tunnel @host suffix,
  // then take the host portion before the port.
  let host = hostUri
    .replace(/^.*@/, "")
    .replace(/^[a-zA-Z]+:\/\//, "")
    .split(":")[0];
  return `http://${host}:8000/api/v1`;
}

export function normalizeApiBaseUrl(value: string): string {
  let candidate = value.trim();
  if (!candidate) throw new ConnectionError("invalid_server");
  if (!/^https?:\/\//i.test(candidate)) candidate = `http://${candidate}`;
  let parsed: URL;
  try { parsed = new URL(candidate); }
  catch { throw new ConnectionError("invalid_server"); }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ConnectionError("invalid_server");
  }
  const path = parsed.pathname.replace(/\/+$/, "");
  if (path && path !== "/api/v1") throw new ConnectionError("invalid_server");
  return `${parsed.origin}/api/v1`;
}

// Prefer explicit EXPO_PUBLIC_API_URL (set to LAN IP) over auto-detection
const explicitUrl = process.env.EXPO_PUBLIC_API_URL;
const fallbackUrl = configuredUrl || "http://localhost:8000/api/v1";
const developmentUrl = explicitUrl || expoDevelopmentApiUrl() || fallbackUrl;

export const api = axios.create({
  baseURL: developmentUrl,
  timeout: 12_000,
});

export async function restoreApiBaseUrl(signal?: AbortSignal): Promise<string> {
  const detectedUrl = expoDevelopmentApiUrl();
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  try {
    const saved = await AsyncStorage.getItem(apiOverrideKey);
    if (signal?.aborted) return api.defaults.baseURL ?? fallbackUrl;
    const normalizedSaved = saved ? normalizeApiBaseUrl(saved) : null;
    // A saved value is entered explicitly in Connection settings and takes
    // precedence over build defaults and the Metro development host.
    api.defaults.baseURL = normalizeApiBaseUrl(normalizedSaved || explicit || detectedUrl || fallbackUrl);
  } catch {
    if (signal?.aborted) return api.defaults.baseURL ?? fallbackUrl;
    api.defaults.baseURL = normalizeApiBaseUrl(explicit || detectedUrl || fallbackUrl);
  }
  return api.defaults.baseURL;
}

export async function saveApiBaseUrl(value: string): Promise<string> {
  const baseUrl = normalizeApiBaseUrl(value);
  await AsyncStorage.setItem(apiOverrideKey, baseUrl);
  api.defaults.baseURL = baseUrl;
  return baseUrl;
}

export async function resetApiBaseUrl(): Promise<string> {
  await AsyncStorage.removeItem(apiOverrideKey);
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  api.defaults.baseURL = normalizeApiBaseUrl(explicit || expoDevelopmentApiUrl() || fallbackUrl);
  return api.defaults.baseURL;
}

export async function checkApiConnection(baseUrl: string = api.defaults.baseURL ?? fallbackUrl): Promise<string> {
  const normalized = normalizeApiBaseUrl(baseUrl);
  const origin = normalized.replace(/\/api\/v1$/, "");
  const response = await axios.get(`${origin}/ready`, { timeout: 6_000 });
  if (response.data?.status !== "ready") throw new ConnectionError("not_ready_server");
  return new URL(origin).host;
}

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<string | null> | null = null;
api.interceptors.response.use((response) => response, async (error) => {
  const original = error.config;
  if (error.response?.status !== 401 || !original || original._retry || original.signal?.aborted) throw error;
  original._retry = true;
  refreshing ??= (async () => {
    const refreshToken = await SecureStore.getItemAsync("refresh_token");
    if (!refreshToken) return null;
    try {
      const { data } = await axios.post(`${api.defaults.baseURL}/auth/refresh`, { refresh_token: refreshToken }, { timeout: 6000 });
      await SecureStore.setItemAsync("access_token", data.access_token);
      await SecureStore.setItemAsync("refresh_token", data.refresh_token);
      return data.access_token as string;
    } catch (reason) {
      // An unreachable server is not an invalid session.
      if (axios.isAxiosError(reason) && [400, 401, 403].includes(reason.response?.status ?? 0)) {
        const activeRefresh = await SecureStore.getItemAsync("refresh_token");
        if (activeRefresh === refreshToken) {
          await SecureStore.deleteItemAsync("access_token");
          await SecureStore.deleteItemAsync("refresh_token");
        }
      }
      return null;
    }
  })();
  const pending = refreshing;
  let token;
  try { token = await pending; }
  finally { if (refreshing === pending) refreshing = null; }
  if (!token || original.signal?.aborted) throw error;
  original.headers.Authorization = `Bearer ${token}`;
  return api(original);
});

export function errorMessage(error: unknown): string {
  const {language,t} = useLanguage.getState();
  if (error instanceof ConnectionError) return t(error.key,{example:"http://192.168.1.13:8000"});
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (!error.response) return t("api_unreachable");
    if (language === "en" && typeof detail === "string") return detail;
    if (language === "en" && typeof detail?.message === "string") return detail.message;
    if (error.response.status === 401) return t("check_credentials");
  }
  return t("request_failed");
}
