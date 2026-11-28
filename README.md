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

[Package guide](https://docs.nixflex.com/sdks/node) · Developer contact: dev@nixflex.com
