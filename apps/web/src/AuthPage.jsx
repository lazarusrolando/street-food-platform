import {version as webVersion} from "../package.json";
import {LanguageSelector, useLanguage} from "./i18n";
import NavIcon from "./NavIcon";
import { useState } from "react";
import { saveSession } from "./auth";
import { safeAuthReturn } from "./authReturn.mjs";
import { API_BASE_URL } from "./apiBaseUrl";
const API = API_BASE_URL;
export default function AuthPage() {
    const {t, message} = useLanguage();
    const isRegister = window.location.pathname === "/register";
    const [displayName, setDisplayName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function submit(event) {
        event.preventDefault();
        setError("");
        if (isRegister && password.length < 12) {
            setError("web_pass_requirement");
            return;
        }
        setBusy(true);
        try {
            const response = await fetch(`${API}/auth/${isRegister ? "register" : "login"}`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify(isRegister ? { display_name: displayName.trim(), email: email.trim(), password } : { email: email.trim(), password }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok) {
                if (response.status === 409)
                    throw new Error("web_email_used");
                if (response.status === 401)
                    throw new Error("web_invalid_login");
                throw new Error("error_loading");
            }
            saveSession(payload);
            const returnTo = new URLSearchParams(window.location.search).get("next");
            window.location.replace(safeAuthReturn(returnTo,window.location.origin));
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "error_loading");
        }
        finally {
            setBusy(false);
        }
    }
    return <main className="auth-page">
    <section className="auth-visual" aria-label={t("web_brand")}>
      <a className="brand" href="/" aria-label={t("home")}><span className="brand-mark">N</span><span>{t("web_brand")}</span></a>
      <div className="auth-story"><span className="eyebrow"><span className="eyebrow-dot"/>{t("food_close")}</span><h1>{t("find_favourite")}</h1><p>{t("web_about_pitch")}</p><div className="auth-food-art" aria-hidden="true"><span>🥘</span><i>✦</i></div></div>
      <small className="auth-local-note">{t("food_close")}</small>
    </section>
    <section className="auth-panel"><LanguageSelector/>
      <a className="auth-back" href="/">← <span>{t("nearby")}</span></a>
      <div className="auth-card">
        <span className="eyebrow">{t("food_close")}</span>
        <h2>{isRegister ? t("create_account") : t("welcome_back")}</h2>
        <p className="auth-subtitle">{isRegister ? t("welcome_subtitle") : t("find_favourite")}</p>
        <form onSubmit={submit} className="auth-form">
          {isRegister && <label>{t("your_name")}<input autoComplete="name" required minLength={1} maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder={t("name_placeholder")}/></label>}
          <label>{t("email")}<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t("email_placeholder")}/></label>
          <label>{t("password")}<span className="password-input"><input type={showPassword ? "text" : "password"} autoComplete={isRegister ? "new-password" : "current-password"} required minLength={isRegister ? 12 : 1} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isRegister ? t("password_placeholder") : t("password_short")}/><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? t("web_hide_password") : t("web_show_password")} aria-pressed={showPassword}><NavIcon name={showPassword ? "hide" : "show"}/></button></span></label>
          {isRegister && <small className="password-hint">{t("web_pass_requirement")}</small>}
          {error && <div className="auth-error" role="alert">{message(error)}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? t("loading") : isRegister ? t("create_account") : t("sign_in")}<NavIcon name="arrow"/></button>
        </form>
        <p className="auth-switch">{isRegister ? t("already_have_account") : t("new_here")} <a href={isRegister ? "/login" : "/register"}>{isRegister ? t("sign_in") : t("create_account")}</a></p>
        <p className="auth-terms">{t("web_terms_agree")} <a href="/terms.html">{t("web_terms")}</a> · <a href="/privacy.html">{t("web_privacy")}</a></p>
      </div>
      <footer className="auth-footer"><a href="/community.html">{t("web_community")}</a><span>·</span><span>{t("discovery_open")}</span><small>v{webVersion}</small></footer>
    </section>
  </main>;
}
