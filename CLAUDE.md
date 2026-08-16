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

Root config, the full 28-migration schema + seed data, three Edge Functions
(`parse-email`, `inbound-email-webhook` stub, `r2-presign-avatar`), and
`packages/shared` exist. Both apps now have a working auth flow
(config-driven sign-in via `packages/shared/src/config/auth.config.ts`), a
dashboard shell with an avatar menu, and profile management with
Cloudflare R2 avatar upload (presigned-URL pattern — see
`supabase/docs/README.md`'s `r2-presign-avatar` section for why direct
client-side R2 credentials were deliberately avoided). Migrations have
been type/logic-reviewed and all Edge Functions typecheck under Deno
(including the new AWS SDK v3 usage), and both apps typecheck/build clean,
but nothing has been executed end-to-end against a running Postgres
instance in this environment (Docker Desktop wasn't running) — run
`npm run db:reset` yourself and watch for errors on first use, and a real
R2 bucket/credentials are needed before avatar upload will work (see
`.env.example`). Warehouse/branch/item/transaction/email-parsing CRUD UI
for both apps is not yet built.
