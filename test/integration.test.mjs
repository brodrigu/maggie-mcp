import test from 'tape';
import tiny from 'tiny-json-http';
import sandbox from '@architect/sandbox';
import jwt from 'jsonwebtoken';
import conf from '../src/shared/conf.mjs';

const base = 'http://localhost:8850';
const sign = (claims) => jwt.sign(claims, conf.jwtSecretKey);
const claudeAuth = { Authorization: `Bearer ${sign({ email: 'claude@example.com', role: 'claude' })}` };
const workerAuth = { Authorization: `Bearer ${sign({ email: 'oc@example.com', role: 'openclaw' })}` };

const rpc = (method, params, id = 1) => tiny.post({
    url: `${base}/mcp`,
    headers: claudeAuth,
    data: { jsonrpc: '2.0', id, method, params }
});

test('sandbox.start', async t => {
    t.plan(1);
    await sandbox.start({ quiet: true, port: 8850 });
    t.ok(true, 'sandbox started');
});

test('GET / health', async t => {
    t.plan(1);
    const { body } = await tiny.get({ url: base });
    t.match(body.message, /running/, 'running');
});

test('auth: roles are enforced', async t => {
    t.plan(3);
    try {
        await tiny.post({ url: `${base}/mcp`, data: {} });
    } catch (e) {
        t.equal(e.statusCode, 401, 'no token -> 401');
    }
    try {
        await tiny.get({ url: `${base}/worker/next?wait=0`, headers: claudeAuth });
    } catch (e) {
        t.equal(e.statusCode, 403, 'claude token cannot use worker api');
    }
    try {
        await tiny.post({ url: `${base}/mcp`, headers: workerAuth, data: {} });
    } catch (e) {
        t.equal(e.statusCode, 403, 'openclaw token cannot use /mcp');
    }
});

test('mcp: initialize and tools/list', async t => {
    t.plan(3);
    const init = await rpc('initialize', {});
    t.equal(init.body.result.serverInfo.name, 'OpenClaw Bridge', 'initialize');
    const list = await rpc('tools/list');
    const names = list.body.result.tools.map(x => x.name);
    t.ok(names.includes('ask_openclaw'), 'has ask_openclaw');
    t.ok(names.includes('get_openclaw_result'), 'has get_openclaw_result');
});

test('worker: empty queue returns 204', async t => {
    t.plan(1);
    const res = await fetch(`${base}/worker/next?wait=1`, { headers: workerAuth });
    t.equal(res.status, 204, 'no content');
});

test('round trip: ask_openclaw is delivered promptly and the reply comes back', async t => {
    t.plan(6);
    // The worker is already long-polling when Claude asks
    const workerLoop = (async () => {
        const { body: task } = await tiny.get({ url: `${base}/worker/next?wait=10`, headers: workerAuth });
        t.equal(task.instruction, 'say hello', 'worker received instruction');
        t.equal(task.context, 'be brief', 'worker received context');
        await tiny.post({
            url: `${base}/worker/tasks/${task.id}/result`,
            headers: workerAuth,
            data: { status: 'done', result: 'hello from openclaw' }
        });
    })();
    await new Promise(r => setTimeout(r, 300));

    const started = Date.now();
    const res = await rpc('tools/call', {
        name: 'ask_openclaw',
        arguments: { instruction: 'say hello', context: 'be brief', wait_seconds: 10 }
    });
    await workerLoop;
    const out = JSON.parse(res.body.result.content[0].text);
    t.equal(out.status, 'done', 'task done');
    t.equal(out.result, 'hello from openclaw', 'got reply');
    t.ok(Date.now() - started < 5000, 'completed promptly');

    try {
        await tiny.post({ url: `${base}/worker/tasks/${out.task_id}/result`, headers: workerAuth, data: { result: 'again' } });
    } catch (e) {
        t.equal(e.statusCode, 409, 'cannot complete twice');
    }
});

test('timeout returns pending task_id, result fetched later', async t => {
    t.plan(4);
    const res = await rpc('tools/call', {
        name: 'ask_openclaw',
        arguments: { instruction: 'slow job', wait_seconds: 1 }
    });
    const pending = JSON.parse(res.body.result.content[0].text);
    t.equal(pending.status, 'pending', 'still pending');

    const { body: task } = await tiny.get({ url: `${base}/worker/next?wait=2`, headers: workerAuth });
    t.equal(task.id, pending.task_id, 'worker gets the same task');
    await tiny.post({ url: `${base}/worker/tasks/${task.id}/result`, headers: workerAuth, data: { status: 'failed', result: 'nope' } });

    const later = await rpc('tools/call', { name: 'get_openclaw_result', arguments: { task_id: pending.task_id } });
    const out = JSON.parse(later.body.result.content[0].text);
    t.equal(out.status, 'failed', 'failed status');
    t.equal(out.result, 'nope', 'failure message');
});

test('sandbox.end', async t => {
    t.plan(1);
    await sandbox.end();
    t.ok(true, 'sandbox ended');
});
