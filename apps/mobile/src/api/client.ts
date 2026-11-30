import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";
import { Platform } from "react-native";

const configuredUrl = Constants.expoConfig?.extra?.apiBaseUrl as string | undefined;
const apiOverrideKey = "mobile_api_base_url";

function expoDevelopmentApiUrl(): string | null {
  if (!__DEV__) return null;
  const hostUri = (Constants.expoConfig as { hostUri?: string } | null)?.hostUri;
  if (!hostUri) return null;
  let host = hostUri.replace(/^.*@/, "").split(":")[0];
  return `http://${host}:8000/api/v1`;
}

export function normalizeApiBaseUrl(value: string): string {
  let candidate = value.trim();
  if (!candidate) throw new Error("Enter the computer's address, such as http://192.168.1.13:8000");
  if (!/^https?:\/\//i.test(candidate)) candidate = `http://${candidate}`;
  let parsed: URL;
  try { parsed = new URL(candidate); }
  catch { throw new Error("Enter a valid address, such as http://192.168.1.13:8000"); }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("The server address must start with http:// or https://");
  }
  const path = parsed.pathname.replace(/\/+$/, "");
  if (path && path !== "/api/v1") throw new Error("Use the API root only, for example http://192.168.1.13:8000");
  return `${parsed.origin}/api/v1`;
}

const fallbackUrl = process.env.EXPO_PUBLIC_API_URL || configuredUrl || "http://localhost:8000/api/v1";
export const api = axios.create({
  baseURL: expoDevelopmentApiUrl() || fallbackUrl,
  timeout: 12_000,
});

export async function restoreApiBaseUrl(): Promise<string> {
  const detectedUrl = expoDevelopmentApiUrl();
  try {
    const saved = await AsyncStorage.getItem(apiOverrideKey);
    const normalizedSaved = saved ? normalizeApiBaseUrl(saved) : null;
    const normalizedFallback = normalizeApiBaseUrl(fallbackUrl);

    // An automatically configured LAN address can become stale when the
    // computer reconnects to Wi-Fi and receives a different IP. In Expo
    // development, prefer the current Metro host when the saved value is just
    // the old build-time default. Keep an explicitly different override.
    const savedIsOldDefault = Boolean(
      detectedUrl && normalizedSaved && normalizedSaved === normalizedFallback && normalizedSaved !== detectedUrl,
    );
    api.defaults.baseURL = normalizeApiBaseUrl(
      savedIsOldDefault ? detectedUrl! : normalizedSaved || detectedUrl || fallbackUrl,
    );
    if (savedIsOldDefault) await AsyncStorage.removeItem(apiOverrideKey);
  } catch {
    await AsyncStorage.removeItem(apiOverrideKey).catch(() => undefined);
    api.defaults.baseURL = normalizeApiBaseUrl(detectedUrl || fallbackUrl);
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
  api.defaults.baseURL = normalizeApiBaseUrl(expoDevelopmentApiUrl() || fallbackUrl);
  return api.defaults.baseURL;
}

export async function checkApiConnection(baseUrl: string = api.defaults.baseURL ?? fallbackUrl): Promise<string> {
  const normalized = normalizeApiBaseUrl(baseUrl);
  const origin = normalized.replace(/\/api\/v1$/, "");
  const response = await axios.get(`${origin}/ready`, { timeout: 6_000 });
  if (response.data?.status !== "ready") throw new Error("The server responded but is not ready yet");
  return `Connected to ${new URL(origin).host}`;
}

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<string | null> | null = null;
api.interceptors.response.use((response) => response, async (error) => {
  const original = error.config;
  if (error.response?.status !== 401 || !original || original._retry) throw error;
  original._retry = true;
  refreshing ??= (async () => {
    const refreshToken = await SecureStore.getItemAsync("refresh_token");
    if (!refreshToken) return null;
    try {
      const { data } = await axios.post(`${api.defaults.baseURL}/auth/refresh`, { refresh_token: refreshToken });
      await SecureStore.setItemAsync("access_token", data.access_token);
      await SecureStore.setItemAsync("refresh_token", data.refresh_token);
      return data.access_token as string;
    } catch {
      await SecureStore.deleteItemAsync("access_token");
      await SecureStore.deleteItemAsync("refresh_token");
      return null;
    }
  })();
  const token = await refreshing;
  refreshing = null;
  if (!token) throw error;
  original.headers.Authorization = `Bearer ${token}`;
  return api(original);
});

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (detail?.message) return detail.message;
    if (!error.response) return `Can't reach ${api.defaults.baseURL}. Check the server address and Wi-Fi.`;
    return "The server returned an error. Please try again.";
  }
  return "Something went wrong. Please try again.";
}
