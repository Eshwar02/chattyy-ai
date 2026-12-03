"use client";

import { FormEvent, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState("");

  useEffect(() => {
    try { createSupabaseBrowserClient().auth.getUser().then(({ data }) => setSignedInEmail(data.user?.email || "")); }
    catch { /* Supabase is optional for local-only use. */ }
  }, []);

  async function signOut() {
    setBusy(true);
    try { await createSupabaseBrowserClient().auth.signOut(); location.assign("/"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sign out."); }
    finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(normalizedEmail)) { setError("Enter a valid email address, such as name@example.com."); return; }
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const result = signup
        ? await supabase.auth.signUp({ email: normalizedEmail, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } })
        : await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
      if (result.error) throw result.error;
      if (signup && !result.data.session) { setError("Check your email to confirm your account, then sign in."); return; }
      location.assign("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not authenticate. Check your Supabase settings.");
    } finally { setBusy(false); }
  }

  return <main className="auth-page"><form className="auth-card" onSubmit={submit}>
    <a className="auth-brand" href="/">Orbit</a><h1>{signup ? "Create your account" : "Welcome back"}</h1>
    {signedInEmail ? <><p>Signed in as {signedInEmail}.</p><button type="button" disabled={busy} onClick={signOut}>{busy ? "Please wait…" : "Sign out"}</button></> : <><p>Sign in to keep your conversations synced.</p>
    <label htmlFor="email">Email</label><input id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} pattern="[^ @]+@[^ @]+[.][A-Za-z]{2,}" title="Use a valid address like name@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
    <label htmlFor="password">Password</label><input id="password" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
    {error && <div className="auth-message" role="status">{error}</div>}
    <button disabled={busy} type="submit">{busy ? "Please wait…" : signup ? "Create account" : "Sign in"}</button>
    <button className="auth-switch" type="button" onClick={() => { setSignup(!signup); setError(""); }}>{signup ? "Already have an account? Sign in" : "New here? Create an account"}</button></>}
  </form></main>;
}
