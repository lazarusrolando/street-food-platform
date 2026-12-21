import { create } from "zustand";
import * as SecureStore from "expo-secure-store";
import { api } from "../api/client";
import type { User } from "../types";

type AuthState = {
  user: User | null; ready: boolean; restore: (signal?: AbortSignal) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (displayName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

async function persistAuth(data: { tokens: { access_token: string; refresh_token: string }; user: User }) {
  await SecureStore.setItemAsync("access_token", data.tokens.access_token);
  await SecureStore.setItemAsync("refresh_token", data.tokens.refresh_token);
  return data.user;
}

export const useAuth = create<AuthState>((set) => ({
  user: null, ready: false,
  restore: async (signal) => {
    try {
      const token = await SecureStore.getItemAsync("access_token");
      if (signal?.aborted) return;
      const user = token ? (await api.get<User>("/auth/me", { signal })).data : null;
      if (!signal?.aborted) set({ user, ready: true });
    } catch {
      if (!signal?.aborted) set({ user: null, ready: true });
    }
  },
  login: async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    set({ user: await persistAuth(data) });
  },
  register: async (display_name, email, password) => {
    const { data } = await api.post("/auth/register", { display_name, email, password });
    set({ user: await persistAuth(data) });
  },
  logout: async () => {
    const refresh_token = await SecureStore.getItemAsync("refresh_token");
    const push_token = await SecureStore.getItemAsync("expo_push_token");
    if (push_token) await api.delete("/notifications/device", { params: { token: push_token } }).catch(() => undefined);
    if (refresh_token) await api.post("/auth/logout", { refresh_token }).catch(() => undefined);
    await SecureStore.deleteItemAsync("access_token");
    await SecureStore.deleteItemAsync("refresh_token");
    await SecureStore.deleteItemAsync("expo_push_token");
    set({ user: null });
  },
}));
