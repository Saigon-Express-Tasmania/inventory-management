# Mobile App — Expo + React Native + Expo Router

iOS/Android companion app, scoped to the highest-value **floor-side**
workflow rather than full parity with web. Auth, dashboard shell, and
profile/avatar management are implemented (see "Current state" below); the
warehouse/dispatch/transaction screens (Phase 6 of the project plan) are
not built yet.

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

`app/` uses Expo Router's route-group auth-gate pattern (two sibling
groups; parenthesized segments don't appear in the URL, so there's no path
collision):

```
app/
  _layout.tsx          AuthProvider + a splash view while the initial
                        session check is in flight, then <Slot/>
  (auth)/
    _layout.tsx          if session exists -> <Redirect href="/" />
    sign-in.tsx           config-driven, mirrors web's SignInPage -- path "/sign-in"
  (app)/
    _layout.tsx           if no session -> <Redirect href="/sign-in" />; renders <Header/> then <Slot/>
    index.tsx              dashboard mock (mirrors web's DashboardPage)   -- path "/"
    profile.tsx             name/phone form + expo-image-picker avatar upload -- path "/profile"
    settings.tsx             placeholder -- path "/settings"
```

- **`src/context/AuthContext.tsx`** — same contract as web's (`session`,
  `user`, `profile`, `signInWithPassword`, `signInWithOAuth`, `signOut`,
  `refreshProfile`); OAuth uses `expo-web-browser`'s
  `openAuthSessionAsync` + `expo-linking`'s `createURL("/")` against the
  app's existing `scheme: "warehouse-inventory"` (`app.config.ts`) to catch
  the redirect and complete the session via `setSession()`.
- **`src/components/Header.tsx`** + **`src/components/AvatarMenu.tsx`** —
  header shows the avatar (image or initials fallback); tapping it opens a
  bottom-anchored RN `Modal` (no bottom-sheet library dependency) listing
  Profile/Settings/Logout.
- **`app/(app)/profile.tsx`** — picks an image via `expo-image-picker`,
  converts the local `uri` to a `Blob` via `await (await fetch(uri)).blob()`
  (no extra dependency — RN's fetch is polyfilled), then calls the same
  `@inventory/shared` `uploadAvatarImage()` web uses.

## Planned architecture (not yet built)

- **`WarehouseContext`** — same responsibilities as the web equivalent
  (see `apps/web/docs/README.md`); shares domain types from
  `@inventory/shared` so the two implementations don't drift.
- Screens: warehouse list/switcher, warehouse detail (stock levels +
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

`npx tsc -p apps/mobile --noEmit` typechecks cleanly, including the new
`expo-image-picker`/`expo-web-browser`/`expo-linking` dependencies. The app
has **not** been smoke-tested in a simulator/device yet (needs `npx expo
start` against a local Supabase instance with migration `090028` applied)
— do that, and do the full warehouse/dispatch screens (Phase 6), pointed
at the same local Supabase project as web so login/warehouse data match.
