// Mints a short-lived presigned PUT URL for an avatar upload to Cloudflare
// R2. This is the ONLY place R2 credentials are used -- the AWS SDK v3
// S3Client runs here, server-side, so the secret access key never reaches
// the web or mobile bundle. Clients call this function first, then do a
// plain `fetch(uploadUrl, { method: "PUT", body })` themselves (see
// packages/shared/src/storage/r2.ts).
//
// Requires five env vars not auto-injected by the Supabase CLI:
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME,
//   R2_PUBLIC_BASE_URL
// Local dev: `supabase functions serve --env-file .env` (see root
// package.json's functions:serve script) with those vars set in the
// repo-root .env. Hosted: `supabase secrets set R2_ACCOUNT_ID=... ...`.

import { S3Client, PutObjectCommand } from "npm:@aws-sdk/client-s3@3.637.0";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3.637.0";
import { handleCors } from "../_shared/cors.ts";
import { errorResponse, jsonResponse } from "../_shared/response.ts";
import { createUserClient } from "../_shared/supabase.ts";

const ALLOWED_CONTENT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);

const R2_ACCOUNT_ID = Deno.env.get("R2_ACCOUNT_ID");
const R2_ACCESS_KEY_ID = Deno.env.get("R2_ACCESS_KEY_ID");
const R2_SECRET_ACCESS_KEY = Deno.env.get("R2_SECRET_ACCESS_KEY");
const R2_BUCKET_NAME = Deno.env.get("R2_BUCKET_NAME");
const R2_PUBLIC_BASE_URL = Deno.env.get("R2_PUBLIC_BASE_URL");

interface PresignRequest {
  contentType: string;
  fileExt: string;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return errorResponse("method not allowed", 405);
  }

  if (
    !R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY ||
    !R2_BUCKET_NAME || !R2_PUBLIC_BASE_URL
  ) {
    return errorResponse("R2 is not configured on the server", 500);
  }

  let body: PresignRequest;
  try {
    body = await req.json();
  } catch {
    return errorResponse("invalid JSON body", 400);
  }

  const expectedExt = ALLOWED_CONTENT_TYPES[body.contentType];
  if (!expectedExt || !ALLOWED_EXTENSIONS.has(body.fileExt.toLowerCase())) {
    return errorResponse(
      `unsupported image type -- allowed: ${Object.keys(ALLOWED_CONTENT_TYPES).join(", ")}`,
      400,
    );
  }

  const userClient = createUserClient(req);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData?.user) {
    return errorResponse("not authenticated", 401);
  }

  const key = `avatars/${userData.user.id}/${crypto.randomUUID()}.${expectedExt}`;

  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
  });

  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: R2_BUCKET_NAME,
      Key: key,
      ContentType: body.contentType,
    }),
    { expiresIn: 300 },
  );

  return jsonResponse({
    uploadUrl,
    publicUrl: `${R2_PUBLIC_BASE_URL.replace(/\/$/, "")}/${key}`,
    key,
  });
});
