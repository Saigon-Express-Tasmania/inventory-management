import { handleCors } from "../_shared/cors.ts";
import { errorResponse, jsonResponse } from "../_shared/response.ts";
import { createServiceClient, createUserClient } from "../_shared/supabase.ts";
import { parseWithRules } from "./rules.ts";
import { matchLinesToCatalog } from "./matching.ts";
import { callLlmForStructuredParse } from "./llm.ts";
import type { ItemCatalogEntry, MatchedLine, ParseEmailRequest, ParseMethod } from "./types.ts";

const RULE_CONFIDENCE_THRESHOLD = 0.75;

function averageMatchConfidence(lines: MatchedLine[]): number {
  if (lines.length === 0) return 0;
  const sum = lines.reduce((acc, l) => acc + l.match_confidence, 0);
  return sum / lines.length;
}

Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return errorResponse("method not allowed", 405);
  }

  let body: ParseEmailRequest;
  try {
    body = await req.json();
  } catch {
    return errorResponse("invalid JSON body", 400);
  }

  if (!body.raw_text?.trim() || !body.warehouse_id || !body.type) {
    return errorResponse("raw_text, warehouse_id, and type are required", 400);
  }
  if (body.type === "output" && !body.branch_id) {
    return errorResponse("branch_id is required when type is 'output'", 400);
  }

  const userClient = createUserClient(req);

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData?.user) {
    return errorResponse("not authenticated", 401);
  }
  const userId = userData.user.id;

  const { data: hasAccess, error: accessError } = await userClient.rpc(
    "has_warehouse_access",
    { p_warehouse_id: body.warehouse_id },
  );
  if (accessError) {
    return errorResponse(`access check failed: ${accessError.message}`, 500);
  }
  if (!hasAccess) {
    return errorResponse("not authorized for this warehouse", 403);
  }

  const { data: catalogRows, error: catalogError } = await userClient
    .from("items")
    .select("id, sku, name, unit")
    .eq("is_active", true);
  if (catalogError) {
    return errorResponse(`failed to load item catalog: ${catalogError.message}`, 500);
  }
  const catalog = (catalogRows ?? []) as ItemCatalogEntry[];

  // Step 1: deterministic rule-based pass.
  const ruleResult = parseWithRules(body.raw_text);
  const ruleMatchedLines = matchLinesToCatalog(ruleResult.lines, catalog);
  const ruleConfidence = ruleResult.fullCoverage ? averageMatchConfidence(ruleMatchedLines) : 0;

  let finalLines: MatchedLine[];
  let parseMethod: ParseMethod;
  let overallConfidence: number;

  if (ruleResult.fullCoverage && ruleConfidence >= RULE_CONFIDENCE_THRESHOLD) {
    // Step 2: confidence gate cleared -- use the rule-based result as-is.
    finalLines = ruleMatchedLines;
    parseMethod = "rule_based";
    overallConfidence = ruleConfidence;
  } else {
    // Step 3: fall back to the LLM, then run its output through the same
    // fuzzy matcher as a consistency check (even when it proposed a SKU).
    const llmResult = await callLlmForStructuredParse(body.raw_text, catalog);
    finalLines = matchLinesToCatalog(llmResult.lines, catalog);
    parseMethod = "llm";
    overallConfidence = Math.min(llmResult.overall_confidence, averageMatchConfidence(finalLines) || llmResult.overall_confidence);
  }

  // Step 4: stage the draft. Written with the service client (bypassing
  // RLS) because this function is acting on the caller's behalf, but the
  // access check above already established the caller is entitled to write
  // into this warehouse -- created_by records who actually requested it.
  const serviceClient = createServiceClient();

  const { data: draft, error: draftError } = await serviceClient
    .from("parsed_email_drafts")
    .insert({
      warehouse_id: body.warehouse_id,
      branch_id: body.branch_id ?? null,
      type: body.type,
      raw_text: body.raw_text,
      parse_method: parseMethod,
      confidence: overallConfidence,
      created_by: userId,
    })
    .select("id")
    .single();

  if (draftError || !draft) {
    return errorResponse(`failed to create draft: ${draftError?.message}`, 500);
  }

  const draftLines = finalLines.map((line, index) => ({
    draft_id: draft.id,
    line_index: index,
    raw_line_text: line.raw_line_text,
    matched_item_id: line.matched_item_id,
    match_confidence: line.match_confidence,
    parsed_quantity: line.quantity,
    parsed_unit: line.unit,
    needs_manual_mapping: line.matched_item_id === null,
  }));

  if (draftLines.length > 0) {
    const { error: linesError } = await serviceClient
      .from("parsed_email_draft_lines")
      .insert(draftLines);
    if (linesError) {
      return errorResponse(`failed to create draft lines: ${linesError.message}`, 500);
    }
  }

  // Best-effort debug/cost log -- never blocks the response.
  await serviceClient.from("email_parse_log").insert({
    draft_id: draft.id,
    stage: parseMethod === "rule_based" ? "rule_based" : "llm",
    request_payload: { raw_text: body.raw_text, warehouse_id: body.warehouse_id, type: body.type },
    response_payload: { parse_method: parseMethod, overall_confidence: overallConfidence, line_count: finalLines.length },
  }).then(({ error }) => {
    if (error) console.error("email_parse_log insert failed:", error.message);
  });

  return jsonResponse({
    draft_id: draft.id,
    parse_method: parseMethod,
    confidence: overallConfidence,
    line_count: finalLines.length,
    needs_manual_mapping_count: finalLines.filter((l) => l.matched_item_id === null).length,
  });
});
