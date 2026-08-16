#!/usr/bin/env node
/**
 * Push Edge Function secrets from repo-root .env / .env.local to the linked
 * hosted Supabase project.
 *
 * The project service-role key (SUPABASE_SERVICE_ROLE_KEY) can only call the
 * project's data API. Setting secrets requires the Management API, which
 * needs `supabase login` or SUPABASE_ACCESS_TOKEN (a personal access token
 * from https://supabase.com/dashboard/account/tokens). This script tries
 * the service-role key first (as requested), then falls back to the token /
 * CLI.
 *
 * Usage (from repo root):
 *   npm run secrets:deploy
 *   npm run secrets:deploy -- --dry-run
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ENV_FILES = [".env", ".env.local"];

/** Custom secrets Edge Functions read. Auto-injected SUPABASE_* keys are skipped. */
const SECRET_NAMES = [
  "LLM_PROVIDER",
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_BASE_URL",
];

const REQUIRED_FOR_AVATAR = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_BASE_URL",
];

function parseEnvFile(path) {
  const out = {};
  if (!existsSync(path)) return out;
  const text = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function loadEnv() {
  const merged = {};
  const used = [];
  for (const name of ENV_FILES) {
    const path = resolve(ROOT, name);
    const parsed = parseEnvFile(path);
    if (Object.keys(parsed).length === 0 && !existsSync(path)) continue;
    Object.assign(merged, parsed);
    used.push(name);
  }
  return { merged, used };
}

function projectRefFromUrl(url) {
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    const ref = host.split(".")[0];
    return ref && ref !== "localhost" && ref !== "127" ? ref : null;
  } catch {
    return null;
  }
}

function collectSecrets(env) {
  const secrets = [];
  const missing = [];
  for (const name of SECRET_NAMES) {
    const value = env[name];
    if (value == null || value === "") {
      missing.push(name);
      continue;
    }
    secrets.push({ name, value });
  }
  return { secrets, missing };
}

async function tryManagementApi(projectRef, bearer, payload) {
  const res = await fetch(
    `https://api.supabase.com/v1/projects/${projectRef}/secrets`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${bearer}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
  return { ok: res.ok, status: res.status, body: await res.text() };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { merged: env, used } = loadEnv();

  if (used.length === 0) {
    console.error("No .env or .env.local found at repo root.");
    process.exit(1);
  }

  const { secrets, missing } = collectSecrets(env);
  const projectRef =
    env.SUPABASE_PROJECT_REF ||
    projectRefFromUrl(env.SUPABASE_URL) ||
    projectRefFromUrl(env.VITE_SUPABASE_URL);

  console.log(`Read env from: ${used.join(", ")}`);
  if (!projectRef) {
    console.error(
      "Could not derive project ref. Set SUPABASE_URL (hosted) or SUPABASE_PROJECT_REF.",
    );
    process.exit(1);
  }
  console.log(`Project ref: ${projectRef}`);
  console.log(
    `Secrets to set: ${secrets.map((s) => s.name).join(", ") || "(none)"}`,
  );
  if (missing.length) {
    console.log(`Skipped (empty/unset): ${missing.join(", ")}`);
  }

  const missingRequired = REQUIRED_FOR_AVATAR.filter((name) =>
    missing.includes(name),
  );
  if (missingRequired.length) {
    console.warn(
      `Warning: avatar uploads need ${missingRequired.join(", ")} — r2-presign-avatar will keep returning "R2 is not configured".`,
    );
  }

  if (secrets.length === 0) {
    console.error("Nothing to deploy. Fill the R2_* (and optional LLM) keys first.");
    process.exit(1);
  }

  if (dryRun) {
    console.log("Dry run — not sending secrets.");
    return;
  }

  const payload = secrets.map(({ name, value }) => ({ name, value }));
  const accessToken = env.SUPABASE_ACCESS_TOKEN || process.env.SUPABASE_ACCESS_TOKEN;
  const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY;

  if (serviceRole) {
    console.log("Trying Management API with SUPABASE_SERVICE_ROLE_KEY...");
    const attempt = await tryManagementApi(projectRef, serviceRole, payload);
    if (attempt.ok) {
      console.log("Secrets deployed via service-role key.");
      return;
    }
    console.log(
      `Service-role key cannot set secrets (HTTP ${attempt.status}). ` +
        "That key is for the project data API, not the Management API.",
    );
  } else {
    console.log("No SUPABASE_SERVICE_ROLE_KEY in env; skipping that attempt.");
  }

  if (accessToken) {
    console.log("Trying Management API with SUPABASE_ACCESS_TOKEN...");
    const attempt = await tryManagementApi(projectRef, accessToken, payload);
    if (attempt.ok) {
      console.log("Secrets deployed via SUPABASE_ACCESS_TOKEN.");
      return;
    }
    console.error(
      `Management API rejected the access token (HTTP ${attempt.status}).`,
    );
    if (attempt.body) console.error(attempt.body.slice(0, 500));
    process.exit(1);
  }

  console.log("Falling back to `npx supabase secrets set` (uses `supabase login`).");
  const tmp = mkdtempSync(join(tmpdir(), "sb-secrets-"));
  const envFile = join(tmp, "secrets.env");
  try {
    writeFileSync(
      envFile,
      secrets.map(({ name, value }) => `${name}=${JSON.stringify(value)}`).join("\n"),
      { encoding: "utf8", mode: 0o600 },
    );
    const result = spawnSync(
      "npx",
      ["supabase", "secrets", "set", "--project-ref", projectRef, "--env-file", envFile],
      { cwd: ROOT, stdio: "inherit", shell: true },
    );
    if (result.status !== 0) {
      console.error(
        "CLI fallback failed. Run `npx supabase login`, or add SUPABASE_ACCESS_TOKEN " +
          "(https://supabase.com/dashboard/account/tokens) to .env.local.",
      );
      process.exit(result.status ?? 1);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log("Secrets deployed via Supabase CLI.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
