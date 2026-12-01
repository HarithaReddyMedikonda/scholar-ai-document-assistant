const configuredRedirectUrl = import.meta.env.VITE_AUTH_REDIRECT_URL?.trim();

export function buildAuthRedirectUrl(
  currentOrigin: string,
  configuredUrl?: string,
  next?: string,
): string {
  const base = configuredUrl?.trim() || currentOrigin;
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    throw new Error("VITE_AUTH_REDIRECT_URL must be a valid application URL.");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("VITE_AUTH_REDIRECT_URL must use HTTP or HTTPS.");
  }
  if (url.username || url.password) {
    throw new Error("VITE_AUTH_REDIRECT_URL must not contain credentials.");
  }

  if (!url.pathname.endsWith("/auth/callback")) {
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/auth/callback`;
  }
  if (next) url.searchParams.set("next", next);
  return url.toString();
}

export function getAuthRedirectUrl(next?: string): string {
  return buildAuthRedirectUrl(
    window.location.origin,
    configuredRedirectUrl,
    next,
  );
}

export function isExistingAccountError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const authError = error as { code?: unknown; message?: unknown; status?: unknown };
  const code = typeof authError.code === "string" ? authError.code.toLowerCase() : "";
  const message = typeof authError.message === "string" ? authError.message.toLowerCase() : "";
  return code === "user_already_exists" ||
    code === "email_exists" ||
    message.includes("user already registered") ||
    message.includes("email already registered");
}
