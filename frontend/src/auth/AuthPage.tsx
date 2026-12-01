import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import { supabase } from "./supabase";
import BrandLink from "../components/BrandLink";
import ThemeToggle from "../components/ThemeToggle";
import { getAuthRedirectUrl, isExistingAccountError } from "./redirects";

interface Props {
  mode: "login" | "signup";
}

export default function AuthPage({ mode }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const pendingSignup = useRef(false);
  const { user, configurationError, sessionError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isSignup = mode === "signup";
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  if (user && !pendingSignup.current) return <Navigate to="/app" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setCheckEmail(false);
    if (!supabase) {
      setError("Authentication is not configured. Add your Supabase settings to frontend/.env.");
      return;
    }

    setSubmitting(true);
    let keepSignupGuard = false;
    try {
      if (isSignup) {
        pendingSignup.current = true;
        const { data, error: signupError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: getAuthRedirectUrl() },
        });
        if (signupError) throw signupError;
        if (data.session) {
          const { error: signoutError } = await supabase.auth.signOut();
          if (signoutError) {
            keepSignupGuard = true;
            setError(
              "This Supabase project is not requiring email verification. Enable Confirm email in Authentication → Providers → Email before creating Scholar accounts.",
            );
            return;
          }
          setError(
            "Email verification is not enabled for this Supabase project. Enable Confirm email in Authentication → Providers → Email before creating Scholar accounts.",
          );
          return;
        }
        setCheckEmail(true);
        setNotice(null);
        return;
      } else {
        const { error: signinError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signinError) throw signinError;
      }
      navigate(from || "/app", { replace: true });
    } catch (submitError) {
      if (isSignup && isExistingAccountError(submitError)) {
        setError("This account already exists. Please log in.");
      } else {
        setError(submitError instanceof Error ? submitError.message : "Your request could not be completed.");
      }
    } finally {
      if (!keepSignupGuard) pendingSignup.current = false;
      setSubmitting(false);
    }
  }

  async function resendVerification() {
    setError(null);
    setNotice(null);
    if (!supabase) {
      setError("Authentication is not configured. Add your Supabase settings to frontend/.env.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (resendError) throw resendError;
      setNotice("If this address has a pending signup, a verification email is on its way.");
      setCooldown(60);
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : "We couldn’t resend the verification email.");
    } finally {
      setSubmitting(false);
    }
  }

  async function signInWithGoogle() {
    setError(null);
    setNotice(null);
    if (!supabase) {
      setError("Authentication is not configured. Add your Supabase settings to frontend/.env.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getAuthRedirectUrl(),
          queryParams: { prompt: "select_account" },
        },
      });
      if (oauthError) {
        if (
          oauthError.message.toLowerCase().includes("unsupported provider") &&
          oauthError.message.toLowerCase().includes("not enabled")
        ) {
          throw new Error(
            "Google sign-in is not enabled for this Supabase project. Enable Google under Authentication → Providers in Supabase and add your Google OAuth client ID and secret.",
          );
        }
        throw oauthError;
      }
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Google sign-in could not be started.");
      setSubmitting(false);
    }
  }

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
        <span className="auth-eyebrow">{checkEmail ? "EMAIL VERIFICATION" : "YOUR RESEARCH, IN FOCUS"}</span>
        <h1 id="auth-heading">{checkEmail ? "Check your email" : isSignup ? "Create your account" : "Welcome back"}</h1>
        <p>{checkEmail
          ? `Click the verification link we sent to ${email}. Your Scholar workspace will open after verification.`
          : isSignup ? "Make room for clearer thinking." : "Sign in to continue to your workspace."}</p>

        {(configurationError || sessionError) && (
          <div className="auth-message auth-message-error" role="alert">
            {configurationError || sessionError}
          </div>
        )}
        {notice && <div className="auth-message auth-message-success" role="status">{notice}</div>}
        {error && (
          <div className="auth-message auth-message-error" role="alert">
            {error}
            {isSignup && isExistingAccountErrorMessage(error) && <>{" "}<Link to="/login">Log in</Link></>}
          </div>
        )}

        {checkEmail ? (
          <div className="auth-confirmation-state">
            <p>Please verify your email address before signing in. The link can only be used once.</p>
            <button
              className="landing-button landing-button-primary auth-submit"
              type="button"
              onClick={() => void resendVerification()}
              disabled={submitting || cooldown > 0}
            >
              {submitting ? "Sending…" : cooldown > 0 ? `Resend available in ${cooldown}s` : "Resend verification email"}
            </button>
            <p className="auth-switch">
              Already verified? <Link to="/login">Log in</Link>
            </p>
          </div>
        ) : <>
        <button
          className="auth-google-button"
          type="button"
          onClick={signInWithGoogle}
          disabled={submitting}
        >
          <svg aria-hidden="true" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.65 5.94c4.46-4.12 7.12-10.2 7.12-17.59Z" />
            <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.75-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19Z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.86l-7.65-5.94c-2.13 1.44-4.86 2.3-8.25 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
          </svg>
          {isSignup ? "Sign up with Google" : "Sign in with Google"}
        </button>
        <div className="auth-divider"><span>or continue with email</span></div>

        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="auth-email">Email address</label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
          />
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type="password"
            autoComplete={isSignup ? "new-password" : "current-password"}
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
          />
          {isSignup && <span className="auth-hint">Use at least 8 characters.</span>}
          <button className="landing-button landing-button-primary auth-submit" type="submit" disabled={submitting}>
            {submitting ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
            <span aria-hidden="true">→</span>
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? "Already have an account?" : "New to Scholar?"}{" "}
          <Link to={isSignup ? "/login" : "/signup"}>
            {isSignup ? "Sign in" : "Create an account"}
          </Link>
        </p>
        {!isSignup && <Link className="auth-forgot-link" to="/forgot-password">Forgot your password?</Link>}
        <Link className="auth-back-link" to="/">← Back to home</Link>
        </>}
      </section>
    </main>
  );
}

function isExistingAccountErrorMessage(message: string): boolean {
  return message === "This account already exists. Please log in.";
}
