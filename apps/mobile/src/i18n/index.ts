import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import en from "./en.json"; import ta from "./ta.json"; import hi from "./hi.json";
import te from "./te.json"; import ml from "./ml.json"; import kn from "./kn.json";
import bn from "./bn.json"; import mr from "./mr.json"; import gu from "./gu.json";

export const languages = [
  { code: "en", name: "English" }, { code: "ta", name: "தமிழ்" }, { code: "hi", name: "हिन्दी" },
  { code: "te", name: "తెలుగు" }, { code: "ml", name: "മലയാളം" }, { code: "kn", name: "ಕನ್ನಡ" },
  { code: "bn", name: "বাংলা" }, { code: "mr", name: "मराठी" }, { code: "gu", name: "ગુજરાતી" },
] as const;
const dictionaries = { en, ta, hi, te, ml, kn, bn, mr, gu };
export type Language = keyof typeof dictionaries;
export type Key = keyof typeof en;
type Values = Record<string, string | number>;
type State = { language: Language; ready: boolean; restore: (signal?: AbortSignal) => Promise<void>; setLanguage: (language: Language) => Promise<void>; t: (key: Key, values?: Values) => string };
export function translate(language: Language): State["t"] {
  return (key, values = {}) => (dictionaries[language][key] || en[key] || String(key))
    .replace(/\{\{(\w+)\}\}/g, (token, name: string) => String(values[name] ?? token));
}
export const useLanguage = create<State>((set) => ({
  language: "en", ready: false, t: translate("en"),
  restore: async (signal) => {
    let saved: string | null = null;
    try { saved = await AsyncStorage.getItem("preferred_language"); } catch {}
    if (signal?.aborted || useLanguage.getState().ready) return;
    const language = languages.some((entry) => entry.code === saved) ? saved as Language : "en";
    set({ language, t: translate(language), ready: true });
  },
  setLanguage: async (language) => {
    set({ language, t: translate(language), ready: true });
    try { await AsyncStorage.setItem("preferred_language", language); } catch {}
  },
}));
