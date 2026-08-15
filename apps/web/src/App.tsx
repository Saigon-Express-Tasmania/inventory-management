import { HashRouter, Route, Routes } from "react-router-dom";
import { getSupabase } from "./lib/supabase/client";

// Route table to build out in Phase 2+ (see the project plan's "Web App"
// section). Kept as a single placeholder route here so this scaffold boots
// and proves the Supabase client wiring works end to end:
//
//   /login
//   /                                  (dashboard)
//   /warehouses                        (admin)
//   /branches                          (admin)
//   /items                             (admin)
//   /transactions
//   /transactions/new-input
//   /transactions/new-output
//   /transactions/:id
//   /email-parsing
//   /email-parsing/drafts/:id
//   /audit
//
// HashRouter is used (not BrowserRouter) so the static build works on
// Netlify with zero server-side rewrite rules -- see vite.config.ts and
// netlify.toml.
function HomePlaceholder() {
  // Constructing the client here (rather than at module load) confirms
  // env vars are wired correctly as soon as this scaffold is opened in a
  // browser -- getSupabase() throws a clear error if VITE_SUPABASE_URL /
  // VITE_SUPABASE_PUBLISHABLE_KEY are missing.
  getSupabase();

  return (
    <main className="flex min-h-screen items-center justify-center p-8">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold">Warehouse Inventory</h1>
        <p className="mt-2 text-muted-foreground">
          Scaffold is wired up. Supabase client constructed successfully. Build out
          AuthContext, WarehouseContext, and the route table above next.
        </p>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<HomePlaceholder />} />
      </Routes>
    </HashRouter>
  );
}
