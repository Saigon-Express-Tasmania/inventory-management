# Web App — Vite + React + Tailwind + Shadcn

Static SPA, built locally and deployed as a static `dist/` to Netlify (see
root `netlify.toml`). Auth, profile/avatar management, the inventory
dashboard (with add/deduct-stock actions), transaction history, and admin
CRUD for products/warehouses/branches are all built (see "Current state"
below). Only email-parsing review UI and a `user_warehouse_access`
management screen remain — see "Planned architecture" below.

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

All routes live in `src/App.tsx` (`HashRouter` + `AuthProvider`):

```
/login            SignInPage        -- config-driven (see auth.config.ts below); redirects to / if already signed in
/reset-password   ResetPasswordPage -- landing page for the "forgot password" email link (Supabase recovery session)
/                 DashboardPage     -- inventory table: SKU x warehouse stock grid, behind RequireAuth + DashboardLayout
/transactions     TransactionsPage -- paginated/filterable input+output+adjustment log
/products         ProductsPage     -- item catalog CRUD (admin-gated writes)
/warehouses       WarehousesPage   -- warehouse CRUD (admin-gated writes)
/branches         BranchesPage     -- branch CRUD (admin-gated writes)
/profile          ProfilePage      -- edit full_name/phone, avatar upload via R2, change/reset password
/settings         SettingsPage     -- placeholder only
```

### Auth & shell

- **`src/context/AuthContext.tsx`** — `AuthProvider`/`useAuth()`. Tracks
  `session`/`user`/`profile` (the last via `@inventory/shared`'s
  `fetchProfile`), subscribes to `onAuthStateChange`, exposes
  `signInWithPassword`, `signInWithOAuth`, `signOut`, `refreshProfile`.
  `profile.role` (`"admin" | "staff"`) is the single source of truth every
  admin-gated page below reads from — there is no separate permissions
  table on the client.
- **`src/components/RequireAuth.tsx`** — route guard; shows a loading state
  while the initial session check is in flight (avoids a flash-redirect to
  `/login`), otherwise `<Outlet/>` or `<Navigate to="/login"/>`.
- **`src/layouts/DashboardLayout.tsx`** + **`src/components/UserMenu.tsx`**
  — top bar with nav links (`NAV_LINKS` array — add new top-level pages
  there) and an avatar `DropdownMenu` (Profile/Settings/Logout) built on
  hand-authored shadcn-style primitives (see below).

### Dashboard (`src/pages/DashboardPage.tsx`)

The inventory grid: one row per active item, one column per active
warehouse (`fetchInventoryOverview` — items/warehouses/stock_levels fetched
in parallel, then pivoted client-side into `Map<itemId, Map<warehouseId,
qty>>`). Warehouse column headers cycle through five background colors
(`WAREHOUSE_HEADER_COLORS`) so an arbitrary number of warehouses stay
visually distinct. Each row: a 48px item-image thumbnail (or a muted
placeholder square) next to the name — this is what makes the rows taller
than a plain data table — a stock-quantity `Badge` per warehouse
(color-coded red/amber/green via `stockBadgeVariant`, comparing against the
item's `reorder_point`) that links into `/transactions` pre-filtered by
that item+warehouse, a `Unit Cost` / `Total Cost` column pair (`unit_cost *
quantity` summed across warehouses, from migration `090031`), and per-row
**Add stock** / **Deduct stock** actions (`StockActionDialog`, below).
Filters/Export buttons are present but not wired up yet.

**Import** button → `src/components/import/ImportWizard.tsx` — an XLSX
stock-input importer, driven by a small state machine
(`mapping → warehouse → duplicates? → progress`) over four dialogs in
`src/components/import/`. `src/lib/import/` holds the pure logic:
`parseWorkbook.ts` skips leading blank rows/columns to find the real header
row (`XLSX.read(..., { cellDates: true })` + `sheet_to_json(sheet, {header:
1, defval: null, blankrows: false})`), `columnMapping.ts` guesses which
column is `SUPPLIER`/`DATE`/`TIME`/`PRODUCT_NAME`/`QTY`/`PRICE`/`TOTAL` from
header text or a data-sniffed fallback (user confirms/overrides in
`ColumnMappingDialog`), `resolveRows.ts` + `dateTime.ts` coerce and combine
each row, and `rowHash.ts` hashes each row's input data (`crypto.subtle`,
SHA-256) for the duplicate pre-check (`findExistingImportRowHashes`,
against `transaction_lines.import_row_hash` — migration `090037`). Rows
sharing the same (supplier, date, time) are grouped into one multi-line
`transactions` row, and every group in the file is written via
`createImportTransactionsBatch` in chunks of 200 (two bulk
insert-and-`.select("id")` requests per chunk — one for the `transactions`
rows, one for all their `transaction_lines` once ids come back — instead of
two requests per group) rather than one transaction per spreadsheet row. A
product name with no case-insensitive match in the loaded catalog gets a
new `items` row, batch-created up front via `createImportItemsBatch`
(admin-only per RLS) with a generated `IMP-<slug>` SKU and a placeholder
`unit` — the sheet has no unit column. Rows with a usable price also feed a
quantity-weighted average per item that's written back onto `items.unit_cost`
via `updateItemsUnitCostBatch` once the import finishes, so the Dashboard's
Unit Cost/Total Cost columns populate for stock brought in this way.

**`src/components/StockActionDialog.tsx`** — one dialog component for both
directions (`mode: "add" | "deduct"`): warehouse picker, quantity, a
required free-text reason, and (add-only) an optional supplier name. Calls
`createStockTransaction` with `type: "input"` for add or `type:
"adjustment"` for deduct — deduct deliberately does **not** use `"output"`
(that type is reserved for branch dispatch and requires a `branch_id`;
generic write-offs/corrections from the dashboard have no branch).

### Transactions (`src/pages/TransactionsPage.tsx`)

Read-only log, one row per `transaction_lines` row joined up to its parent
transaction/item/warehouse/branch (`fetchTransactionLines`). URL-search-param
state for everything (`warehouse`, `item`, `from`/`to` date range, `page`,
`perPage`) so filtered/paginated views are shareable links and the
Dashboard's per-cell links land pre-filtered. A `Details` column shows
supplier (input), branch (output), or reason (adjustment) depending on
`transaction.type`; a truncated `notes` field becomes a `Tooltip` on hover.

### Products / Warehouses / Branches (admin CRUD pages)

All three follow one shape — `ProductsPage.tsx`, `WarehousesPage.tsx`,
`BranchesPage.tsx` plus their matching `*FormDialog.tsx` components:

- `const isAdmin = useAuth().profile?.role === "admin"` gates the "+ Add"
  button, the Actions column, and (Products only) Delete — mirrors each
  table's RLS (`insert`/`update`/`delete` are `is_admin()`-only; `select`
  is open, so staff always see a read-only list, never a 403).
- URL-search-param pagination (`page`/`perPage`, options `10/25/50/100`,
  default `25`) via `useSearchParams` + a local `updateParams()` helper —
  identical pattern across all three pages and `TransactionsPage`.
- A shared `*FormDialog` component (`mode: "create" | "edit"`) handles both
  add and edit in one controlled `Dialog`: text fields, an image picker
  (square preview + hidden file input + "Change image" button, uploading
  immediately on selection — same UX as `ProfilePage`'s avatar), and a Save
  button that calls `createX`/`updateX` from `@inventory/shared`.
- **No delete action on Products, Warehouses, or Branches CRUD pages**
  except Products (which has one, guarded by an `AlertDialog` confirmation
  and a friendly message on FK-violation — "this item has transaction
  history, mark it inactive instead"). Warehouses and Branches are
  **deactivate-only**: `transactions.warehouse_id`/`branch_id` and
  `parsed_email_drafts.warehouse_id`/`branch_id` have no `on delete
  cascade`, so a hard delete would fail as soon as any transaction
  references the row — the `is_active` checkbox in the same form dialog is
  the only way to retire one.
- Products additionally has SKU/description/unit/category/reorder point
  &qty/unit cost fields and a delete-with-`AlertDialog` flow
  (`ItemFormDialog.tsx`, `apps/web/src/components/ui/alert-dialog.tsx` — a
  hand-authored wrapper over `radix-ui/alert-dialog`, styled like
  `dialog.tsx`). Branches additionally has `contact_phone`/`contact_email`
  fields (`BranchFormDialog.tsx`) and its list is visible to **all**
  authenticated users, not just those with warehouse access (see the RLS
  note in `supabase/docs/README.md`'s `branches` row) — this doesn't change
  the page, since non-admins already got a read-only view either way.

Each page's image column reads `image_url` and falls back to a muted
placeholder square when null; each upload flow has its own R2-presigning
Edge Function (`r2-presign-item-image` / `-warehouse-image` /
`-branch-image`) and `@inventory/shared` uploader function
(`uploadItemImage` / `uploadWarehouseImage` / `uploadBranchImage`) — see
`supabase/docs/README.md`'s Edge Functions section for why these are
separate, admin-gated functions rather than one parameterized one.

### Profile & security (`src/pages/ProfilePage.tsx`)

Three cards: avatar upload (immediate-on-select, same R2 pattern as
item/warehouse/branch images but self-service — no admin gate, `avatars/
{userId}/{uuid}.{ext}` key), a full_name/phone form (explicit Save), and a
Security card with **`ChangePasswordDialog`** (re-verifies the current
password via `signInWithPassword` before calling `auth.updateUser`) and a
"Forgot password?" button (`auth.resetPasswordForEmail`, redirecting to
`/#/reset-password`). **`src/pages/ResetPasswordPage.tsx`** is the landing
page for that email link — Supabase's redirect establishes a recovery
session automatically (picked up by `AuthContext` the same as any other
session), and the page just asks for + sets a new password via
`auth.updateUser`.

## Sign-in config

`packages/shared/src/config/auth.config.ts` exports `authConfig` — the
single source of truth for which sign-in methods render, shared with
mobile so the two UIs can never drift. `SignInPage` reads
`enableEmailPasswordLogin`/`enableGoogleLogin`/`enableAppleLogin` directly;
flipping a flag only controls the button — the corresponding
`supabase/config.toml` `[auth.external.*]` provider must also be `enabled`
(with real OAuth credentials) or `signInWithOAuth` throws at runtime.

## UI primitives

`src/components/ui/{button,card,input,label,avatar,dropdown-menu,dialog,
alert-dialog,select,table,badge,tooltip}.tsx` are hand-authored shadcn
"new-york"-style components (not generated by the shadcn CLI — no registry
network access assumed), built directly on the `radix-ui` meta-package's
per-primitive subpath exports (e.g. `radix-ui/avatar`,
`radix-ui/dropdown-menu`, `radix-ui/alert-dialog`) plus
`class-variance-authority` and `cn()`. Note `radix-ui` resolves to
`apps/web/node_modules/radix-ui` in this workspace (not hoisted to the repo
root) — that's expected. `badge.tsx`'s variants include `success`/`warning`
(beyond shadcn's stock set) for the Dashboard's stock-level badges and the
CRUD pages' Active/Inactive badges. Tailwind v4's color/radius utilities
(`bg-primary`, `ring-ring`, etc.) are generated from the CSS custom
properties in `src/styles/index.css` via an `@theme inline` block — add new
tokens there, not in a `tailwind.config.js` (v4 is CSS-first, none exists).

## Planned architecture (not yet built)

- **`user_warehouse_access` management UI** — currently the only way to
  grant/revoke a staff account's warehouse access is hand-editing the DB
  (Studio or `psql`). Worth building early once more test accounts are
  needed, since it's what proves RLS scoping without manual SQL.
- **`WarehouseContext` / warehouse switcher** — none of the built pages
  scope themselves to a single "currently selected" warehouse yet (the
  Dashboard shows all warehouses as columns; Transactions/dispatch use an
  explicit per-action warehouse picker instead). Add this if a page needs
  an implicit "current warehouse" later.
- **Email parsing UI** — a paste page (raw text → calls the `parse-email`
  Edge Function, already implemented server-side — see
  `supabase/docs/README.md`) and a `DraftReviewPage` that lists each parsed
  line with an `ItemMatchPicker` (typeahead backed by the
  `match_item_by_name` RPC), blocking the commit action until every line
  has a `matched_item_id`, then calling the `commit_parsed_draft` RPC.
- **Output/dispatch transaction form** — `createStockTransaction` currently
  only exposes `input`/`adjustment` (see `StockActionDialog` above); a
  branch-dispatch (`output`) flow needs a branch picker and isn't built on
  web yet (dispatch is mobile's one write path per `apps/mobile/docs`, but
  a web equivalent may still be wanted for back-office use).
- **Quantity-override / audit log UI** — the `override_line_quantity` RPC
  and `quantity_override_audit_log` table exist server-side
  (`supabase/docs/README.md`) but there's no admin-gated "correct this
  line's quantity" action or audit log viewer on any page yet.

## Commands

```bash
npm run dev:web            # vite dev server, port 5173
npm run build:web          # production build -> apps/web/dist
npm run lint:web
```

## Verified

`npm run build:web` produces a working production build; `npx tsc -p
apps/web --noEmit` (rebuild `packages/shared` first — see the root
README's "Common gotchas") typechecks clean end to end, including all four
CRUD pages and their R2 upload flows. **Not yet browser-tested** — nothing
in this app (sign-in, dashboard stock actions, transactions, product/
warehouse/branch CRUD, avatar/image uploads) has been exercised against a
running local Supabase + R2 bucket in this environment. Run `npm run
db:reset` and `npm run dev:web` yourself, with real `R2_*` secrets in
`.env` (see `supabase/docs/README.md` and the root README's deploy
section), and click through each page — especially the admin-vs-staff
gating (sign in as both seeded demo accounts and confirm staff never sees
Add/Edit/Delete controls) and the image upload round-trip.
