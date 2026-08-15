import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";
import type { Profile } from "../domain/types";

/**
 * Plain async wrappers around the `profiles` table -- deliberately not React
 * hooks, so both apps/web (React) and apps/mobile (React Native) can call
 * them identically from their own auth contexts without adding `react` as a
 * dependency of this package.
 */
export async function fetchProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error) throw error;
  return data as unknown as Profile;
}

export async function updateProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
  patch: { full_name?: string; phone?: string },
): Promise<Profile> {
  // `as never`: database.types.ts is still the generated-placeholder stub
  // (see its own header comment) until `npm run types:generate` runs
  // against a live DB, so every table's row/update type resolves to
  // `never`. This cast goes away once real types exist; keep it narrow to
  // this call so a real update() misuse still gets caught elsewhere.
  const { data, error } = await supabase
    .from("profiles")
    .update(patch as never)
    .eq("id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data as unknown as Profile;
}

export async function updateAvatarUrl(
  supabase: SupabaseClient<Database>,
  userId: string,
  avatarUrl: string,
): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ avatar_url: avatarUrl } as never)
    .eq("id", userId)
    .select("*")
    .single();

  if (error) throw error;
  return data as unknown as Profile;
}
