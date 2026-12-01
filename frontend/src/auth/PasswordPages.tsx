import { useState, type FormEvent } from "react";
import type { ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import { supabase } from "./supabase";
import BrandLink from "../components/BrandLink";
import ThemeToggle from "../components/ThemeToggle";
import { getAuthRedirectUrl } from "./redirects";

function AuthFrame({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="auth-page">
      <div className="auth-glow auth-glow-one" aria-hidden="true" />
      <div className="auth-glow auth-glow-two" aria-hidden="true" />
      <BrandLink className="landing-brand auth-brand">
        <span className="landing-brand-mark">S</span>
        <span>scholar<span className="brand-period">.</span></span>
      </BrandLink>
      <ThemeToggle className="theme-toggle-auth" />
      <section className="auth-card" aria-labelledby="auth-heading">
        <span className="auth-eyebrow">{eyebrow}</span>
        <h1 id="auth-heading">{title}</h1>
        <p>{description}</p>
        {children}
        <div className="auth-switch auth-callback-links">
          <Link to="/login">Return to login</Link>
          <Link to="/">Back to home</Link>
        </div>
      </section>
    </main>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    if (!supabase) {
      setError("Authentication is not configured. Check the Supabase frontend settings.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: getAuthRedirectUrl("/reset-password"),
      });
      if (resetError) throw resetError;
      setMessage("If an account exists for that address, a password reset email is on its way.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "We couldn’t request a password reset.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="ACCOUNT RECOVERY"
      title="Reset your password"
      description="We’ll email you a secure link to choose a new password."
    >
      {message && <div className="auth-message auth-message-success" role="status">{message}</div>}
      {error && <div className="auth-message auth-message-error" role="alert">{error}</div>}
      <form className="auth-form" onSubmit={submit}>
        <label htmlFor="reset-request-email">Email address</label>
        <input
          id="reset-request-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={submitting}
        />
        <button className="landing-button landing-button-primary auth-submit" type="submit" disabled={submitting}>
          {submitting ? "Sending…" : "Send reset link"}
          <span aria-hidden="true">→</span>
        </button>
      </form>
    </AuthFrame>
  );
}

export function ResetPasswordPage() {
  const { user, loading } = useAuth();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return <main className="auth-loading" role="status">Restoring your secure session…</main>;
  }
  if (!user) return <Navigate to="/login" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setUpdated(false);
    if (!supabase) {
      setError("Authentication is not configured. Check the Supabase frontend settings.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setUpdated(true);
      setPassword("");
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "We couldn’t update your password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthFrame
      eyebrow="SECURE ACCOUNT UPDATE"
      title="Choose a new password"
      description="Use at least 8 characters for your Scholar account."
    >
      {updated && (
        <div className="auth-message auth-message-success" role="status">
          Password updated successfully. Your account is ready.
        </div>
      )}
      {error && <div className="auth-message auth-message-error" role="alert">{error}</div>}
      <form className="auth-form" onSubmit={submit}>
        <label htmlFor="new-password">New password</label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={submitting}
        />
        <button className="landing-button landing-button-primary auth-submit" type="submit" disabled={submitting}>
          {submitting ? "Updating…" : "Update password"}
          <span aria-hidden="true">→</span>
        </button>
        {updated && <Link className="auth-continue-link" to="/app">Continue to your workspace →</Link>}
      </form>
    </AuthFrame>
  );
}
