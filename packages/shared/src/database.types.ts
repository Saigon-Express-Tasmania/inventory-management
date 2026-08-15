// PLACEHOLDER -- this file is meant to be generated, not hand-written.
//
// After `supabase start`, run from the repo root:
//   npm run types:generate
// which runs `supabase gen types typescript --local` and overwrites this
// file with real types for every table/enum/function in the schema. The
// stub below only exists so the rest of the workspace type-checks before
// that first generation run.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
