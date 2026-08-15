import type { ItemCatalogEntry, LlmParseResult } from "./types.ts";

const RESPONSE_SCHEMA_DESCRIPTION = `Return ONLY minified JSON matching this exact shape, no prose, no markdown fences:
{
  "lines": [
    {
      "raw_line_text": string,   // the original fragment this line came from
      "item_name_guess": string, // your best guess at the item name
      "sku_guess": string | null,// a SKU if one is explicitly present in the text
      "quantity": number,        // numeric quantity, > 0
      "unit": string,            // unit of measure, e.g. "kg", "box", "each"
      "confidence": number       // your confidence in this line, 0-1
    }
  ],
  "overall_confidence": number   // your confidence in the whole extraction, 0-1
}`;

function buildPrompt(rawText: string, catalog: ItemCatalogEntry[]): { system: string; user: string } {
  const catalogList = catalog
    .map((i) => `- ${i.sku}: ${i.name} (unit: ${i.unit})`)
    .join("\n");

  const system =
    "You extract order/delivery line items (item, quantity, unit) from a restaurant " +
    "supply email body. When a line item resembles a known catalog entry, prefer that " +
    "entry's exact name and SKU over your own guess. If a line is not a real item " +
    "(greeting, signature, shipping notice, etc.), omit it entirely.\n\n" +
    `Known item catalog:\n${catalogList || "(catalog is empty)"}\n\n${RESPONSE_SCHEMA_DESCRIPTION}`;

  return { system, user: rawText };
}

function parseLlmJson(text: string): LlmParseResult {
  const parsed = JSON.parse(text);
  if (!parsed || !Array.isArray(parsed.lines) || typeof parsed.overall_confidence !== "number") {
    throw new Error("LLM response did not match the expected schema");
  }
  return parsed as LlmParseResult;
}

async function callAnthropic(system: string, user: string): Promise<LlmParseResult> {
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-5",
      max_tokens: 2048,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Anthropic API error: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  const text = data.content?.[0]?.text;
  if (typeof text !== "string") throw new Error("Anthropic response had no text content");
  return parseLlmJson(text);
}

async function callOpenAi(system: string, user: string): Promise<LlmParseResult> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API error: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (typeof text !== "string") throw new Error("OpenAI response had no message content");
  return parseLlmJson(text);
}

/** Local-dev-only stand-in so the parsing pipeline can be exercised end to
 * end without a real LLM API key. Returns every line as a low-confidence,
 * unresolved candidate that the reviewer must fix by hand. */
function callMock(user: string): LlmParseResult {
  const lines = user
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  return {
    lines: lines.map((line) => ({
      raw_line_text: line,
      item_name_guess: line,
      quantity: 1,
      unit: "each",
      confidence: 0.4,
    })),
    overall_confidence: 0.4,
  };
}

/**
 * Provider-agnostic LLM fallback. Only this function knows about vendor
 * request/response shapes -- the rest of the pipeline is written against
 * LlmParseResult, so swapping providers touches this one file.
 */
export async function callLlmForStructuredParse(
  rawText: string,
  catalog: ItemCatalogEntry[],
): Promise<LlmParseResult> {
  const provider = (Deno.env.get("LLM_PROVIDER") ?? "mock").toLowerCase();
  const { system, user } = buildPrompt(rawText, catalog);

  switch (provider) {
    case "anthropic":
      return await callAnthropic(system, user);
    case "openai":
      return await callOpenAi(system, user);
    case "mock":
      return callMock(user);
    default:
      throw new Error(`Unknown LLM_PROVIDER: ${provider}`);
  }
}
