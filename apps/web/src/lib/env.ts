interface SupabaseEnv {
  supabaseUrl: string;
  supabasePublishableKey: string;
}

export const ENV: SupabaseEnv = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? "",
  supabasePublishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
};

/** Fails fast with a clear message instead of letting a blank Supabase URL
 * surface as a confusing network error later. */
export function assertSupabaseEnv(): void {
  const missing: string[] = [];
  if (!ENV.supabaseUrl) missing.push("VITE_SUPABASE_URL");
  if (!ENV.supabasePublishableKey) missing.push("VITE_SUPABASE_PUBLISHABLE_KEY");

  if (missing.length > 0) {
    throw new Error(
      `Missing required env var(s): ${missing.join(", ")}. Copy .env.example to .env at the repo root and fill them in (run \`supabase status\` after \`supabase start\`).`,
    );
  }
}
