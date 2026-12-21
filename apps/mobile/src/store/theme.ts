import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance } from "react-native";
import { create } from "zustand";
import { setPalette } from "../theme";

export type ThemePreference = "system" | "light" | "dark";
type State = { preference: ThemePreference; resolved: "light" | "dark"; restore: (signal?: AbortSignal) => Promise<void>; setPreference: (value: ThemePreference) => Promise<void>; refreshSystem: () => void };
const resolve = (value: ThemePreference): "light" | "dark" => value === "system"
  ? Appearance.getColorScheme() === "dark" ? "dark" : "light"
  : value;

const initialTheme = resolve("system");
setPalette(initialTheme);

export const useTheme = create<State>((set, get) => ({
  preference: "system", resolved: initialTheme,
  restore: async (signal) => {
    const saved = await AsyncStorage.getItem("theme_preference").catch(() => null);
    if (signal?.aborted) return;
    const preference: ThemePreference = saved === "dark" || saved === "light" ? saved : "system";
    const resolved = resolve(preference); setPalette(resolved); set({ preference, resolved });
  },
  setPreference: async (preference) => {
    await AsyncStorage.setItem("theme_preference", preference);
    const resolved = resolve(preference); setPalette(resolved); set({ preference, resolved });
  },
  refreshSystem: () => {
    if (get().preference !== "system") return;
    const resolved = resolve("system"); setPalette(resolved); set({ resolved });
  },
}));
