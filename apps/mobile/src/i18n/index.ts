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
type Key = keyof typeof en;
type State = { language: Language; ready: boolean; restore: () => Promise<void>; setLanguage: (language: Language) => Promise<void>; t: (key: Key) => string };
export const useLanguage = create<State>((set, get) => ({
  language: "en", ready: false,
  restore: async () => { const saved = await AsyncStorage.getItem("preferred_language"); set({ language: languages.some((l) => l.code === saved) ? saved as Language : "en", ready: true }); },
  setLanguage: async (language) => { await AsyncStorage.setItem("preferred_language", language); set({ language }); },
  t: (key) => dictionaries[get().language][key] || en[key],
}));
