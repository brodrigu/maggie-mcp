# openclaw-mcp

MCP bridge between Claude and an OpenClaw instance, built on Architect.

```
Claude --MCP (POST /mcp)--> bridge (Lambda + DynamoDB) <--long-poll GET /worker/next-- OpenClaw worker
                                                        --POST /worker/tasks/:id/result-->
```

- **Claude side** (`POST /mcp`, token `role: claude`): tools `ask_openclaw` (queue a task and wait up to 25s for the reply)
  and `get_openclaw_result` (fetch a task that was still running).
- **OpenClaw side** (token `role: openclaw`): `GET /worker/next?wait=25` holds the request open until a task arrives (200) or
  the wait ends (204); `POST /worker/tasks/:id/result` with `{status: "done"|"failed", result}` sends the reply.
  `worker/openclaw-worker.mjs` is a dependency-free loop that does this; plug OpenClaw into `handleTask`.
- Delivery latency is ~0.5s (the Lambda checks DynamoDB every 500ms while a worker is waiting). Each task (request, context, status, response) is one row in the `tasks` table and is deleted by DynamoDB TTL 60 days after creation.
- Auth uses `BRIDGE_JWT_SECRET`, deliberately not the shared pacific-apps `JWT_SECRET`, since a token here makes OpenClaw act.
  Mint tokens with `BRIDGE_JWT_SECRET=... node scripts/make-token.mjs claude|openclaw`.

Local: `npm start` (port 8817), `npm test`.
