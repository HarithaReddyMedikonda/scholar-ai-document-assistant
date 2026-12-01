import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuthCallback from "../src/auth/AuthCallback";
import AuthPage from "../src/auth/AuthPage";
import { buildAuthRedirectUrl, getAuthRedirectUrl } from "../src/auth/redirects";
import { ThemeProvider } from "../src/theme/ThemeProvider";

const auth = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
  resend: vi.fn(),
  signOut: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  setSession: vi.fn(),
}));

vi.mock("../src/auth/supabase", () => ({
  supabase: { auth },
}));

vi.mock("../src/auth/AuthProvider", () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    configurationError: null,
    sessionError: null,
  }),
}));

function LocationText() {
  const { pathname } = useLocation();
  return <span data-testid="current-route">{pathname}</span>;
}

function renderAuth(mode: "login" | "signup") {
  return render(
    <MemoryRouter initialEntries={[`/${mode}`]}>
      <ThemeProvider>
        <Routes>
          <Route path={`/${mode}`} element={<AuthPage mode={mode} />} />
          <Route path="/app" element={<p>Authenticated workspace</p>} />
        </Routes>
        <LocationText />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

function renderCallback() {
  return render(
    <MemoryRouter initialEntries={["/auth/callback"]}>
      <ThemeProvider>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/app" element={<p>Authenticated workspace</p>} />
          <Route path="/reset-password" element={<p>Password reset</p>} />
        </Routes>
        <LocationText />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

async function fillCredentials(email = "reader@example.test") {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email address"), email);
  await user.type(screen.getByLabelText("Password"), "valid-password");
  return user;
}

describe("email authentication", () => {
  beforeEach(() => {
    Object.values(auth).forEach((mock) => mock.mockReset());
    auth.signOut.mockResolvedValue({ error: null });
    window.history.replaceState(null, "", "/");
  });

  it("uses the current origin and callback path for redirects", () => {
    expect(getAuthRedirectUrl()).toBe(`${window.location.origin}/auth/callback`);
    expect(getAuthRedirectUrl("/reset-password")).toBe(
      `${window.location.origin}/auth/callback?next=%2Freset-password`,
    );
  });

  it("uses the configured production origin when one is provided", () => {
    expect(buildAuthRedirectUrl(
      "http://localhost:5174",
      "https://scholar.example.test",
    )).toBe("https://scholar.example.test/auth/callback");
  });

  it("shows a confirmation screen after a new signup without a session", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { identities: [{ id: "new-user" }] }, session: null },
      error: null,
    });
    renderAuth("signup");
    const user = await fillCredentials();
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByText(/click the verification link we sent to reader@example.test/i)).toBeInTheDocument();
    expect(auth.signUp).toHaveBeenCalledWith(expect.objectContaining({
      email: "reader@example.test",
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    }));
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("shows the requested login guidance for an explicit existing-account error", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: "user_already_exists", message: "User already registered" },
    });
    renderAuth("signup");
    const user = await fillCredentials();
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This account already exists. Please log in.",
    );
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("treats Supabase's obfuscated existing-account response as generic confirmation", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { identities: [] }, session: null },
      error: null,
    });
    renderAuth("signup");
    const user = await fillCredentials();
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.queryByText(/account already exists/i)).not.toBeInTheDocument();
  });

  it("resends verification emails and starts a cooldown", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    });
    auth.resend.mockResolvedValue({ error: null });
    renderAuth("signup");
    const user = await fillCredentials();
    await user.click(screen.getByRole("button", { name: /create account/i }));
    await user.click(await screen.findByRole("button", { name: "Resend verification email" }));

    await waitFor(() => expect(auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "reader@example.test",
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    }));
    expect(await screen.findByRole("status")).toHaveTextContent(/verification email is on its way/i);
    expect(screen.getByRole("button", { name: /resend available in 60s/i })).toBeDisabled();
  });

  it("blocks signup if Supabase email confirmation is disabled", async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { identities: [{ id: "new-user" }] }, session: { access_token: "token" } },
      error: null,
    });
    renderAuth("signup");
    const user = await fillCredentials();
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Enable Confirm email in Authentication.*Email/i,
    );
    expect(auth.signOut).toHaveBeenCalledOnce();
    expect(screen.queryByText("Authenticated workspace")).not.toBeInTheDocument();
  });

  it("preserves Google OAuth and uses the configured callback flow", async () => {
    auth.signInWithOAuth.mockResolvedValue({ error: null });
    renderAuth("login");
    await userEvent.setup().click(screen.getByRole("button", { name: /sign in with google/i }));

    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: "select_account" },
      },
    });
  });

  it("logs in after email verification when the sign-in API establishes a session", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: { session: {} }, error: null });
    renderAuth("login");
    const user = await fillCredentials();
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(await screen.findByText("Authenticated workspace")).toBeInTheDocument();
  });
});

describe("verification callbacks", () => {
  beforeEach(() => {
    Object.values(auth).forEach((mock) => mock.mockReset());
  });

  it("exchanges a valid PKCE code and establishes the authenticated route", async () => {
    window.history.replaceState(null, "", "/auth/callback?code=pkce-code");
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { user: { email_confirmed_at: "2026-11-06T00:00:00Z" }, session: {} },
      error: null,
    });
    renderCallback();

    expect(await screen.findByText(/email verified successfully/i)).toBeInTheDocument();
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("pkce-code", undefined);
    await userEvent.setup().click(screen.getByRole("link", { name: /continue/i }));
    expect(await screen.findByText("Authenticated workspace")).toBeInTheDocument();
  });

  it("shows expired and invalid link messages and offers resend", async () => {
    window.history.replaceState(null, "", "/auth/callback?error_code=otp_expired");
    const expiredPage = renderCallback();
    expect(await screen.findByRole("alert")).toHaveTextContent(/expired or has already been used/i);
    expect(screen.getByRole("button", { name: "Resend confirmation email" })).toBeInTheDocument();

    expiredPage.unmount();
    window.history.replaceState(null, "", "/auth/callback?error_code=access_denied");
    renderCallback();
    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid or no longer active/i);
  });

  it("resends confirmation from the callback error screen", async () => {
    window.history.replaceState(null, "", "/auth/callback?error_code=otp_expired");
    auth.resend.mockResolvedValue({ error: null });
    renderCallback();
    await userEvent.setup().type(
      screen.getByLabelText("Email address for a new confirmation link"),
      "reader@example.test",
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Resend confirmation email" }));

    await waitFor(() => expect(auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "reader@example.test",
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    }));
    expect(await screen.findByRole("status")).toHaveTextContent(/fresh confirmation email is on its way/i);
  });
});
