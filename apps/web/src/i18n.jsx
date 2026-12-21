import NavIcon from "./NavIcon";
import webLocales from "./webLocales.json";
import {createContext, useContext, useEffect, useMemo, useRef, useState} from "react";
import en from "../../mobile/src/i18n/en.json";
import {startupDeadline} from "../../mobile/src/startupDeadline.mjs";

const names = {en:"English", ta:"தமிழ்", hi:"हिन्दी", te:"తెలుగు", ml:"മലയാളം", kn:"ಕನ್ನಡ", bn:"বাংলা", mr:"मराठी", gu:"ગુજરાતી"};
const loaders = {
    en: async () => ({default:en}),
    ta: () => import("../../mobile/src/i18n/ta.json"),
    hi: () => import("../../mobile/src/i18n/hi.json"),
    te: () => import("../../mobile/src/i18n/te.json"),
    ml: () => import("../../mobile/src/i18n/ml.json"),
    kn: () => import("../../mobile/src/i18n/kn.json"),
    bn: () => import("../../mobile/src/i18n/bn.json"),
    mr: () => import("../../mobile/src/i18n/mr.json"),
    gu: () => import("../../mobile/src/i18n/gu.json"),
};
const key = "namma-saapadu-language";
const context = createContext(null);
function initialLanguage() {
    try {
        const stored = localStorage.getItem(key);
        if (Object.hasOwn(loaders, stored)) return stored;
    } catch {}
    for (const pref of navigator.languages ?? [navigator.language]) {
        const code = pref?.toLowerCase().split("-")[0];
        if (Object.hasOwn(loaders, code)) return code;
    }
    return "en";
}
export function LanguageProvider({children}) {
    const [preferred] = useState(initialLanguage);
    const [{language, dictionary}, setLocale] = useState(() => ({language:preferred,dictionary:preferred === "en" ? en : null}));
    const request = useRef(0);
    const [loadError, setLoadError] = useState(false);
    const choose = useMemo(() => async (code, remember = true) => {
        if (!Object.hasOwn(loaders,code)) return;
        const id = ++request.current;
        setLoadError(false);
        try {
            const module = await startupDeadline(loaders[code], 4500);
            if (request.current !== id) return;
            setLocale({language:code,dictionary:module.default});
            if (remember) {
                try { localStorage.setItem(key,code); } catch {}
            }
        } catch {
            if (request.current === id) {
                setLoadError(true);
                setLocale(current => current.dictionary ? current : {language:"en",dictionary:en});
            }
        }
    },[]);
    useEffect(() => { if (preferred !== "en") void choose(preferred, false); return () => { request.current++; }; },[choose,preferred]);
    useEffect(() => { document.documentElement.lang = language; },[language]);
    const value=useMemo(() => {
        const selected = webLocales[language];
        const t = (id, values={}) => (selected[id] || dictionary?.[id] || webLocales.en[id] || en[id] || id)
            .replace(/\{\{(\w+)\}\}/g, (token,name) => String(values[name] ?? token));
        const message = (id) => Object.hasOwn(selected,id) || Object.hasOwn(dictionary ?? {},id) || Object.hasOwn(en,id) ? t(id) : t("error_loading");
        return {language, locale:language + "-IN", choose, loadError, t, message};
    },[language,dictionary,choose,loadError]);
    if (!dictionary) return null;
    return <context.Provider value={value}>{children}</context.Provider>;
}
export function useLanguage() {return useContext(context);}
export function LanguageSelector() {
    const {language,choose,t,loadError}=useLanguage();
    return <label className="web-language">
        <span><NavIcon name="globe"/>{t("language")}</span>
        <select value={language} onChange={event=>choose(event.target.value)} aria-label={t("choose_language")}>
            {Object.entries(names).map(([code,name])=><option key={code} lang={code} value={code}>{name}</option>)}
        </select>
        {loadError && <span role="alert">{t("error_loading")}</span>}
    </label>;
}

const enumKeys = {
  placed:"web_order_placed", accepted:"web_order_accepted", preparing:"web_order_preparing", ready:"web_order_ready",
  cancelled:"cancelled", rejected:"rejected", completed:"completed", open:"open", closed:"closed",
  temporarily_closed:"temporarily_closed", sold_out:"sold_out", location_unknown:"location_unavailable",
  cart:"web_cart_kind", stall:"web_stall_kind", dhaba:"web_dhaba_kind", mess:"web_mess_kind",
  tiffin:"web_tiffin", food_truck:"web_truck_kind", shop:"web_shop", temporary:"web_temp_kind",
  community:"web_verified", verified:"web_verified", platform:"web_verified", unverified:"web_unverified"
};
export function enumLabel(t, value) {
  return Object.hasOwn(enumKeys,value) ? t(enumKeys[value]) : t("no_data");
}
