#!/usr/bin/env node
// Runs on the OpenClaw host. Long-polls the bridge for tasks from Claude, hands each to
// your handler, and posts the reply back. Node 18+, no dependencies.
//
//   BRIDGE_URL=https://openclaw-mcp.pacific-apps.com BRIDGE_TOKEN=<jwt with role=openclaw> node openclaw-worker.mjs
//
// Replace `handleTask` with however you invoke OpenClaw (CLI, local HTTP API, etc.).

const BRIDGE_URL = (process.env.BRIDGE_URL || 'http://localhost:8817').replace(/\/$/, '');
const TOKEN = process.env.BRIDGE_TOKEN;
if (!TOKEN) {
    console.error('BRIDGE_TOKEN is required');
    process.exit(1);
}

const headers = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function handleTask(task) {
    // TODO: hand task.instruction / task.context to OpenClaw and return its answer as a string.
    return `echo: ${task.instruction}`;
}

async function main() {
    let backoff = 1000;
    console.log(`polling ${BRIDGE_URL}`);
    for (;;) {
        try {
            const res = await fetch(`${BRIDGE_URL}/worker/next?wait=25`, { headers });
            if (res.status === 204) {
                backoff = 1000;
                continue;
            }
            if (!res.ok) {
                throw new Error(`poll failed: ${res.status} ${await res.text()}`);
            }
            backoff = 1000;
            const task = await res.json();
            console.log(`task ${task.id}: ${task.instruction}`);

            let body;
            try {
                body = { status: 'done', result: await handleTask(task) };
            } catch (e) {
                body = { status: 'failed', result: String(e.message || e) };
            }
            const post = await fetch(`${BRIDGE_URL}/worker/tasks/${task.id}/result`, {
                method: 'POST', headers, body: JSON.stringify(body)
            });
            if (!post.ok) {
                console.error(`result post failed: ${post.status} ${await post.text()}`);
            }
        } catch (e) {
            console.error(e.message);
            await sleep(backoff);
            backoff = Math.min(backoff * 2, 30000);
        }
    }
}

main();
