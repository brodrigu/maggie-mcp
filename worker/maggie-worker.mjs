#!/usr/bin/env node
// Runs on the machine hosting Maggie. Long-polls the bridge for tasks from Claude, runs each one
// against local Claude Code (`claude -p`), and posts the reply back. Node 18+, no dependencies.
//
//   BRIDGE_URL=https://openclaw-mcp.pacific-apps.com BRIDGE_SECRET=<shared secret> \
//   CLAUDE_WORKDIR=/path/to/dir node maggie-worker.mjs
//
// WARNING: tasks run with --dangerously-skip-permissions, so anyone with BRIDGE_SECRET can make
// this machine run arbitrary commands as you. Use a long random secret and a dedicated workdir.

import { spawn } from 'node:child_process';

const BRIDGE_URL = (process.env.BRIDGE_URL || 'http://localhost:8817').replace(/\/$/, '');
const SECRET = process.env.BRIDGE_SECRET;
const WORKDIR = process.env.CLAUDE_WORKDIR;
const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude';
const TIMEOUT_MS = Number(process.env.CLAUDE_TIMEOUT_MS) || 10 * 60 * 1000;

if (!SECRET || !WORKDIR) {
    console.error('BRIDGE_SECRET and CLAUDE_WORKDIR are required');
    process.exit(1);
}

const headers = { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const buildPrompt = (task) =>
    task.context ? `${task.instruction}\n\nContext:\n${task.context}` : task.instruction;

// Run one task through `claude -p`; the prompt goes via stdin so it never hits argv or a shell.
function handleTask(task) {
    return new Promise((resolve, reject) => {
        const child = spawn(CLAUDE_BIN, ['-p', '--dangerously-skip-permissions', '--output-format', 'text'], {
            cwd: WORKDIR,
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            child.kill('SIGKILL');
        }, TIMEOUT_MS);

        child.stdout.on('data', (d) => { stdout += d; });
        child.stderr.on('data', (d) => { stderr += d; });
        child.on('error', (e) => {
            clearTimeout(timer);
            reject(new Error(`could not start ${CLAUDE_BIN}: ${e.message}`));
        });
        child.on('close', (code) => {
            clearTimeout(timer);
            if (timedOut) {
                return reject(new Error(`claude timed out after ${TIMEOUT_MS / 1000}s`));
            }
            if (code !== 0) {
                return reject(new Error(`claude exited ${code}: ${stderr.trim().slice(-2000) || stdout.trim().slice(-2000)}`));
            }
            resolve(stdout.trim());
        });
        child.stdin.on('error', () => {}); // child may exit before reading stdin
        child.stdin.end(buildPrompt(task));
    });
}

async function main() {
    let backoff = 1000;
    console.log(`Maggie polling ${BRIDGE_URL}, workdir ${WORKDIR}`);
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
