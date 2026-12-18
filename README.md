# openclaw-mcp

MCP bridge between Claude and Maggie (a local Claude Code), built on Architect.

```
Claude --MCP (POST /mcp)--> bridge (Lambda + DynamoDB) <--long-poll GET /worker/next-- Maggie worker --> claude -p
                                                        --POST /worker/tasks/:id/result-->
```

- **Claude side** (`POST /mcp`): tools `ask_maggie` (queue a task and wait up to 25s for the reply)
  and `get_maggie_result` (fetch a task that was still running).
- **Worker side**: `GET /worker/next?wait=25` holds the request open until a task arrives (200) or
  the wait ends (204); `POST /worker/tasks/:id/result` with `{status: "done"|"failed", result}` sends the reply.
  `worker/maggie-worker.mjs` is a dependency-free loop that does this, running each task with
  `claude -p --dangerously-skip-permissions` in `CLAUDE_WORKDIR` (one at a time; `CLAUDE_TIMEOUT_MS` default 10 min).
- Delivery latency is ~0.5s (the Lambda checks DynamoDB every 500ms while a worker is waiting). Each task (request, context, status, response) is one row in the `tasks` table and is deleted by DynamoDB TTL 60 days after creation.
- Auth is a single shared secret, `BRIDGE_SECRET`, sent by both sides as `Authorization: Bearer <secret>`.
  Use a long random value. **Anyone holding it can make the worker machine run arbitrary commands**
  (Claude Code runs with permissions skipped), so keep it private and point `CLAUDE_WORKDIR` at a dedicated directory.

Worker: `BRIDGE_URL=... BRIDGE_SECRET=... CLAUDE_WORKDIR=/path node worker/maggie-worker.mjs`

Local: `npm start` (port 8817, secret defaults to `local-dev-bridge-secret`), `npm test`.
