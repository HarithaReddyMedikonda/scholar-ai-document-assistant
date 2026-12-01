import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

function isPublicSupabaseKey(key: string | undefined): boolean {
  if (!key || key.startsWith("sb_secret_")) return false;
  if (key.startsWith("sb_publishable_")) return true;

  const payload = key.split(".")[1];
  if (!payload) return false;
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    return JSON.parse(decoded).role === "anon";
  } catch {
    return false;
  }
}

function isValidSupabaseUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ||
      (parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname));
  } catch {
    return false;
  }
}

export const supabaseConfigurationError = !isValidSupabaseUrl(supabaseUrl)
  ? "Add a valid VITE_SUPABASE_URL from your Supabase project settings."
  : !isPublicSupabaseKey(supabaseAnonKey)
    ? "VITE_SUPABASE_ANON_KEY must be the public anon or publishable key, not a secret or service-role key."
    : null;

export const isSupabaseConfigured = supabaseConfigurationError === null;

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        // The callback route explicitly consumes the confirmation response once.
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export async function getAccessToken(): Promise<string> {
  if (!supabase) {
    throw new Error("Authentication is not configured. Set the Supabase frontend environment variables.");
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Your session has expired. Please sign in again.");
  return data.session.access_token;
}
