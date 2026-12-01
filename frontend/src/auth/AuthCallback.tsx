import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import BrandLink from "../components/BrandLink";
import ThemeToggle from "../components/ThemeToggle";
import { getAuthRedirectUrl } from "./redirects";
import { supabase } from "./supabase";

type CallbackState =
  | { status: "processing" }
  | { status: "success"; message: string; destination: string }
  | { status: "error"; message: string; isRecovery: boolean };

function friendlyAuthError(code: string, description: string, isRecovery: boolean): string {
  const normalized = `${code} ${description}`.toLowerCase();
  if (normalized.includes("otp_expired") || normalized.includes("expired") || normalized.includes("already")) {
    return isRecovery
      ? "This password reset link has expired or has already been used. Request a fresh reset email, then open its newest link once."
      : "This confirmation link has expired or has already been used. Request a fresh email below, then open its newest link once.";
  }
  if (normalized.includes("access_denied") || normalized.includes("invalid")) {
    return isRecovery
      ? "This password reset link is invalid or no longer active. Request a fresh reset email, then open its newest link once."
      : "This confirmation link is invalid or no longer active. Request a fresh email below, then open its newest link once.";
  }
  return isRecovery
    ? "We couldn’t verify this password reset link. Request a new reset email, or sign in if you no longer need to change your password."
    : "We couldn’t verify this link. Request a fresh email below, or sign in if you already confirmed your address.";
}

export default function AuthCallback() {
  const [callback, setCallback] = useState<CallbackState>({ status: "processing" });
  const [email, setEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const handled = useRef(false);
  const redirectTimer = useRef<number | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(
      () => setResendCooldown((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => () => {
    if (redirectTimer.current !== null) {
      window.clearTimeout(redirectTimer.current);
    }
  }, []);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const authClient = supabase;
    if (!authClient) {
      setCallback({
        status: "error",
        message: "Authentication is not configured. Check the public Supabase URL and anon key in frontend/.env.",
        isRecovery: false,
      });
      return;
    }

    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const getParameter = (name: string) => query.get(name) ?? fragment.get(name);
    const errorCode = getParameter("error_code") ?? getParameter("error") ?? "";
    const errorDescription = getParameter("error_description") ?? "";
    const code = getParameter("code");
    const flowId = getParameter("sb_flow_id");
    const tokenHash = getParameter("token_hash");
    const accessToken = getParameter("access_token");
    const refreshToken = getParameter("refresh_token");
    const type = getParameter("type") ?? "signup";
    const requestedNext = query.get("next");
    const destination = requestedNext?.startsWith("/") && !requestedNext.startsWith("//")
      ? requestedNext
      : type === "recovery"
        ? "/reset-password"
        : "/app";
    const isRecovery = type === "recovery" || destination === "/reset-password";

    window.history.replaceState(null, document.title, window.location.pathname);

    if (errorCode || errorDescription) {
      setCallback({
        status: "error",
        message: friendlyAuthError(errorCode, errorDescription, isRecovery),
        isRecovery,
      });
      return;
    }

    async function processCallback(client: NonNullable<typeof supabase>) {
      try {
        let user: { email_confirmed_at?: string | null } | null = null;
        if (code) {
          const { data, error } = await client.auth.exchangeCodeForSession(
            code,
            flowId ? { flowId } : undefined,
          );
          if (error) throw error;
          user = data.user;
        } else if (tokenHash) {
          const { data, error } = await client.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (error) throw error;
          user = data.user;
        } else if (accessToken && refreshToken) {
          const { data, error } = await client.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw error;
          user = data.user;
        } else {
          throw new Error("No confirmation code was included in this link.");
        }

        if (!user) throw new Error("The confirmation link did not return a user.");
        const nextPath = isRecovery ? "/reset-password" : destination;
        setCallback({
          status: "success",
          message: isRecovery
            ? "Your password reset link is verified. You can now choose a new password."
            : "Email verified successfully. We’re opening your Scholar workspace.",
          destination: nextPath,
        });

        redirectTimer.current = window.setTimeout(
          () => navigate(nextPath, { replace: true }),
          2200,
        );
      } catch (error) {
        setCallback({
          status: "error",
          message: friendlyAuthError(
            error && typeof error === "object" && "code" in error && typeof error.code === "string"
              ? error.code
              : "",
            error instanceof Error ? error.message : "",
            isRecovery,
          ),
          isRecovery,
        });
      }
    }

    void processCallback(authClient);
  }, [navigate]);

  async function resendConfirmation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResendMessage(null);
    setResendError(null);
    if (!supabase) {
      setResendError("Authentication is not configured. Check the Supabase frontend settings.");
      return;
    }

    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (error) throw error;
      setResendMessage("If this address has a pending signup, a fresh confirmation email is on its way.");
      setResendCooldown(60);
    } catch (error) {
      setResendError(error instanceof Error ? error.message : "We couldn’t send a new confirmation email.");
    } finally {
      setResending(false);
    }
  }

  const isSuccess = callback.status === "success";

  return (
    <main className="auth-page">
      <div className="auth-glow auth-glow-one" aria-hidden="true" />
      <div className="auth-glow auth-glow-two" aria-hidden="true" />
      <BrandLink className="landing-brand auth-brand">
        <span className="landing-brand-mark">S</span>
        <span>scholar<span className="brand-period">.</span></span>
      </BrandLink>
      <ThemeToggle className="theme-toggle-auth" />
      <section className="auth-card" aria-labelledby="callback-heading">
        <span className="auth-eyebrow">SECURE EMAIL VERIFICATION</span>
        <h1 id="callback-heading">
          {callback.status === "processing" ? "Verifying your link" : isSuccess ? "You’re all set" : "This link needs attention"}
        </h1>
        <p>
          {callback.status === "processing"
            ? "We’re securely confirming your Scholar account."
            : isSuccess
              ? "Your secure sign-in session is ready."
              : "Use a fresh link or return to login. Confirmation links can only be used once."}
        </p>

        {callback.status === "processing" && (
          <div className="auth-progress" role="status"><span /> Verifying with Supabase…</div>
        )}
        {isSuccess && (
          <div className="auth-message auth-message-success" role="status">{callback.message}</div>
        )}
        {callback.status === "error" && (
          <>
            <div className="auth-message auth-message-error" role="alert">{callback.message}</div>
            {callback.isRecovery ? (
              <Link className="landing-button landing-button-primary auth-continue" to="/forgot-password">
                Request a new password reset link
              </Link>
            ) : (
              <>
                <form className="auth-form auth-resend-form" onSubmit={resendConfirmation}>
                  <label htmlFor="resend-email">Email address for a new confirmation link</label>
                  <input
                    id="resend-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    disabled={resending}
                  />
                  <button className="landing-button landing-button-primary auth-submit" type="submit" disabled={resending || resendCooldown > 0}>
                    {resending ? "Sending…" : resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : "Resend confirmation email"}
                  </button>
                </form>
                {resendMessage && <div className="auth-message auth-message-success" role="status">{resendMessage}</div>}
                {resendError && <div className="auth-message auth-message-error" role="alert">{resendError}</div>}
              </>
            )}
          </>
        )}
        {isSuccess && (
          <Link className="landing-button landing-button-primary auth-continue" to={callback.status === "success" ? callback.destination : "/app"}>
            Continue <span aria-hidden="true">→</span>
          </Link>
        )}
        <div className="auth-switch auth-callback-links">
          <Link to="/login">Return to login</Link>
          <Link to="/">Back to home</Link>
        </div>
      </section>
    </main>
  );
}
