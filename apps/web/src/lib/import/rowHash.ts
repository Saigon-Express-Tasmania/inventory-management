async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface ImportRowHashInput {
  supplier: string | null;
  productName: string | null;
  occurredAt: string;
  qty: number | null;
  price: number | null;
  total: number | null;
}

/** Deterministic fingerprint of a row's input data, used to detect "this
 * exact row was already imported" if the same file is uploaded twice.
 * Deliberately excludes anything derived after resolution (matched item id,
 * generated warehouse choice) -- two uploads of the same file should hash
 * identically regardless of which warehouse the user picks each time is
 * not the intent here (warehouse is per-import, not per-row), so it stays
 * out of the hash on purpose. */
export async function hashImportRow(row: ImportRowHashInput): Promise<string> {
  const canonical = JSON.stringify([
    (row.supplier ?? "").trim().toLowerCase(),
    (row.productName ?? "").trim().toLowerCase(),
    row.occurredAt,
    row.qty,
    row.price,
    row.total,
  ]);
  return sha256Hex(canonical);
}
