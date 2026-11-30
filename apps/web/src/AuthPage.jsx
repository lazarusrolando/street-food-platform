import { useState } from "react";
import { saveSession } from "./auth";
import { API_BASE_URL } from "./apiBaseUrl";
const API = API_BASE_URL;
export default function AuthPage() {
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
            setError("Choose a password with at least 12 characters.");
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
                const detail = payload?.detail;
                const message = typeof detail === "string" ? detail : detail?.message;
                if (response.status === 409)
                    throw new Error("An account already uses this email. Try signing in instead.");
                if (response.status === 401)
                    throw new Error("That email and password don't match. Check them and try again.");
                throw new Error(message || "We couldn't complete that request. Please try again.");
            }
            saveSession(payload);
            const returnTo = new URLSearchParams(window.location.search).get("next");
            window.location.replace(returnTo?.startsWith("/") ? returnTo : "/");
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : "Couldn't connect. Check your connection and try again.");
        }
        finally {
            setBusy(false);
        }
    }
    return <main className="auth-page">
    <section className="auth-visual" aria-label="Namma Saapadu">
      <a className="brand" href="/" aria-label="Namma Saapadu home"><span className="brand-mark">N</span><span>Namma <b>Saapadu</b></span></a>
      <div className="auth-story"><span className="eyebrow"><span className="eyebrow-dot"/>GOOD FOOD, CLOSE TO HOME</span><h1>Find the little<br /><em>places worth</em><br />coming back to.</h1><p>Discover local carts, stalls and neighbourhood favourites shared by the community.</p><div className="auth-food-art" aria-hidden="true"><span>🥘</span><i>✦</i></div></div>
      <small className="auth-local-note">LOCAL FOOD · FOUND TOGETHER</small>
    </section>
    <section className="auth-panel">
      <a className="auth-back" href="/">← <span>Back to exploring</span></a>
      <div className="auth-card">
        <span className="eyebrow">YOUR NEIGHBOURHOOD, ON THE TABLE</span>
        <h2>{isRegister ? "Make yourself at home." : "Welcome back."}</h2>
        <p className="auth-subtitle">{isRegister ? "Create an account to save your favourite local spots." : "Sign in to pick up where your cravings left off."}</p>
        <form onSubmit={submit} className="auth-form">
          {isRegister && <label>Your name<input autoComplete="name" required minLength={1} maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="e.g. Ananya"/></label>}
          <label>Email address<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/></label>
          <label>Password<span className="password-input"><input type={showPassword ? "text" : "password"} autoComplete={isRegister ? "new-password" : "current-password"} required minLength={isRegister ? 12 : 1} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isRegister ? "At least 12 characters" : "Your password"}/><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button></span></label>
          {isRegister && <small className="password-hint">Use at least 12 characters to keep your account secure.</small>}
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : isRegister ? "Create account" : "Sign in"}<span aria-hidden="true">→</span></button>
        </form>
        <p className="auth-switch">{isRegister ? "Already have an account?" : "New to Namma Saapadu?"} <a href={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"}</a></p>
        <p className="auth-terms">By continuing, you agree to our <a href="/terms.html">Terms</a> and <a href="/privacy.html">Privacy Policy</a>.</p>
      </div>
      <footer className="auth-footer"><a href="/community.html">Community guidelines</a><span>·</span><span>Discovery is open to everyone</span></footer>
    </section>
  </main>;
}
