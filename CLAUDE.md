# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Restaurant warehouse inventory management MVP. Staff manage stock across
**multiple warehouses** (a user can be granted access to one or more via
`user_warehouse_access` — this is not a single shared warehouse), record
**input** (receiving) and **output** (dispatch-to-branch) transactions, and
review/commit order data extracted from pasted emails via a hybrid
rule-based + LLM parsing pipeline.

Stack: Supabase (Postgres/Auth/Edge Functions) + Vite/React/Tailwind/Shadcn
web app (static SPA, `HashRouter`, deployed to Netlify) + Expo/React Native
mobile app, in one npm-workspaces monorepo (`apps/*`, `packages/*`).

## Where to read more

Read the relevant doc **before** working in that part of the tree — each
covers schema/architecture decisions and the "why", not just the "what":

- **`README.md`** (repo root) — how to run the whole stack in dev, and how
  to deploy: Supabase (hosted project + migrations + Edge Function
  secrets), Netlify (web), and EAS builds for iOS/Android (mobile).
- **`supabase/docs/README.md`** — DB schema, RLS/access-control pattern
  (`is_admin()` / `has_warehouse_access()` + the security-definer
  "trampoline" pattern), the `apply_stock_delta` stock-integrity trigger,
  migration list, seed data, and both Edge Functions (`parse-email`'s
  rules→LLM-fallback pipeline, `inbound-email-webhook`'s stub design).
- **`apps/web/docs/README.md`** — Vite/HashRouter/Tailwind/Shadcn config
  choices, the Supabase client singleton, current scaffold state vs. the
  planned route table and `AuthContext`/`WarehouseContext` architecture.
- **`apps/mobile/docs/README.md`** — Expo Router + Metro monorepo config,
  why mobile's MVP scope is read-mostly-plus-one-write-path (new dispatch
  only), the AsyncStorage-backed Supabase client.

## Commands

```bash
npm install                # once, from repo root (npm workspaces)

# Supabase (requires Docker Desktop running)
npm run db:start           # supabase start
npm run db:reset           # applies all migrations + supabase/seed.sql
npm run types:generate     # regenerate packages/shared/src/database.types.ts
npm run functions:serve    # supabase functions serve (local Edge Functions)
npm run secrets:deploy     # push Edge Function secrets from .env / .env.local

# Web
npm run dev:web             # vite dev server, :5173
npm run build:web           # production build -> apps/web/dist
npm run lint:web

# Mobile
npm run dev:mobile          # expo start
```

No test suite exists yet. TypeScript is the current correctness check:
`npx tsc -p packages/shared --noEmit`, `npx tsc -p apps/web --noEmit` (or
`npm run build:web`), `npx tsc -p apps/mobile --noEmit`. Edge Functions are
Deno — `deno check` them from a directory **outside** the monorepo (Deno
otherwise tries to resolve the entire npm-workspaces dependency graph; see
the gotchas section in `supabase/docs/README.md`).

## High-level architecture

- **`packages/shared`** (`@inventory/shared`) — generated DB types
  (`database.types.ts`), hand-written domain types/enums mirroring the SQL
  schema, and `createInventoryClient()`, a platform-agnostic Supabase
  client factory (storage adapter differs: browser `localStorage` on web,
  `AsyncStorage` on mobile). Both apps import this as a real workspace
  package — that's why this is npm workspaces rather than the reference
  project's `--prefix` delegation style (which only had one app).
- **`supabase/`** — schema is the source of truth for business rules, not
  the apps: stock integrity (`apply_stock_delta` trigger + a `check
  (quantity_on_hand >= 0)` constraint), quantity-override auditing, and
  parsed-email-draft commit logic all live in Postgres functions, not
  application code, so no client (web, mobile, or a future automated
  inbound-email path) can bypass them.
- **`apps/web`** and **`apps/mobile`** — thin clients over the same schema
  and the same `@inventory/shared` package. Web is the full-featured admin
  + back-office surface (CRUD, email parsing review); mobile is scoped to
  floor-side stock lookup + new dispatch only (see `apps/mobile/docs`).

## Status

Root config, the full 34-migration schema + seed data, six Edge Functions
(`parse-email`, `inbound-email-webhook` stub, and four R2 presign
functions — `r2-presign-avatar`/`-item-image`/`-warehouse-image`/
`-branch-image`), and `packages/shared` exist. Both apps have a working
auth flow (config-driven sign-in via
`packages/shared/src/config/auth.config.ts`, plus password reset/change on
web) and profile management with Cloudflare R2 avatar upload
(presigned-URL pattern — see `supabase/docs/README.md`'s `r2-presign-avatar`
section for why direct client-side R2 credentials were deliberately
avoided). Web additionally has a full inventory dashboard (stock grid with
add/deduct actions), a transaction history page, and admin-gated CRUD pages
for products/warehouses/branches, each with its own R2 image upload — see
`apps/web/docs/README.md` for the page-by-page breakdown. Mobile still has
only the auth/profile shell (see `apps/mobile/docs/README.md`); its
warehouse/dispatch screens (Phase 6) are not built.

Migrations have been type/logic-reviewed and all Edge Functions typecheck
under Deno (including the AWS SDK v3 usage), and both apps typecheck/build
clean, but nothing in this environment has been executed end-to-end against
a running Postgres instance or exercised in a browser/simulator (Docker
Desktop wasn't available) — run `npm run db:reset` yourself and watch for
errors on first use, and a real R2 bucket/credentials are needed before any
image upload will work (see `.env.example` and the root `README.md`'s
deploy section). Email-parsing review UI and a `user_warehouse_access`
management screen are the main pieces of the original plan still
unbuilt on web.
