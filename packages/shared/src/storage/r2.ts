import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";

export const ALLOWED_AVATAR_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AllowedAvatarContentType = (typeof ALLOWED_AVATAR_CONTENT_TYPES)[number];

interface PresignResponse {
  uploadUrl: string;
  publicUrl: string;
  key: string;
}

export interface UploadAvatarImageOptions {
  blob: Blob;
  contentType: AllowedAvatarContentType;
  fileExt: string;
}

/**
 * Reusable avatar upload utility shared by apps/web and apps/mobile. Never
 * touches R2 credentials directly -- it asks the `r2-presign-avatar` Edge
 * Function (which holds the AWS SDK v3 S3Client and the R2 secret key) for
 * a short-lived presigned PUT URL, then does a plain fetch PUT to it. Each
 * platform is only responsible for turning its picked file into a Blob
 * before calling this (web: a <input type="file"> File already is one;
 * mobile: `await (await fetch(localUri)).blob()`).
 */
export async function uploadAvatarImage(
  supabase: SupabaseClient<Database>,
  { blob, contentType, fileExt }: UploadAvatarImageOptions,
): Promise<{ publicUrl: string }> {
  const { data, error } = await supabase.functions.invoke<PresignResponse>(
    "r2-presign-avatar",
    { body: { contentType, fileExt } },
  );

  if (error || !data) {
    throw new Error(`Failed to get an R2 upload URL: ${error?.message ?? "no response"}`);
  }

  const putResponse = await fetch(data.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob,
  });

  if (!putResponse.ok) {
    throw new Error(`R2 upload failed: ${putResponse.status} ${await putResponse.text()}`);
  }

  return { publicUrl: data.publicUrl };
}

export const ALLOWED_ITEM_IMAGE_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AllowedItemImageContentType = (typeof ALLOWED_ITEM_IMAGE_CONTENT_TYPES)[number];

export interface UploadItemImageOptions {
  blob: Blob;
  contentType: AllowedItemImageContentType;
  fileExt: string;
}

/**
 * Same presigned-PUT flow as uploadAvatarImage, targeting the
 * r2-presign-item-image Edge Function instead (admin-only, items/ key
 * prefix -- see that function for why it's a separate Edge Function rather
 * than a parameterized version of r2-presign-avatar).
 */
export async function uploadItemImage(
  supabase: SupabaseClient<Database>,
  { blob, contentType, fileExt }: UploadItemImageOptions,
): Promise<{ publicUrl: string }> {
  const { data, error } = await supabase.functions.invoke<PresignResponse>(
    "r2-presign-item-image",
    { body: { contentType, fileExt } },
  );

  if (error || !data) {
    throw new Error(`Failed to get an R2 upload URL: ${error?.message ?? "no response"}`);
  }

  const putResponse = await fetch(data.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob,
  });

  if (!putResponse.ok) {
    throw new Error(`R2 upload failed: ${putResponse.status} ${await putResponse.text()}`);
  }

  return { publicUrl: data.publicUrl };
}

export const ALLOWED_WAREHOUSE_IMAGE_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AllowedWarehouseImageContentType = (typeof ALLOWED_WAREHOUSE_IMAGE_CONTENT_TYPES)[number];

export interface UploadWarehouseImageOptions {
  blob: Blob;
  contentType: AllowedWarehouseImageContentType;
  fileExt: string;
}

/**
 * Same presigned-PUT flow as uploadAvatarImage/uploadItemImage, targeting
 * the r2-presign-warehouse-image Edge Function instead (admin-only,
 * warehouses/ key prefix).
 */
export async function uploadWarehouseImage(
  supabase: SupabaseClient<Database>,
  { blob, contentType, fileExt }: UploadWarehouseImageOptions,
): Promise<{ publicUrl: string }> {
  const { data, error } = await supabase.functions.invoke<PresignResponse>(
    "r2-presign-warehouse-image",
    { body: { contentType, fileExt } },
  );

  if (error || !data) {
    throw new Error(`Failed to get an R2 upload URL: ${error?.message ?? "no response"}`);
  }

  const putResponse = await fetch(data.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob,
  });

  if (!putResponse.ok) {
    throw new Error(`R2 upload failed: ${putResponse.status} ${await putResponse.text()}`);
  }

  return { publicUrl: data.publicUrl };
}

export const ALLOWED_BRANCH_IMAGE_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AllowedBranchImageContentType = (typeof ALLOWED_BRANCH_IMAGE_CONTENT_TYPES)[number];

export interface UploadBranchImageOptions {
  blob: Blob;
  contentType: AllowedBranchImageContentType;
  fileExt: string;
}

/**
 * Same presigned-PUT flow as uploadAvatarImage/uploadItemImage/
 * uploadWarehouseImage, targeting the r2-presign-branch-image Edge Function
 * instead (admin-only, branches/ key prefix).
 */
export async function uploadBranchImage(
  supabase: SupabaseClient<Database>,
  { blob, contentType, fileExt }: UploadBranchImageOptions,
): Promise<{ publicUrl: string }> {
  const { data, error } = await supabase.functions.invoke<PresignResponse>(
    "r2-presign-branch-image",
    { body: { contentType, fileExt } },
  );

  if (error || !data) {
    throw new Error(`Failed to get an R2 upload URL: ${error?.message ?? "no response"}`);
  }

  const putResponse = await fetch(data.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob,
  });

  if (!putResponse.ok) {
    throw new Error(`R2 upload failed: ${putResponse.status} ${await putResponse.text()}`);
  }

  return { publicUrl: data.publicUrl };
}
