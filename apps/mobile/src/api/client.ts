import axios from "axios";
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";

const configuredUrl = Constants.expoConfig?.extra?.apiBaseUrl as string | undefined;
export const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || configuredUrl || "http://10.0.2.2:8000/api/v1",
  timeout: 12_000,
});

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
    return typeof detail === "string" ? detail : detail?.message || "Couldn't reach the service. Please try again.";
  }
  return "Something went wrong. Please try again.";
}
