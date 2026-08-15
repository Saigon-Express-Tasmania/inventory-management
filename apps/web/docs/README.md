# Web App — Vite + React + Tailwind + Shadcn

Static SPA, built locally and deployed as a static `dist/` to Netlify (see
root `netlify.toml`). Currently a **scaffold only** — config, client
wiring, and one placeholder route. Page/feature implementation (Phases 2–6
of the project plan) has not been built yet.

## Stack & key config choices

- **Vite**, `base: './'` and relative asset paths (`vite.config.ts`) so the
  built `dist/` works from any subpath on a static host with zero
  server-side rewrite rules.
- **`HashRouter`** (react-router-dom), not `BrowserRouter` — every route
  lives after `#` and resolves against `index.html` client-side, so Netlify
  needs no `_redirects` / SPA-fallback rule. If a real path-based router is
  ever wanted instead, add a Netlify redirect (`/* /index.html 200`) and
  switch `netlify.toml`'s commented-out redirect block back on.
- **`envDir`** in `vite.config.ts` points at the **monorepo root**, not
  `apps/web/` — web and mobile read `VITE_*`/`EXPO_PUBLIC_*` from one
  shared root `.env` file.
- **Tailwind v4** via `@tailwindcss/vite` (no separate `tailwind.config.js`
  — v4 is CSS-first; see `src/styles/index.css` for the `@theme` block).
- **Shadcn UI** — `components.json` at the app root configures where
  generated components land; `src/lib/utils.ts` provides the `cn()`
  helper shadcn-generated components expect.
- **`@` path alias** → `apps/web/src`.
- Path: `apps/web/tsconfig.json` has a project reference to
  `../../packages/shared` (which must have `"composite": true"` — see
  `packages/shared/tsconfig.json`) so cross-package types resolve and
  `tsc -b` builds incrementally.

## Supabase client

`src/lib/supabase/client.ts` exports `getSupabase()`: a **lazy singleton**
built on `@inventory/shared`'s platform-agnostic `createInventoryClient()`.
It isn't constructed until first call, so a missing env var surfaces
`assertSupabaseEnv()`'s clear error message (`src/lib/env.ts`) at the point
of use rather than as a confusing network error later. On web, no
`storage` adapter is passed to `createInventoryClient` — it defaults to the
browser's `localStorage`, and `detectSessionInUrl` is left on (needed to
pick up an OAuth redirect's access token from the URL fragment for
Google/Apple sign-in).

Required env vars (root `.env`, copied from `.env.example`): `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`. Get values via `supabase status` after
`npm run db:start` (see `supabase/docs/README.md`).

## Current state

`src/App.tsx` is a single placeholder route (`/`) that calls `getSupabase()`
on render (proves env wiring end-to-end) and renders a static "scaffold is
wired up" message. The full intended route table is documented as a comment
at the top of that file:

```
/login
/                                  (dashboard)
/warehouses                        (admin)
/branches                          (admin)
/items                             (admin)
/transactions
/transactions/new-input
/transactions/new-output
/transactions/:id
/email-parsing
/email-parsing/drafts/:id
/audit
```

## Planned architecture (not yet built)

- **`AuthContext`** — wraps `supabase.auth`, provides session/user +
  sign-in/out; a `RequireAuth` guard wraps protected routes.
- **`WarehouseContext`** — fetches the RLS-filtered warehouse list on
  login (admins see all, staff see only what `user_warehouse_access`
  grants them — this is the visible proof that RLS scoping works), holds
  `{ warehouses, selectedWarehouseId, setSelectedWarehouseId }` persisted
  to `localStorage`, feeds a `WarehouseSwitcher` in the top bar. Every
  warehouse-scoped page/query should read the selected warehouse from this
  context rather than re-deriving it.
- **Email parsing UI** — a paste page (raw text → calls the `parse-email`
  Edge Function) and a `DraftReviewPage` that lists each parsed line with
  an `ItemMatchPicker` (typeahead backed by the `match_item_by_name` RPC),
  blocking the commit action until every line has a `matched_item_id`, then
  calling the `commit_parsed_draft` RPC.
- **Admin CRUD** — warehouses, branches, items, and a
  `user_warehouse_access` management UI (build this early — it's what lets
  you grant test accounts warehouse access without hand-editing the DB).
- **Transactions & audit** — list/detail/new-input/new-output forms, an
  admin-gated "correct quantity" action calling the `override_line_quantity`
  RPC, a stock levels view, and an audit log page reading
  `quantity_override_audit_log`.

See the "Execution Plan" (Phases 2–5) in the original project plan for the
intended build order.

## Commands

```bash
npm run dev:web            # vite dev server, port 5173
npm run build:web          # production build -> apps/web/dist
npm run lint:web
```

## Verified

`npm run build:web` has produced a working production build
(`dist/index.html`, `dist/assets/index-*.css` ~5.7kB, `dist/assets/index-*.js`
~159.8kB). Full-app browser testing (login flow, warehouse switching, RLS
behavior as different roles) has not been done yet since those features
aren't built — do that once Phase 2+ pages exist.
