# Integration and organisation examples

Examples use reserved numbers, example.invalid and fixture values, never real credentials. Use private environment variables for the account key; private JSON files for settings. Never paste credentials into shell commands, reports or AI conversations. Never print SDK integration responses.
Node: new Nixflex({apiKey: process.env.NIXFLEX_API_KEY}). Python: Nixflex(api_key=os.environ["NIXFLEX_API_KEY"]); AsyncNixflex uses await for JSON methods and async for for CSV. CLI reads NIXFLEX_API_KEY.
Examples preserve false/zero/null; server supplies defaults when omitted. Empty function lists and no-op deletes do not prove ownership.

| Operation | Examples |
| --- | --- |
| PUT /v1/integrations/calcom/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/12.md) |
| GET /v1/integrations/calcom/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/13.md) |
| DELETE /v1/integrations/calcom/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/14.md) |
| PUT /v1/integrations/slack/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/15.md) |
| GET /v1/integrations/slack/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/16.md) |
| DELETE /v1/integrations/slack/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/17.md) |
| PUT /v1/integrations/zapier/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/18.md) |
| GET /v1/integrations/zapier/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/19.md) |
| DELETE /v1/integrations/zapier/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/20.md) |
| PUT /v1/integrations/make/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/21.md) |
| GET /v1/integrations/make/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/22.md) |
| DELETE /v1/integrations/make/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/23.md) |
| PUT /v1/integrations/gohighlevel/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/24.md) |
| GET /v1/integrations/gohighlevel/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/25.md) |
| DELETE /v1/integrations/gohighlevel/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/26.md) |
| PUT /v1/integrations/webhook/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/27.md) |
| GET /v1/integrations/webhook/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/28.md) |
| DELETE /v1/integrations/webhook/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/29.md) |
| PUT /v1/integrations/webhook2/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/30.md) |
| GET /v1/integrations/webhook2/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/31.md) |
| PUT /v1/integrations/web-calls/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/36.md) |
| GET /v1/integrations/web-calls/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/37.md) |
| DELETE /v1/integrations/web-calls/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/38.md) |
| DELETE /v1/integrations/webhook2/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/39.md) |
| PUT /v1/integrations/precall/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/40.md) |
| GET /v1/integrations/precall/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/41.md) |
| DELETE /v1/integrations/precall/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/42.md) |
| PUT /v1/integrations/precall/agent/:agentId | [Node / CLI / Python / MCP](integration-examples/43.md) |
| GET /v1/integrations/precall/agent/:agentId | [Node / CLI / Python / MCP](integration-examples/44.md) |
| DELETE /v1/integrations/precall/agent/:agentId | [Node / CLI / Python / MCP](integration-examples/45.md) |
| POST /v1/integrations/custom-functions/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/46.md) |
| GET /v1/integrations/custom-functions/number/:phoneNumber | [Node / CLI / Python / MCP](integration-examples/47.md) |
| DELETE /v1/integrations/custom-functions/number/:phoneNumber/:id | [Node / CLI / Python / MCP](integration-examples/48.md) |
| PATCH /v1/integrations/custom-functions/number/:phoneNumber/:id | [Node / CLI / Python / MCP](integration-examples/49.md) |
| GET /v1/organisation | [Node / CLI / Python / MCP](integration-examples/143.md) |
| GET /v1/organisation/activity | [Node / CLI / Python / MCP](integration-examples/145.md) |
| POST /v1/organisation/claim-invite | [Node / CLI / Python / MCP](integration-examples/146.md) |
| POST /v1/organisation/invites | [Node / CLI / Python / MCP](integration-examples/148.md) |
| DELETE /v1/organisation/invites/:id | [Node / CLI / Python / MCP](integration-examples/149.md) |
| POST /v1/organisation/invites/:id/resend | [Node / CLI / Python / MCP](integration-examples/150.md) |
| GET /v1/organisation/members | [Node / CLI / Python / MCP](integration-examples/152.md) |
| DELETE /v1/organisation/members/:id | [Node / CLI / Python / MCP](integration-examples/153.md) |
| PATCH /v1/organisation/members/:id | [Node / CLI / Python / MCP](integration-examples/154.md) |
| PATCH /v1/organisation/name | [Node / CLI / Python / MCP](integration-examples/155.md) |
| GET /v1/organisation/signing-secret | [Node / CLI / Python / MCP](integration-examples/158.md) |
