import React, { useState } from "react";
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { auth } from "./firebase";
import "./auth.css";

/** Firebase codes in plain words (email enumeration protection folds several into invalid-credential). */
function friendly(e: unknown) {
  const code = (e as { code?: string })?.code || "";
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found"))
    return "Wrong email or password.";
  if (code.includes("email-already-in-use")) return "That email already has an account. Sign in instead.";
  if (code.includes("weak-password")) return "Use a password with at least 6 characters.";
  if (code.includes("invalid-email")) return "Enter a valid email.";
  if (code.includes("too-many-requests")) return "Too many tries. Wait a minute and try again.";
  if (code.includes("network")) return "No connection. Check your internet.";
  return "Something went wrong. Try again.";
}

/** Full-page sign in / new account, shown at /dashboard/ until someone is signed in. */
export function AuthPage({ onSample }: { onSample: () => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok?: boolean } | null>(null);
  const signup = mode === "signup";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth) return setMessage({ text: "Sign-in is unavailable right now." });
    setBusy(true);
    setMessage(null);
    try {
      if (signup) await createUserWithEmailAndPassword(auth, email.trim(), password);
      else await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e) {
      setMessage({ text: friendly(e) });
    } finally {
      setBusy(false);
    }
  };
  const reset = async () => {
    if (!auth) return;
    if (!email.trim()) return setMessage({ text: "Enter your email first." });
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setMessage({ text: "If that email has an account, a reset link is on its way.", ok: true });
    } catch (e) {
      setMessage({ text: friendly(e) });
    }
  };

  return (
    <div className="auth-page">
      <a className="auth-home" href="/">
        <img src="/site/icon-192.png" alt="" width="28" height="28" />
        DialSonic
      </a>
      <section className="auth-card">
        <h1>{signup ? "Create account" : "Welcome back"}</h1>
        <p className="auth-sub">
          {signup ? "Use the same account in the app to link your phone." : "Sign in with your DialSonic account."}
        </p>
        <div className="auth-segment" role="tablist" aria-label="Account">
          <span className={`auth-pill ${signup ? "right" : ""}`} aria-hidden="true" />
          <button type="button" role="tab" aria-selected={!signup} onClick={() => (setMode("signin"), setMessage(null))}>
            Sign in
          </button>
          <button type="button" role="tab" aria-selected={signup} onClick={() => (setMode("signup"), setMessage(null))}>
            New account
          </button>
        </div>
        <form onSubmit={submit}>
          <label>
            Email
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            Password
            <input
              type="password"
              minLength={6}
              placeholder={signup ? "6+ characters" : undefined}
              autoComplete={signup ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {message && (
            <p className={message.ok ? "auth-ok" : "auth-error"} role="alert">
              {message.text}
            </p>
          )}
          <button className="auth-primary" disabled={busy}>
            {busy ? "One moment…" : signup ? "Create account" : "Sign in"}
          </button>
        </form>
        {!signup && (
          <button type="button" className="auth-link" onClick={reset}>
            Forgot password?
          </button>
        )}
      </section>
      <p className="auth-foot">
        <button type="button" className="auth-link" onClick={onSample}>
          See it with sample data
        </button>
        <span>·</span>
        <a className="auth-link" href="/">About DialSonic</a>
      </p>
    </div>
  );
}
