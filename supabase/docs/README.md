# Supabase — Database, Auth & Edge Functions

Backend for the warehouse inventory MVP: Postgres schema + RLS, an
email-parsing pipeline (two Deno Edge Functions), and a third Edge Function
that presigns Cloudflare R2 avatar uploads.

## Setup

```bash
# from repo root
npm run db:start   # supabase start -- requires Docker Desktop running
npm run db:reset    # applies all migrations + supabase/seed.sql
npm run types:generate  # regenerates packages/shared/src/database.types.ts
npm run secrets:deploy  # push R2_* / LLM_* from .env + .env.local to hosted Edge Functions
```

`supabase status` (after `db:start`) prints the local URL/keys to copy into
the repo-root `.env` (see `.env.example`).

Local ports (`supabase/config.toml`): API `54321`, Postgres `54322`, Studio
`54323`, Inbucket-equivalent SMTP `54324`.

Demo accounts from `seed.sql`: `admin@example.com` / `staff@example.com`,
password `Password123!`. Admin sees every warehouse via `is_admin()`; staff
is granted access to `WH-01` only via `user_warehouse_access`, to prove RLS
scoping works.

## Data model

Multi-warehouse, not single-shared-warehouse: each row in `warehouses` has
its own `stock_levels`, and a user is granted access to zero or more
warehouses via `user_warehouse_access` (many-to-many). `is_admin()` is a
separate global escape hatch — it is not "staff see only their own row",
it's genuine per-warehouse membership checked by
`has_warehouse_access(warehouse_id)`.

| Table | Purpose | Notes |
|---|---|---|
| `profiles` | Mirrors `auth.users` | Populated only by `private.handle_new_user()` trigger on `auth.users` insert — never client-inserted. `role` (`admin`/`staff`) is immutable to the owning user (enforced by a trigger) so a staff account can't self-promote. `phone`/`avatar_url` (migration `090028`) are self-service — a user can update their own via the existing `profiles_update_own_or_admin` policy, no RLS change needed. |
| `warehouses` | Independent stock-holding sites | Global table, admin-mutate / staff-read (`select` gated by `has_warehouse_access`). `image_url` added in `090033` for the Warehouses page. |
| `branches` | Restaurant locations that receive dispatches | Global table, admin-mutate / **any-authenticated-read** (`branches_select_any_authenticated`, `using (true)` — unlike warehouses there's no per-branch access grant, so every signed-in user can see the branch list). `contact_phone`/`contact_email` (from `090009`) and `image_url` (`090034`) back the Branches page. |
| `user_warehouse_access` | `(user_id, warehouse_id)` grants | The actual RLS scoping mechanism. Immutable rows — revoke = delete the row. |
| `items` | Catalog / SKUs | Global (shared across all warehouses). Trigram GIN index on `name` for fuzzy search. `unit_cost` (migration `090031`, nullable numeric) and `image_url` (`090032`) back the Products page's cost column and image upload. |
| `stock_levels` | `(warehouse_id, item_id)` → `quantity_on_hand` | **Maintained table, not a view.** Written only by the `apply_stock_delta` trigger — no direct grants to `authenticated`. `check (quantity_on_hand >= 0)` is the actual negative-stock guard. |
| `transactions` | Header for both receiving, dispatch, and generic corrections | Single table + `transaction_type` enum (`input`/`output`/`adjustment`, the third value added in `090029`) rather than separate tables. The `transactions_output_requires_branch` check (relaxed in `090030`) still requires `branch_id` only for `type = 'output'` — `adjustment` (e.g. the dashboard's "Deduct stock" action for damage/loss/count corrections) needs no branch. `status` is `posted`/`void` (corrections void, they don't delete). `source` is `manual`/`email_parsed`. |
| `transaction_lines` | Line items per transaction | `quantity > 0`. No direct `UPDATE` grant — corrections must go through `override_line_quantity()`. |
| `quantity_override_audit_log` | Append-only correction log | Only ever written by `private.override_line_quantity()`, in the same transaction as the correction — no code path can change a quantity without logging it. |
| `parsed_email_drafts` / `parsed_email_draft_lines` | Staging area for parsed emails | Parsed data **never** touches `stock_levels` until a human reviews and calls `commit_parsed_draft()`. |
| `private.email_parse_log` | Raw request/response per parse | `private` schema, service-role-only — no `anon`/`authenticated` grants at all. Best-effort insert (never blocks the parse response). |

## Access control pattern

Two `security definer stable` helpers avoid RLS self-recursion:

- `public.is_admin()` — `profiles.role = 'admin' and is_active`.
- `public.has_warehouse_access(warehouse_id)` — `is_admin() or exists(...user_warehouse_access...)`.

Every table follows a belt-and-suspenders style: `create policy ... using
(...) with check (...)`, **plus** explicit `revoke all ... from anon,
authenticated; grant ... to authenticated; grant all ... to service_role;`
after the policy block. `stock_levels`, `transaction_lines`, and
`quantity_override_audit_log` get **no** direct write grant to
`authenticated` at all — every write to them goes through a trigger or a
security-definer function.

### The trampoline pattern

For any write that needs both privilege *and* an authorization check, there
are two functions:

- `private.<fn>()` — `security definer`, does the actual privileged write. No grants to `anon`/`authenticated`; only callable from another `security definer` function or the service role.
- `public.<fn>()` — `security invoker`, checks the caller is authorized (`is_admin() or has_warehouse_access(...)`), validates inputs, then calls `private.<fn>()`. This is what gets `grant execute ... to authenticated`.

Used for:

- **`override_line_quantity(line_id, new_qty, reason)`** — locks the line row (`for update`), updates the quantity, inserts the audit row, all in one transaction. Rejects `new_qty <= 0` and empty `reason` before delegating.
- **`commit_parsed_draft(draft_id)`** — validates every draft line has a `matched_item_id` (raises listing the unresolved `line_index`es if not), inserts a real `transactions` + `transaction_lines` row (which re-triggers the stock trigger — no duplicated stock logic), marks the draft `committed`.

### Stock integrity: `apply_stock_delta`

`private.apply_stock_delta()` is an `after insert or delete or update of
quantity, item_id, transaction_id` trigger on `transaction_lines`
(`supabase/migrations/20260815090021_apply_stock_delta_trigger.sql`). It
computes a signed delta (`input` → `+`, `output` → `-`) for each affected
`(warehouse_id, item_id)` pair and applies it via a separate helper,
`private.upsert_stock_delta(warehouse_id, item_id, delta)`.

**That helper deliberately does *not* use `insert ... on conflict do
update`**, despite that being the obvious upsert idiom here. Postgres
validates a row's `check` constraints against the *proposed `VALUES`*
during the speculative-insert phase of an upsert, before it has even
resolved whether a conflict exists and `do update` will be used — so for a
negative delta (any `output` line), the speculative insert of a negative
`quantity_on_hand` fails the `>= 0` check immediately, regardless of how
much existing stock there is to correctly net against. In practice this
meant *every* output/dispatch line failed unconditionally, not just ones
that were actually over-drawing stock — caught via `seed.sql` reproducibly
failing on a single-row output insert against a table already holding a
sufficient, freshly-verified balance (see git history on this file for the
debugging trail). Instead, `upsert_stock_delta` tries an `UPDATE` first
(whose `SET` expression *is* validated against the final computed value,
with no such gotcha, and which takes a normal row lock so concurrent
writers to the same pair correctly serialize); if no row exists yet, it
`INSERT`s one (still correctly rejecting a negative starting value — e.g.
dispatching an item that was never received into that warehouse); if a
concurrent transaction wins the race to insert that same first row between
the `UPDATE` and `INSERT` attempts, it catches the `unique_violation` and
loops back to `UPDATE`. `apply_stock_delta`'s `UPDATE`-event handling
reverses the old line's effect against `old.item_id` first (via the same
helper), so it nets out correctly even if the item itself was changed on
the line.

### Fuzzy item matching: `match_item_by_name`

`public.match_item_by_name(query)` (migration `090015`) is a `pg_trgm`
similarity search over `items.name`, used both by the web app's item picker
and — conceptually mirrored, not literally shared — by the Edge Function's
in-process matcher (see below). One SQL implementation for interactive UI
lookups; a separate TS reimplementation for the parser so it isn't making a
per-line RPC round-trip while parsing a multi-line email.

## Migrations

`supabase/migrations/` — 37 files, one concern per file, timestamp-ordered
`20260815090001` → `090037` so enums/helpers precede their consumers:

```
090001 extensions               (pgcrypto, pg_trgm, citext; creates+locks down the `private` schema)
090002 enums                    (app_role, transaction_type, transaction_status, transaction_source, draft_status, parse_method)
090003 util_set_updated_at      (public.set_updated_at() trigger fn, reused by every updated_at column)
090004 profiles_table
090005 handle_new_user          (private.handle_new_user() trigger on auth.users)
090006 helper_is_admin
090007 profiles_rls             (+ private.enforce_profile_role_immutable())
090008 warehouses_table
090009 branches_table
090010 user_warehouse_access_table
090011 helper_has_warehouse_access
090012 warehouses_branches_access_rls
090013 items_table              (trigram GIN index on name)
090014 items_rls
090015 match_item_by_name
090016 stock_levels_table
090017 stock_levels_rls
090018 transactions_table
090019 transaction_lines_table
090020 transactions_lines_rls
090021 apply_stock_delta_trigger
090022 quantity_override_audit_log
090023 override_line_quantity_fn
090024 parsed_email_drafts_tables   (also adds the deferred FK transactions.draft_id -> parsed_email_drafts(id))
090025 parsed_email_drafts_rls
090026 commit_parsed_draft_fn
090027 email_parse_log_table
090028 profiles_add_phone_avatar   (adds profiles.phone, profiles.avatar_url -- self-service, no RLS change)
090029 add_adjustment_transaction_type   (transaction_type enum += 'adjustment'; own migration -- Postgres forbids using a new enum value in the same transaction that adds it)
090030 transactions_relax_branch_check   (transactions_output_requires_branch: only 'output' requires branch_id now, not 'adjustment')
090031 items_add_unit_cost         (items.unit_cost numeric(14,2), nullable -- feeds the dashboard's Total Cost column)
090032 items_add_image_url         (items.image_url text -- Products page image upload)
090033 warehouses_add_image_url    (warehouses.image_url text -- Warehouses page image upload)
090034 branches_add_image_url      (branches.image_url text -- Branches page image upload)
090035 transactions_delete_policy   (DELETE policy+grant on transactions/transaction_lines for warehouse-access users, not just admins; relaxes two FKs off transactions to on delete cascade/set null so the delete doesn't get blocked)
090036 drop_data_check_constraints  (drops every remaining data-validity CHECK constraint -- stock_levels/transaction_lines/transactions/parsed_email_drafts -- so a legitimate delete/adjustment can't be rejected by a stale invariant; RLS `with check` clauses are untouched)
090037 transaction_lines_import_fields   (transaction_lines.unit_price/line_total/import_row_hash, nullable, + a partial unique index on import_row_hash -- backs the Dashboard's XLSX stock-input importer: per-line receiving price and the duplicate-import hash check)
```

Add new schema changes as a new timestamped file — don't edit an applied
migration in place. `npm run db:diff` (`supabase db diff`) can draft a
migration from a manual Studio change.

`supabase/seed.sql` is dev-only (`[db.seed] sql_paths` in `config.toml`,
run automatically by `supabase db reset`) — 2 demo users, 2 warehouses, 3
branches, 15 items, one access grant, and 2 sample transactions (1 input, 1
output) so the stock/transactions/audit views have something to render
immediately.

## Edge Functions

### `parse-email` — the live hybrid parser

`supabase/functions/parse-email/`, called by the authenticated web client
with `{ raw_text, warehouse_id, branch_id?, type }`.

1. **Auth + authorization** — resolves the caller from their JWT, then calls
   the `has_warehouse_access` RPC as that user (not a hardcoded check) to
   confirm they can write to `warehouse_id`. `output` requires `branch_id`.
2. **Rule-based pass** (`rules.ts`) — five deterministic line patterns tried
   in priority order (most-specific first): SKU-prefixed
   (`[SKU-1234] Chicken breast qty: 20 kg`), tabular (tab or 2+ spaces as a
   column separator), `x`-suffix (`Chicken breast x20 kg`), dash-suffix
   (`Romaine lettuce - 5 box`), quantity-first (`5 boxes Roma tomatoes`).
   Every line gets a candidate even if unmatched (confidence 0), so the
   caller can see exactly what didn't parse.
3. **Confidence gate** — `RULE_CONFIDENCE_THRESHOLD = 0.75`. The rule-based
   result is used only if **every** line matched a pattern (`fullCoverage`)
   *and* the average item-match confidence clears the threshold.
4. **LLM fallback** (`llm.ts`) — provider-agnostic; `LLM_PROVIDER` env var
   selects `anthropic` / `openai` / `mock` (default `mock`, for local dev
   without a real API key — it echoes each line back as a low-confidence,
   unresolved candidate for manual review). Only this file knows vendor
   request/response shapes; swapping providers touches one file.
5. **Item matching** (`matching.ts`) — every candidate line (from either
   path) is resolved against the live `items` catalog via
   `bigramSimilarity()`, a dependency-free Dice-coefficient over character
   bigrams — an in-process approximation of `pg_trgm`'s `similarity()`,
   kept conceptually (not literally) in sync with `match_item_by_name.sql`.
   An exact case-insensitive SKU match short-circuits to score `1`.
   `MATCH_CONFIDENCE_THRESHOLD = 0.5` — below that, `matched_item_id` stays
   `null` and the line is flagged `needs_manual_mapping`.
6. **Write draft** — a service-role client inserts `parsed_email_drafts` +
   `parsed_email_draft_lines` (bypassing RLS deliberately: the access check
   in step 1 already established the caller's authorization; `created_by`
   records who actually requested it). Also best-effort logs to
   `email_parse_log` (failure there never blocks the response).
7. **Response** — `{ draft_id, parse_method, confidence, line_count,
   needs_manual_mapping_count }`. The web app's review UI then lets a human
   fix unmatched lines before calling the `commit_parsed_draft` RPC.

Run locally: `npm run functions:serve` (`supabase functions serve`), then
`curl` it with a bearer token from a logged-in test user.

### `inbound-email-webhook` — architectural stub, not implemented

`supabase/functions/inbound-email-webhook/index.ts` always returns `501`.
`verify_jwt = false` for this function in `config.toml` (a real webhook call
from a mail provider has no user session). The file's header comment is the
design doc for building this out later: verify the request came from the
provider (SendGrid Inbound Parse signs requests; an IMAP poller would call
in on a schedule with a service-role token instead), resolve `warehouse_id`
from the sender address via a not-yet-created `email_routing_rules` table,
run the **same** `rules.ts`/`matching.ts`/`llm.ts` modules the manual path
uses (so manual and automated parsing never diverge), and either
auto-`commit_parsed_draft` when confidence is very high with zero unmatched
lines, or leave the draft in the same review queue humans already use.

### `r2-presign-avatar` — Cloudflare R2 upload presigning

`supabase/functions/r2-presign-avatar/index.ts`, called by the
authenticated web/mobile client with `{ contentType, fileExt }` before an
avatar upload. This is the **only** place R2 credentials are used —
deliberately not the client — because a presigned-URL flow was chosen over
having the browser/app hold the R2 secret key directly (which would let
any user extract it from the bundle and get write/delete access to the
whole bucket).

1. Validates `contentType`/`fileExt` against an image whitelist (jpeg/png/webp).
2. Resolves the caller via their JWT (`createUserClient(req).auth.getUser()`,
   same pattern as `parse-email`).
3. Builds `key = avatars/${userId}/${uuid}.${ext}`.
4. Uses the **AWS SDK v3 S3Client** (`npm:@aws-sdk/client-s3` +
   `npm:@aws-sdk/s3-request-presigner`) pointed at
   `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` (`region: "auto"`)
   to mint a `PutObjectCommand` presigned URL, 5-minute expiry.
5. Returns `{ uploadUrl, publicUrl, key }`.

The client then does a bare `fetch(uploadUrl, { method: "PUT", body })` —
see `packages/shared/src/storage/r2.ts`'s `uploadAvatarImage()`, the
platform-shared utility both apps call.

Needs five env vars **not** auto-injected by the Supabase CLI:
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
`R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL` (see `.env.example`). Local dev:
`npm run functions:serve` now passes `--env-file .env` for this reason.
Hosted: `npm run secrets:deploy` (reads `.env` then `.env.local`; needs
`npx supabase login` or `SUPABASE_ACCESS_TOKEN` — the project service-role
key cannot set Management API secrets).

**Manual Cloudflare setup this function assumes already exists** (not
automated by anything in this repo):
1. An R2 bucket + a scoped API token (Account → R2 → Manage API Tokens).
2. Public read access on the bucket (R2's "Public Development URL" or a
   connected custom domain) — the presigned URL only covers the `PutObject`
   upload, not public `GET`s at `R2_PUBLIC_BASE_URL`.
3. A CORS policy on the bucket allowing `PUT`/`Content-Type` from the web
   app's origin(s) — the browser's direct `fetch(uploadUrl, {method:'PUT'})`
   is blocked without it. Mobile's RN fetch isn't subject to browser CORS,
   so this step matters for web only.

### `r2-presign-item-image` — product image upload presigning

`supabase/functions/r2-presign-item-image/index.ts`, called by the Products
page before uploading a product image. Same presigned-URL rationale and
flow as `r2-presign-avatar` above, with two differences:

1. **Admin-gated.** After resolving the caller via their JWT, it also calls
   the `is_admin()` RPC and returns 403 if the caller isn't an admin —
   unlike avatars (everyone manages their own), only admins can create/edit
   `items` per that table's RLS policies, so presigning enforces the same
   rule instead of relying on the client to behave.
2. **Key** is `items/${uuid}.${ext}` rather than `avatars/${userId}/${uuid}.${ext}`
   — items have no natural per-row "caller's own id" the way a user has
   `auth.uid()`.

Same five `R2_*` env vars, same bucket, and the same manual Cloudflare
prerequisites as `r2-presign-avatar` — nothing new to configure. Client
side: `packages/shared/src/storage/r2.ts`'s `uploadItemImage()`.

### `r2-presign-warehouse-image` — warehouse image upload presigning

`supabase/functions/r2-presign-warehouse-image/index.ts`, called by the
Warehouses page before uploading a warehouse image. Same shape as
`r2-presign-item-image` above: admin-gated via the `is_admin()` RPC
(matching `warehouses_insert_admin_only`/`warehouses_update_admin_only`),
same five `R2_*` env vars and Cloudflare prerequisites — the only
difference is the key, `warehouses/${uuid}.${ext}`. Client side:
`packages/shared/src/storage/r2.ts`'s `uploadWarehouseImage()`.

### `r2-presign-branch-image` — branch image upload presigning

`supabase/functions/r2-presign-branch-image/index.ts`, called by the
Branches page before uploading a branch image. Same shape as
`r2-presign-warehouse-image` above: admin-gated via the `is_admin()` RPC
(matching `branches_insert_admin_only`/`branches_update_admin_only`), same
five `R2_*` env vars and Cloudflare prerequisites — the only difference is
the key, `branches/${uuid}.${ext}`. Client side:
`packages/shared/src/storage/r2.ts`'s `uploadBranchImage()`.

### `_shared/`

`cors.ts` (`handleCors(req)`), `response.ts` (`jsonResponse`,
`errorResponse`), `supabase.ts` (`createServiceClient()` for privileged
writes, `createUserClient(req)` which forwards the caller's `Authorization`
header so RLS applies as that user).

## Gotchas encountered during scaffolding

- **`config.toml` schema drifts between CLI versions.** This repo's config
  targets CLI `2.114.0`: `major_version = 17` under `[db]`, `[local_smtp]`
  (not `[inbucket]`), a `[db.migrations]` section. If `supabase start`
  complains about unknown keys, diff against a freshly `supabase init`-ed
  config for your installed CLI version.
- **`deno check` run inside this monorepo tries to resolve the entire
  workspace dependency graph** (all of Expo/React Native's transitive
  deps), because Deno auto-detects the nearest ancestor `package.json` with
  a `workspaces` field. Workaround: copy `supabase/functions` to a
  directory outside the monorepo before running `deno check` against it.
- **Docker Desktop must be running** before `supabase start` / `db:reset`
  will work at all (`npipe:////./pipe/dockerDesktopLinuxEngine` connection
  errors otherwise on Windows). Without Docker available, `090021`'s
  original `apply_stock_delta` trigger design was instead debugged and
  reproduced statement-by-statement directly in Studio's SQL editor against
  a manually truncated database (see git history on that migration) — that
  process found and fixed a real bug (see "Stock integrity" above), not a
  seed-data or ordering issue. The rest of the schema (all 28 migrations)
  has been typechecked via `deno check` on the Edge Functions and
  read-reviewed but still has **not been executed end-to-end** as an actual
  `supabase db reset` run — do that yourself once Docker is available and
  watch for errors the first time, since manual piecewise Studio testing
  doesn't exercise migration application order the way `db reset` does.
