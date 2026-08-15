import { createClient as createSupabaseJsClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";

/** Minimal shape both `localStorage` and `@react-native-async-storage/async-storage` satisfy. */
export interface StorageAdapter {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

export interface CreateInventoryClientOptions {
  url: string;
  anonKey: string;
  /** Omit on web to use the browser's own localStorage; required on mobile (AsyncStorage). */
  storage?: StorageAdapter;
}

/**
 * Platform-agnostic Supabase client factory used by both apps/web and
 * apps/mobile, so auth/session configuration lives in one place instead of
 * being duplicated per app.
 */
export function createInventoryClient(
  options: CreateInventoryClientOptions,
): SupabaseClient<Database> {
  const { url, anonKey, storage } = options;

  if (!url || !anonKey) {
    throw new Error(
      "createInventoryClient: both url and anonKey are required (check your env vars)",
    );
  }

  return createSupabaseJsClient<Database>(url, anonKey, {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      // Only meaningful in a browser: lets Supabase pick up an OAuth
      // redirect's access token from the URL fragment. Mobile always
      // passes its own AsyncStorage-backed `storage`, so this is off there.
      detectSessionInUrl: storage === undefined,
    },
  });
}
