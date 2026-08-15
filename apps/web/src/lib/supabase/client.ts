import { createInventoryClient } from "@inventory/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@inventory/shared";
import { assertSupabaseEnv, ENV } from "../env";

let client: SupabaseClient<Database> | null = null;

/** Lazy singleton: the client isn't constructed until first use, so a
 * missing env var fails with assertSupabaseEnv()'s clear message rather
 * than at arbitrary import time. */
export function getSupabase(): SupabaseClient<Database> {
  if (!client) {
    assertSupabaseEnv();
    client = createInventoryClient({
      url: ENV.supabaseUrl,
      anonKey: ENV.supabasePublishableKey,
    });
  }
  return client;
}
