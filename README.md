# Nixflex Node SDK and CLI
> **Building with AI?** Tell your assistant to read https://docs.nixflex.com/ai-rules.md first - the rules for building on Nixflex (safe defaults, costs, what to ask before acting). Full docs: https://docs.nixflex.com

Copy the whole API key from **API Keys** in your Nixflex dashboard and store it privately in `NIXFLEX_API_KEY`. Pass the value exactly as copied, including its colon. Raw HTTP requests use `https://api.nixflex.com/v1` and the header `Authorization: Bearer <whole key>`. For the SDK or MCP server, use the origin `https://api.nixflex.com`. The client adds `/v1` to requests.

Install with `npm install nixflex`. The SDK and CLI require Node 18 or later. The SDK uses native fetch.

```js
import Nixflex from 'nixflex';

const client = new Nixflex({ apiKey: process.env.NIXFLEX_API_KEY });
const agents = await client.agents.list({ limit: 1 });
```

Run `npx nixflex --help` to see the CLI commands. Use `--base-url` to select an API origin and `--json` for machine-readable results. Commands that support a preview require `--confirm` before sending the change.

## Connect an AI assistant

MCP setup requires Node 22 or later. The CLI can write the Claude Desktop and Cursor configuration. Claude Code and Codex use manual setup. Regular setup configures a launcher for `nixflex-mcp@0.5.0`. Use `--mcp-local DIRECTORY` with a locally installed server. Supply the key and API origin through the client environment. Legacy credential files store the key as plain text.

The CLI refuses malformed or unreadable configuration, preserves unrelated entries and comments, and asks before replacing an entry. Close any other configuration editor before saving. See the [client setup guide](https://docs.nixflex.com/ai-tools/overview).

## Requests and errors

GET requests retry once by default. Writes make one attempt, including after HTTP 429, a lost reply or a malformed success. If the SDK raises `NixflexOutcomeUnknownError` with `safe_to_retry:false`, inspect the server state before taking further action. Keep raw errors, credentials, customer content, recordings and private integration responses out of logs.

An organisation API key acts with Owner authority. Personal login, invitation acceptance, ownership transfer and account closure require a dashboard session. Use the organisation’s separate signing secret to verify the original webhook body. API-key rotation leaves that signing secret intact.

Omitting an optional field preserves its default. New agents default to dynamic greeting on, a maximum duration of 300 seconds and a silence timeout of 10 seconds. For single calls, use `dynamic_vars` or its non-conflicting alias `variables`. Campaign recipient variables keep their own shape. Supply an SMS sender and use `message_template` and `scheduled_date` for campaigns.

Keep filters and string cursors when paging. Stop when `next_cursor` is null. Call iterators accept page sizes from 1 to 200. Offset pages can change between requests. An integration PUT replaces its configuration. A custom-function PATCH changes only the supplied fields.

A caller lookup can return two different 404 codes. `caller_not_found` means the owned business number has no saved record for that caller. `phone_number_not_found` means the business number is missing or belongs to another account. Both SDKs expose the exact code on `NixflexNotFoundError`. CLI JSON includes `error.status` and `error.code` and exits with status 1.

## Guides

- [Retained booking results and saved outbound requests](https://docs.nixflex.com/ai-tools/call-results). Save the request ID before the first send so you can look up an uncertain outcome.
- [Call history](https://docs.nixflex.com/guides/developer/call-history) and [campaigns](https://docs.nixflex.com/guides/developer/campaigns). Deletion can end running calls. A queued response means cleanup is still pending.
- [Calendar settings](https://docs.nixflex.com/ai-tools/calendar-settings) and [number credentials](https://docs.nixflex.com/ai-tools/number-credentials).
- [Organisations](https://docs.nixflex.com/guides/developer/organisations) and [Knowledge](https://docs.nixflex.com/guides/developer/knowledge).

## Monitor a live call

On your server, call `await client.monitor.listCalls()` to find a call on a monitor-enabled number. Use `await client.monitor.createPass(callId, {mode: 'text'})` for a transcript, or omit the options for audio. Request `{mode: 'audio', takeover: true}` only when the operator needs to take over. Return the `socket_url` to the authorised listener. Keep the API key on your server and keep the URL out of logs.

From a private terminal, use `nixflex monitor calls` and `nixflex monitor pass <callId> --mode text --yes`. Omitting confirmation previews the request. The confirmed command prints a credential-bearing URL.

Each call supports up to **10 audio listeners** and **100 listeners in total** across audio and text. A pass is single-use and gives the listener 60 seconds to join. Once connected, the session continues past that deadline while its lease and permission remain valid. A pass does not reserve a seat.

When all 10 audio seats are taken, an audio pass request returns HTTP 409 `audio_seats_full`. This is a definite refusal and no pass was issued. The SDK sends one request and raises `NixflexConflictError` with `status` `409` and `code` `audio_seats_full`. It is never reported as `outcome_unknown`. To follow the transcript, request a fresh pass with `client.monitor.createPass(callId, {mode: 'text'})`. The CLI exits with status 1, prints the message and suggests `--mode text`. If the last audio seat fills after a pass was issued, `/monitor/listen` sends an `error` event with the same code and closes. The 100-listener total still applies to text passes.

Monitor pass creation is a write. If the API returns HTTP 503 with `monitor_unavailable`, the SDK sends one request and raises `NixflexOutcomeUnknownError`. Its `status` is `503`, its `code` is `outcome_unknown`, and `details.original_code` is `monitor_unavailable`. Check the call before requesting a fresh pass. The default API key limit is 300 requests per minute. The CLI exits with status 1 and reports `503 outcome_unknown`. Use `--json` to see `details.original_code`.

## Save agent settings

```js
const agent = await client.agents.get(agentId);
await client.agents.update(agentId, {
  if_revision: agent.settings_revision,
  changes: { welcome_message: 'How can I help?' },
});
```

Use the `settings_revision` from the latest agent read as `if_revision`. Supply `if_voice` to compare the voice fields you read, including an explicit null. Send edits beside the guards or inside `changes`. The envelope requires `if_revision` and places all edits inside `changes`. With agent settings enabled, a guarded save applies every change together. Use the envelope when engine support is uncertain. Engines that cannot apply it refuse the whole save. After a 409 `settings_revision_conflict` or `agent_voice_conflict`, read the agent again and review the edits. A 400 `empty_agent_update` or `invalid_agent_field` asks you to correct the request. Keep the guard on every retry.

For `call_flag_rules`, `paused_by_card: true` requires `paused: true`. Resuming the card lifts only its own pauses. An individually paused flag stays paused.

The signed `call.listening_started` webhook follows the first confirmed audio playback. `call.taken_over` follows the first committed takeover. Each fires once per call per destination URL. The socket signals `call_ended` immediately and the existing `call.completed` webhook follows.

[Package guide](https://docs.nixflex.com/sdks/node) · Developer contact: dev@nixflex.com

## Review flagged calls

```js
const page = await client.calls.listFlags({ call_id: ["call_42", "call_43"], seen: false });
if (page.has_more) console.log(page.offset + page.data.length);
```

After an authorised review use `await client.calls.markFlagsSeen("call_42")`. The CLI equivalents are `nixflex calls flags list --call-id call_42 --call-id call_43 --seen false --json` and `nixflex calls flags seen --call-id call_42`. Check voice outcomes with `client.campaigns.recipients(id)` or `nixflex campaigns recipients ID --json`. For one archived caller pass `{ archive_id: uuid }` as the third argument to `client.callers.delete`, or add `--archive-id UUID` before confirming in the CLI.

For a signed event use `verifyWebhookSignature(rawBytes, signatureHeader, signingSecret)` before parsing it as `CallFlaggedEvent`.

Each row represents one call, even with several matches. `total` follows the filters. `unseen` covers the whole account. Reads never mark a call seen. A seen write applies to everyone and can be repeated for the same call. See [signed delivery and reconciliation](https://docs.nixflex.com/api-reference/call-flagged).

A recording can be `carrier_unconfirmed`. Check again later. A blocked campaign recipient returns `failed`, `reason: "do_not_contact"`, `status_label: "Not sent - do not contact"` and a null hold reason. That outcome is final for this launch. Keep it separate from credit or time holds and unknown carrier outcomes.
