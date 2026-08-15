// ARCHITECTURAL STUB -- not wired up to a real mail provider yet.
//
// Intended flow once this is built out (see the "Email Parsing Pipeline"
// section of the project plan):
//
//   Inbound email (SendGrid Inbound Parse webhook, or an IMAP-poller cron)
//           |  raw MIME / plain-text body, sender address
//           v
//   1. Verify the request really came from the mail provider (SendGrid
//      signs Inbound Parse requests; an IMAP poller would instead run on a
//      schedule and call this function directly with a service-role token,
//      so no signature check is needed in that variant).
//   2. Resolve warehouse_id from the sender address via a future
//      email_routing_rules(from_address, warehouse_id, default_type) table
//      -- not created yet, since there's no automated sender to route for
//      until a mail provider is actually connected.
//   3. Extract the plain-text body.
//   4. Run it through the SAME parsing pipeline the manual paste flow uses
//      (parseWithRules / matchLinesToCatalog / callLlmForStructuredParse,
//      exported from ../parse-email/{rules,matching,llm}.ts) so the manual
//      and automated paths never diverge. Write the resulting
//      parsed_email_drafts + parsed_email_draft_lines rows exactly as
//      supabase/functions/parse-email/index.ts does.
//   5. Confidence gate:
//        - overall_confidence >= an auto-commit threshold (e.g. 0.9) AND
//          zero lines with needs_manual_mapping
//              -> call the private.commit_parsed_draft() RPC directly
//                 (this function already runs with a service-role client,
//                 so it's already privileged) -- the draft is committed and
//                 stock updated with no human in the loop.
//        - otherwise
//              -> leave status = 'pending_review'; the draft shows up in
//                 the same DraftReviewPage review queue a human already
//                 uses for manual pastes.
//
// This function intentionally does nothing yet. verify_jwt is disabled for
// it in supabase/config.toml since a real webhook call has no user JWT.

import { jsonResponse } from "../_shared/response.ts";

Deno.serve((_req) => {
  return jsonResponse(
    {
      error: "not_implemented",
      message:
        "inbound-email-webhook is an architectural stub. Wire up SendGrid Inbound Parse " +
        "(or an IMAP poller) and reuse the parse-email pipeline before enabling this route.",
    },
    501,
  );
});
