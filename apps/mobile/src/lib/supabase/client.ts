import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createInventoryClient } from "@inventory/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@inventory/shared";

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

let client: SupabaseClient<Database> | null = null;

/** Lazy singleton, mirroring apps/web/src/lib/supabase/client.ts but with
 * an AsyncStorage-backed session store instead of the browser's
 * localStorage (which doesn't exist in React Native). */
export function getSupabase(): SupabaseClient<Database> {
  if (!client) {
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      throw new Error(
        "Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. " +
          "Copy .env.example to .env at the repo root and fill them in.",
      );
    }
    client = createInventoryClient({
      url: SUPABASE_URL,
      anonKey: SUPABASE_PUBLISHABLE_KEY,
      storage: AsyncStorage,
    });
  }
  return client;
}
