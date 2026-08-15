# Mobile App — Expo + React Native + Expo Router

iOS/Android companion app, scoped to the highest-value **floor-side**
workflow rather than full parity with web. Currently a **scaffold only** —
config, client wiring, and the minimal `app/` routes Expo Router needs to
boot. Screen implementation (Phase 6 of the project plan) has not been
built yet.

## Scope decision: why mobile is read-mostly + one write path

Email parsing is a back-office desk task (paste-and-review), not something
done from a phone. The highest-value mobile-native workflow is a warehouse
worker recording an **output/dispatch** on the floor. So the intended MVP
scope is:

- Login
- Warehouse list / switcher
- Warehouse detail: stock levels + recent transactions (**read-only**)
- **New dispatch (output transaction)** — the one mobile write path
- Transaction detail (**read-only**)

Input/receiving, email parsing, admin CRUD (warehouses/branches/items/user
access), and the audit log stay **web-only** for the MVP.

## Stack & key config choices

- **Expo Router** (file-based routing under `app/`), plugin declared in
  `app.config.ts` (`plugins: ["expo-router"]`).
- **`metro.config.js`** is monorepo-aware: `watchFolders` includes the repo
  root (not just `apps/mobile`) so edits to `packages/shared` trigger Fast
  Refresh; `resolver.nodeModulesPaths` includes both `apps/mobile/node_modules`
  and the hoisted root `node_modules`; `resolver.unstable_enableSymlinks =
  true` is **required** for Metro to follow the npm-workspaces symlink
  `node_modules/@inventory/shared -> packages/shared`.
- `app.config.ts` intentionally has **no** `newArchEnabled` key — the
  installed Expo version's `ExpoConfig` type doesn't include that property
  (removing it fixed a `tsc` error during scaffolding; re-check if you
  bump the Expo SDK).
- `EXPO_PUBLIC_*`-prefixed vars in the repo-root `.env` are inlined into
  the client bundle automatically by Expo — nothing needs to be re-declared
  in `app.config.ts`.

## Supabase client

`src/lib/supabase/client.ts` mirrors `apps/web/src/lib/supabase/client.ts`
(same lazy-singleton pattern, same `@inventory/shared` factory) but passes
an **`AsyncStorage`**-backed `storage` adapter (`@react-native-async-storage/async-storage`)
instead of relying on `localStorage`, which doesn't exist in React Native.
Because a `storage` adapter is passed, `detectSessionInUrl` is off
(meaningless outside a browser — see `createInventoryClient` in
`packages/shared`). Requires `react-native-url-polyfill/auto` imported
first, since the Supabase JS client expects a browser-shaped `URL`.

Required env vars (root `.env`): `EXPO_PUBLIC_SUPABASE_URL`,
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Missing either throws immediately
from `getSupabase()` with a message pointing at `.env.example`.

## Current state

`app/_layout.tsx` and `app/index.tsx` are the minimal Expo Router entry
points needed for the app to boot (not part of the original scaffold
deliverable list — added because Expo Router requires them to render
anything at all). No auth flow, no navigation between real screens yet.

## Planned architecture (not yet built)

- **`AuthContext`** / **`WarehouseContext`** — same responsibilities as the
  web equivalents (see `apps/web/docs/README.md`); share domain types from
  `@inventory/shared` so the two implementations don't drift.
- Screens: login, warehouse list/switcher, warehouse detail (stock levels +
  recent transactions), new-dispatch form (writes an `output` transaction —
  the RLS/stock trigger path is identical to web's, see
  `supabase/docs/README.md`), transaction detail.

## Commands

```bash
npm run dev:mobile     # expo start, via apps/mobile's `start` script
```

Then press `i`/`a` in the Expo CLI, or scan the QR code with Expo Go, to
launch on a simulator/device.

## Verified

`npx tsc -p apps/mobile --noEmit` typechecks cleanly. The app has **not**
been smoke-tested in a simulator/device yet — do that once real screens
exist (Phase 6), pointed at the same local Supabase project as web so
login/warehouse data match.
