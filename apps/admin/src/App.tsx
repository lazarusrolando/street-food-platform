import { useEffect, useState } from "react";
import { api, message } from "./api";
import type { Report, User, Vendor } from "./api";

type Section = "reports" | "vendors" | "users";
type Me = { id: string; display_name: string; platform_role: string; email: string };

export default function App() {
  const [token, setToken] = useState(sessionStorage.getItem("admin_access_token"));
  const [me, setMe] = useState<Me | null>(null); const [section, setSection] = useState<Section>("reports");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!token) return;
    api.get<Me>("/auth/me").then(({ data }) => setMe(data)).catch(() => { sessionStorage.removeItem("admin_access_token"); setToken(null); });
  }, [token]);
  useEffect(() => {
    const expire = () => { sessionStorage.removeItem("admin_access_token"); sessionStorage.removeItem("admin_refresh_token"); setToken(null); setMe(null); };
    window.addEventListener("admin-session-expired", expire);
    return () => window.removeEventListener("admin-session-expired", expire);
  }, []);
  const signOut = () => {
    const refresh = sessionStorage.getItem("admin_refresh_token");
    if (refresh) void api.post("/auth/logout", { refresh_token: refresh }).catch(() => undefined);
    sessionStorage.removeItem("admin_access_token"); sessionStorage.removeItem("admin_refresh_token"); setToken(null); setMe(null);
  };
  if (!token) return <Login onSignedIn={(access, refresh) => { sessionStorage.setItem("admin_access_token", access); sessionStorage.setItem("admin_refresh_token", refresh); setToken(access); setError(""); }} error={error} setError={setError} />;
  if (!me) return <div className="loading">Opening your workspace…</div>;
  if (me.platform_role !== "admin" && me.platform_role !== "moderator") return <div className="login-wrap"><div className="login-card"><div className="mark">🍲</div><h1>Moderator access required</h1><p>This account cannot access moderation tools.</p><button className="secondary" onClick={signOut}>Sign out</button></div></div>;
  return <div className="shell">
    <aside className="side"><div className="brand"><span className="mark small">🍲</span><span><b>Namma Saapadu</b><small>COMMUNITY DESK</small></span></div>
      <nav>{(["reports", "vendors", ...(me.platform_role === "admin" ? ["users"] : [])] as Section[]).map((s) => <button className={section === s ? "nav active" : "nav"} key={s} onClick={() => setSection(s)}><span>{s === "reports" ? "◉" : s === "vendors" ? "⌂" : "♙"}</span>{s[0].toUpperCase() + s.slice(1)}</button>)}</nav>
      <div className="side-bottom"><div className="avatar">{me.display_name.slice(0, 1).toUpperCase()}</div><div className="identity"><b>{me.display_name}</b><small>{me.platform_role}</small></div><button className="signout" onClick={signOut} aria-label="Sign out">↗</button></div>
    </aside>
    <main className="main"><header><div><div className="eyebrow">COMMUNITY OPERATIONS</div><h1>{section === "reports" ? "Reports inbox" : section === "vendors" ? "Vendor directory" : "People"}</h1><p>Review the information that keeps local discovery useful and trustworthy.</p></div><div className="top-user"><span className="live-dot"/> Secure session</div></header>
      {section === "reports" ? <Reports setError={setError} /> : section === "vendors" ? <Vendors role={me.platform_role} setError={setError} /> : <Users setError={setError} />}
      {error ? <div className="toast" role="alert">{error}<button onClick={() => setError("")}>×</button></div> : null}
    </main>
  </div>;
}

function Login({ onSignedIn, error, setError }: { onSignedIn: (token: string, refreshToken: string) => void; error: string; setError: (error: string) => void }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { const { data } = await api.post("/auth/login", { email, password }); onSignedIn(data.tokens.access_token, data.tokens.refresh_token); }
    catch (err) { setError(message(err)); }
    finally { setBusy(false); }
  };
  return <div className="login-wrap"><form className="login-card" onSubmit={submit}><div className="mark">🍲</div><p className="eyebrow">NAMMA SAAPADU · STAFF</p><h1>Welcome back</h1><p>Sign in with your moderator or admin account.</p>{error ? <div className="error">{error}</div> : null}<label>Email<input required type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input required type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}</button><small>Accounts are provisioned by platform administrators.</small></form></div>;
}

function Reports({ setError }: { setError: (error: string) => void }) {
  const [filter, setFilter] = useState("open"); const [rows, setRows] = useState<Report[]>([]); const [busy, setBusy] = useState(true);
  const load = () => { setBusy(true); api.get<Report[]>("/admin/reports", { params: { status: filter, limit: 100 } }).then(({ data }) => setRows(data)).catch((e) => setError(message(e))).finally(() => setBusy(false)); };
  useEffect(load, [filter]);
  const update = async (row: Report, status: string) => { try { await api.patch(`/admin/reports/${row.id}`, { status }); load(); } catch (e) { setError(message(e)); } };
  const moderateReview = async (row: Report, status: string) => { try { await api.patch(`/admin/reviews/${row.target_id}`, { status }); setError(""); } catch (e) { setError(message(e)); } };
  return <section><div className="sectionbar"><div className="filters">{["open", "under_review", "resolved", "rejected"].map((v) => <button className={filter === v ? "chip selected" : "chip"} key={v} onClick={() => setFilter(v)}>{v.replace("_", " ")}</button>)}</div><button className="secondary" onClick={load}>↻ Refresh</button></div>
    <div className="panel"><div className="panel-title"><div><h2>Community reports</h2><p>{rows.length} records in this view</p></div><span className="count">{filter.replace("_", " ")}</span></div>
      {busy ? <div className="loading">Loading reports…</div> : rows.length ? <div className="table-wrap"><table><thead><tr><th>Issue</th><th>Target</th><th>Reported by</th><th>Details</th><th>Date</th><th>Action</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td><b>{r.reason.replaceAll("_", " ")}</b><small className="subline">{r.target_type}</small></td><td><code>{r.target_id.slice(0, 8)}…</code></td><td>{r.reporter_name}</td><td className="details">{r.details || "—"}</td><td>{new Date(r.created_at).toLocaleDateString()}</td><td><select value={r.status} onChange={(e) => update(r, e.target.value)}><option value="open">Open</option><option value="under_review">Under review</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option></select>{r.target_type === "review" ? <select aria-label="Review moderation status" defaultValue="" onChange={(e) => moderateReview(r, e.target.value)}><option value="" disabled>Review action…</option><option value="visible">Keep visible</option><option value="pending">Hold pending</option><option value="hidden">Hide review</option></select> : null}</td></tr>)}</tbody></table></div> : <div className="empty"><span>✓</span><b>All clear</b><p>No reports in this queue right now.</p></div>}
    </div>
  </section>;
}

function Vendors({ role, setError }: { role: string; setError: (error: string) => void }) {
  const [rows, setRows] = useState<Vendor[]>([]); const [q, setQ] = useState(""); const [busy, setBusy] = useState(true);
  const load = () => { setBusy(true); api.get<Vendor[]>("/admin/vendors", { params: { q: q || undefined, limit: 100 } }).then(({ data }) => setRows(data)).catch((e) => setError(message(e))).finally(() => setBusy(false)); };
  useEffect(load, []);
  const verify = async (v: Vendor, level: string) => { try { await api.patch(`/admin/vendors/${v.id}/verification`, { verification_level: level, note: "Reviewed by platform moderation" }); load(); } catch (e) { setError(message(e)); } };
  const active = async (v: Vendor) => { try { await api.patch(`/admin/vendors/${v.id}/active`, undefined, { params: { is_active: !v.is_active } }); load(); } catch (e) { setError(message(e)); } };
  return <section><div className="sectionbar"><input className="search" placeholder="Search vendors…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} /><button className="secondary" onClick={load}>Search</button></div><div className="panel"><div className="panel-title"><div><h2>Vendor profiles</h2><p>Trust levels are independent from paid promotion.</p></div><span className="count">{rows.length} vendors</span></div>{busy ? <div className="loading">Loading vendors…</div> : <div className="table-wrap"><table><thead><tr><th>Vendor</th><th>Presence</th><th>Trust level</th><th>Created</th><th>Moderation</th></tr></thead><tbody>{rows.map((v) => <tr key={v.id}><td><b>{v.name}</b><small className="subline">{v.vendor_type.replaceAll("_", " ")}</small></td><td><span className={v.is_active ? "status on" : "status off"}>{v.is_active ? v.status.replaceAll("_", " ") : "suspended"}</span></td><td><select value={v.verification_level} onChange={(e) => verify(v, e.target.value)}><option value="unverified">Unverified</option><option value="community_added">Community added</option><option value="community_verified">Community verified</option><option value="platform_verified">Platform verified</option></select></td><td>{new Date(v.created_at).toLocaleDateString()}</td><td>{role === "admin" ? <button className={v.is_active ? "text-danger" : "text-good"} onClick={() => active(v)}>{v.is_active ? "Suspend" : "Reactivate"}</button> : "Moderator"}</td></tr>)}</tbody></table></div>}</div></section>;
}

function Users({ setError }: { setError: (error: string) => void }) {
  const [rows, setRows] = useState<User[]>([]); const [q, setQ] = useState(""); const [busy, setBusy] = useState(true);
  const load = () => { setBusy(true); api.get<User[]>("/admin/users", { params: { q: q || undefined, limit: 100 } }).then(({ data }) => setRows(data)).catch((e) => setError(message(e))).finally(() => setBusy(false)); };
  useEffect(load, []);
  const updateStatus = async (user: User) => { try { await api.patch(`/admin/users/${user.id}/active`, { is_active: !user.is_active }); load(); } catch (e) { setError(message(e)); } };
  return <section><div className="sectionbar"><input className="search" placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} /><button className="secondary" onClick={load}>Search</button></div><div className="panel"><div className="panel-title"><div><h2>People</h2><p>Account status and platform roles</p></div><span className="count">{rows.length} accounts</span></div>{busy ? <div className="loading">Loading accounts…</div> : <div className="table-wrap"><table><thead><tr><th>Name</th><th>Contact</th><th>Role</th><th>Status</th><th>Joined</th><th>Action</th></tr></thead><tbody>{rows.map((u) => <tr key={u.id}><td><b>{u.display_name}</b></td><td>{u.email || u.phone_number || "—"}</td><td><span className="count">{u.platform_role}</span></td><td><span className={u.is_active ? "status on" : "status off"}>{u.is_active ? "Active" : "Disabled"}</span></td><td>{new Date(u.created_at).toLocaleDateString()}</td><td><button className={u.is_active ? "text-danger" : "text-good"} onClick={() => updateStatus(u)}>{u.is_active ? "Disable" : "Enable"}</button></td></tr>)}</tbody></table></div>}</div></section>;
}
