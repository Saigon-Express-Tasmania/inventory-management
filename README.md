# Warehouse Inventory Management

Restaurant warehouse inventory management MVP. Staff manage stock across
multiple warehouses, record input (receiving) and output (dispatch-to-branch)
transactions, and review/commit order data extracted from pasted emails via a
hybrid rule-based + LLM parsing pipeline.

Stack: Supabase (Postgres/Auth/Edge Functions) + Vite/React/Tailwind/Shadcn
web app (deployed to Netlify) + Expo/React Native mobile app, in one
npm-workspaces monorepo (`apps/*`, `packages/*`).

For schema/architecture decisions and the "why" behind each part of the
tree, see:

- [`supabase/docs/README.md`](supabase/docs/README.md) — DB schema, RLS,
  triggers, migrations, seed data, Edge Functions.
- [`apps/web/docs/README.md`](apps/web/docs/README.md) — pages, components,
  routing, config choices.
- [`apps/mobile/docs/README.md`](apps/mobile/docs/README.md) — Expo Router
  setup, MVP scope, config choices.
- [`CLAUDE.md`](CLAUDE.md) — project overview and current build status.

## Prerequisites

- **Node.js >= 20** and npm (npm workspaces — no separate package manager).
- **Docker Desktop**, running, for local Supabase (`supabase start` runs
  Postgres/Auth/Storage/Studio as containers).
- **Supabase CLI** on your `PATH` — the root `package.json` scripts call
  `supabase` directly (not via `npx`), so it must be installed, not just
  available as a one-off `npx` download:
  - Windows: `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git && scoop install supabase`
  - macOS/Linux: `brew install supabase/tap/supabase`
  - Otherwise: see the [Supabase CLI install docs](https://supabase.com/docs/guides/cli/getting-started) (npm's global install is blocked by the CLI itself on most platforms — this repo intentionally has no local devDependency on it).
- **Expo CLI** — no separate install needed; `npx expo`/`npm run dev:mobile`
  fetch it on demand. For iOS/Android builds you'll also want an
  [Expo Application Services (EAS)](https://expo.dev/eas) account and the
  `eas-cli` (`npm install -g eas-cli`).

## Dev setup

```bash
# 1. Install once, from repo root (npm workspaces link apps/* <-> packages/*)
npm install

# 2. Start local Supabase (Docker Desktop must already be running)
npm run db:start

# 3. Copy env template and fill in local values
cp .env.example .env
supabase status   # prints API URL + anon/publishable key -- paste into .env
#   -> VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY
#   -> EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
# Leave LLM_PROVIDER=mock and the R2_* vars blank for now -- see "Optional
# local extras" below for what needs them.

# 4. Apply the schema + seed data
npm run db:reset

# 5. Generate TypeScript types from the now-live schema
npm run types:generate

# 6. Run an app
npm run dev:web       # http://localhost:5173
npm run dev:mobile    # Expo CLI -- press `i`/`a`, or scan the QR code with Expo Go
```

Demo accounts from `supabase/seed.sql`: `admin@example.com` /
`staff@example.com`, both password `Password123!`. Admin sees every
warehouse; staff is granted access to `WH-01` only (proves RLS scoping —
see `supabase/docs/README.md`).

### Optional local extras

- **Edge Functions** (`parse-email`, the R2 image-presign functions):
  `npm run functions:serve`. `LLM_PROVIDER=mock` (the `.env.example`
  default) exercises the email-parse fallback path without a real LLM key.
  Avatar/product/warehouse/branch image upload needs a real Cloudflare R2
  bucket — see "Cloudflare R2 setup" under Deploy below; without it,
  presigning returns a "R2 is not configured" error, which is expected and
  fine while you're not testing image upload.
- **A real LLM key** (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY` +
  `LLM_PROVIDER=anthropic|openai`) only matters for the email-parsing
  fallback path — most manual testing doesn't need it.

### Common gotchas

- **`packages/shared` types go stale.** It's a TypeScript composite
  project; after editing anything under `packages/shared/src`, run `npx tsc
  -b packages/shared` before `apps/web`'s `tsc --noEmit` (or your editor)
  will see the fresh types. If types still look wrong, delete
  `apps/web/tsconfig.tsbuildinfo` and re-run.
- **`deno check` on an Edge Function must run outside this monorepo.**
  Deno auto-detects the nearest ancestor `package.json` with a `workspaces`
  field and tries to resolve the *entire* dependency graph (including
  Expo/React Native). Copy `supabase/functions/<fn>` (+ `_shared/`) to a
  temp directory outside the repo first.
- **Docker Desktop must be running** before `supabase start`/`db:reset` —
  otherwise you'll see a `dockerDesktopLinuxEngine` pipe-connection error.
- **`db.reset` re-applies every migration + reseeds** — it's meant for
  local dev, not a hosted project (see Deploy below for hosted migrations).

## Deploy

### Supabase (hosted project)

1. Create a project at [supabase.com](https://supabase.com/dashboard), or
   `npx supabase projects create`.
2. Link this repo to it: `npx supabase login`, then `npx supabase link
   --project-ref <your-project-ref>` (find the ref in the project's Studio
   URL or Settings → General).
3. Push the schema: `npx supabase db push` (applies every migration under
   `supabase/migrations/` in order — it does **not** run `seed.sql`, which
   is dev-only per `supabase/config.toml`'s `[db.seed]` block; seed your
   hosted project manually/via Studio if you want demo data there too).
4. Deploy the Edge Functions: `npx supabase functions deploy` (all of them)
   or `npx supabase functions deploy <name>` for one at a time —
   `parse-email`, `inbound-email-webhook`, `r2-presign-avatar`,
   `r2-presign-item-image`, `r2-presign-warehouse-image`,
   `r2-presign-branch-image`.
5. Push Edge Function secrets (`LLM_*`, `R2_*` — never auto-injected):
   fill them into `.env`/`.env.local` at repo root, then `npm run
   secrets:deploy`. This needs either `npx supabase login` (interactive) or
   a `SUPABASE_ACCESS_TOKEN` (personal access token from
   [supabase.com/dashboard/account/tokens](https://supabase.com/dashboard/account/tokens))
   in `.env.local` — the project's service-role key alone can't call the
   Management API that sets secrets. `npm run secrets:deploy -- --dry-run`
   previews what would be sent without sending it.
6. Point your deployed web/mobile builds at the hosted project by setting
   `VITE_SUPABASE_URL`/`VITE_SUPABASE_PUBLISHABLE_KEY` (web) and
   `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   (mobile) — see the Netlify and EAS sections below for where those go
   per-platform.

**Cloudflare R2 setup** (needed before any avatar/product/warehouse/branch
image upload works, local or hosted — see `supabase/docs/README.md`'s
`r2-presign-avatar` section for the full rationale):

1. Create an R2 bucket and a scoped API token (Cloudflare dashboard →
   Account → R2 → Manage API Tokens) → gives you `R2_ACCOUNT_ID`,
   `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
2. Enable public read access on the bucket (R2's "Public Development URL",
   or a connected custom domain) → gives you `R2_PUBLIC_BASE_URL`. The
   presigned URL these Edge Functions mint only covers the `PutObject`
   upload, not public `GET`s.
3. Add a CORS policy on the bucket allowing `PUT`/`Content-Type` from your
   web app's origin(s) (`http://localhost:5173` for dev, your Netlify
   domain for prod) — without it, the browser's direct
   `fetch(uploadUrl, {method:'PUT'})` is blocked. Mobile's React Native
   fetch isn't subject to browser CORS, so this step is web-only.
4. Fill `R2_BUCKET_NAME` plus the four values above into `.env`, then
   `npm run secrets:deploy` (hosted) or just re-run `npm run
   functions:serve` (local — it passes `--env-file .env` already).

### Netlify (web)

The repo root already has `netlify.toml` configured (`base: apps/web`,
`command: npm run build`, `publish: dist`, `NODE_VERSION: 20`), and the web
app uses `HashRouter` specifically so a static Netlify deploy needs **no**
SPA-fallback redirect rule.

1. In Netlify, "Add new site" → "Import an existing project" → point it at
   this repo. It should auto-detect the `netlify.toml` settings (build
   command / publish directory / base directory) — no manual override
   needed.
2. Set environment variables (Site configuration → Environment variables):
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, pointed at your
   **hosted** Supabase project (from `supabase status` after linking, or
   the project's Settings → API page).
3. Trigger a deploy (push to the connected branch, or "Trigger deploy" in
   the Netlify UI). `npm run build:web` runs locally first if you want to
   sanity-check the production build before pushing.
4. If you ever switch the client router from `HashRouter` to
   `BrowserRouter`, uncomment the `[[redirects]]` block already left in
   `netlify.toml` (`/* -> /index.html`, status 200) — until then it's
   deliberately inert.

### Mobile (iOS / Android via EAS)

No `eas.json` exists yet in this repo — it's created by the one-time
`eas build:configure` step below, which is safe to run even without an
Apple/Google developer account yet (device builds need one; you can still
configure and build simulator/emulator binaries without it).

```bash
npm install -g eas-cli        # once, globally
cd apps/mobile
eas login                     # creates/logs into a free expo.dev account
eas build:configure           # writes apps/mobile/eas.json, links the project to EAS
```

Set the mobile env vars EAS builds need (`EXPO_PUBLIC_SUPABASE_URL`,
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, pointed at your hosted Supabase
project) either in `eas.json`'s per-profile `env` block or as [EAS
secrets](https://docs.expo.dev/build-reference/variables/) (`eas env:create`)
— a local `.env` at repo root is only read by `expo start`, not by a cloud
EAS build.

```bash
# iOS (needs an Apple Developer account for a device build; EAS can build
# an iOS Simulator binary without one via --profile with "simulator": true)
eas build --platform ios

# Android (EAS can generate/manage the signing keystore for you the first
# time -- accept that prompt unless you already have one to upload)
eas build --platform android
```

Both commands build in Expo's cloud and print a download link/QR code when
done (`.ipa` for iOS, `.apk`/`.aab` for Android). To submit to the App
Store / Play Store afterward: `eas submit --platform ios` / `--platform
android` (needs App Store Connect / Play Console credentials — see [EAS
Submit docs](https://docs.expo.dev/submit/introduction/)).

**Local builds without EAS** (no cloud dependency, needs Xcode on macOS
for iOS or Android Studio for Android): `npx expo prebuild` generates
native `ios/`/`android/` projects from `app.config.ts`, then open
`apps/mobile/ios/*.xcworkspace` in Xcode or `apps/mobile/android` in
Android Studio and build/run as normal. This is a one-way step for local
experimentation — EAS builds don't need `prebuild` run first, it manages
the native projects itself.

## Commands reference

```bash
npm install                # once, from repo root

# Supabase (local, requires Docker Desktop)
npm run db:start           # supabase start
npm run db:stop            # supabase stop
npm run db:reset           # applies all migrations + supabase/seed.sql
npm run db:diff            # supabase db diff -- draft a migration from a manual Studio change
npm run types:generate     # regenerate packages/shared/src/database.types.ts
npm run functions:serve    # supabase functions serve (local Edge Functions)
npm run secrets:deploy     # push Edge Function secrets from .env/.env.local to the hosted project

# Web
npm run dev:web             # vite dev server, :5173
npm run build:web           # production build -> apps/web/dist
npm run lint:web

# Mobile
npm run dev:mobile          # expo start
```

No test suite exists yet. TypeScript is the current correctness check:
`npx tsc -p packages/shared --noEmit`, `npx tsc -p apps/web --noEmit` (or
`npm run build:web`), `npx tsc -p apps/mobile --noEmit`.
