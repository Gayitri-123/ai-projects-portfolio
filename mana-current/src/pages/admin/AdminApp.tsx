import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";
import { Logo } from "../../components/Layout";
import TariffAdmin from "./TariffAdmin";
import AnalyticsAdmin from "./AnalyticsAdmin";
import ContentAdmin from "./ContentAdmin";
import MessagesAdmin from "./MessagesAdmin";

export default function AdminApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!supabase) { setChecking(false); return; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase) return;
    if (!session) { setIsAdmin(false); setChecking(false); return; }
    setChecking(true);
    // The database decides who is an admin (admins table + RLS); this only picks which screen to show.
    supabase.rpc("is_admin").then(({ data }) => { setIsAdmin(data === true); setChecking(false); });
  }, [session]);

  return (
    <div className="min-h-screen bg-navy-50/50">
      <Helmet><title>Admin | Mana Current</title><meta name="robots" content="noindex, nofollow" /></Helmet>
      {!supabase ? (
        <Centered><p className="font-semibold">The admin dashboard needs Supabase.</p><p className="mt-2 text-sm text-navy-600">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env (see README).</p></Centered>
      ) : checking ? (
        <Centered><p className="text-navy-500">Checking your session…</p></Centered>
      ) : !session ? (
        <Login />
      ) : !isAdmin ? (
        <Centered>
          <p className="font-semibold">This account is not an administrator.</p>
          <button className="btn-ghost mt-4" onClick={() => supabase!.auth.signOut()}>Sign out</button>
        </Centered>
      ) : (
        <Shell email={session.user.email ?? ""} />
      )}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-screen place-items-center p-6"><div className="card w-full max-w-sm p-8 text-center">{children}</div></div>;
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const { error: err } = await supabase!.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err) setError("Email or password is incorrect.");
  }
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-8">
        <Logo />
        <h1 className="pt-2 text-xl font-bold">Admin sign in</h1>
        <div><label className="label" htmlFor="a-email">Email</label><input id="a-email" type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label" htmlFor="a-pw">Password</label><input id="a-pw" type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <Link to="/" className="block text-center text-sm text-navy-500 hover:text-navy-900">Back to the site</Link>
      </form>
    </div>
  );
}

function Shell({ email }: { email: string }) {
  const tab = ({ isActive }: { isActive: boolean }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? "bg-navy-950 text-white" : "text-navy-600 hover:bg-white"}`;
  return (
    <>
      <header className="border-b border-navy-100 bg-white">
        <div className="container-x flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-3"><Logo /><span className="chip">Admin</span></div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-navy-500 sm:inline">{email}</span>
            <button className="btn-ghost px-3 py-2" onClick={() => supabase!.auth.signOut()}>Sign out</button>
          </div>
        </div>
        <nav className="container-x flex gap-1 overflow-x-auto pb-3" aria-label="Admin">
          <NavLink to="/admin/tariffs" className={tab}>Tariffs</NavLink>
          <NavLink to="/admin/analytics" className={tab}>Analytics</NavLink>
          <NavLink to="/admin/content" className={tab}>Website content</NavLink>
          <NavLink to="/admin/messages" className={tab}>Messages</NavLink>
        </nav>
      </header>
      <main className="container-x py-8">
        <Routes>
          <Route index element={<Navigate to="tariffs" replace />} />
          <Route path="tariffs/*" element={<TariffAdmin />} />
          <Route path="analytics" element={<AnalyticsAdmin />} />
          <Route path="content" element={<ContentAdmin />} />
          <Route path="messages" element={<MessagesAdmin />} />
        </Routes>
      </main>
    </>
  );
}
