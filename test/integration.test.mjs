import test from 'tape';
import tiny from 'tiny-json-http';
import sandbox from '@architect/sandbox';
import conf from '../src/shared/conf.mjs';

const base = 'http://localhost:8850';
const auth = { Authorization: `Bearer ${conf.sharedSecret}` };
const claudeAuth = auth;
const workerAuth = auth;

const rpc = (method, params, id = 1) => tiny.post({
    url: `${base}/mcp`,
    headers: claudeAuth,
    data: { jsonrpc: '2.0', id, method, params }
});

// Long-poll with fetch: tiny-json-http's keep-alive socket reuse stalls on these requests after the 401 tests.
const nextTask = async (wait) => {
    const res = await fetch(`${base}/worker/next?wait=${wait}`, { headers: workerAuth });
    return res.status === 200 ? res.json() : null;
};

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

test('auth: shared secret is enforced', async t => {
    t.plan(5);
    try {
        await tiny.post({ url: `${base}/mcp`, data: {} });
    } catch (e) {
        t.equal(e.statusCode, 401, 'no token -> 401');
    }
    try {
        await tiny.post({ url: `${base}/mcp`, headers: { Authorization: 'Bearer wrong' }, data: {} });
    } catch (e) {
        t.equal(e.statusCode, 401, 'wrong secret on /mcp -> 401');
    }
    try {
        await tiny.get({ url: `${base}/worker/next?wait=0`, headers: { Authorization: 'Bearer wrong' } });
    } catch (e) {
        t.equal(e.statusCode, 401, 'wrong secret on worker api -> 401');
    }
    const worker = await fetch(`${base}/worker/next?wait=0`, { headers: auth });
    t.equal(worker.status, 204, 'correct secret works on worker api');
    const mcp = await rpc('ping');
    t.deepEqual(mcp.body.result, {}, 'correct secret works on /mcp');
});

test('mcp: initialize and tools/list', async t => {
    t.plan(3);
    const init = await rpc('initialize', {});
    t.equal(init.body.result.serverInfo.name, 'Maggie', 'initialize');
    const list = await rpc('tools/list');
    const names = list.body.result.tools.map(x => x.name);
    t.ok(names.includes('ask_maggie'), 'has ask_maggie');
    t.ok(names.includes('get_maggie_result'), 'has get_maggie_result');
});

test('worker: empty queue returns 204', async t => {
    t.plan(1);
    const res = await fetch(`${base}/worker/next?wait=1`, { headers: workerAuth });
    t.equal(res.status, 204, 'no content');
});

test('round trip: ask_maggie is delivered promptly and the reply comes back', async t => {
    t.plan(6);
    // The worker is already long-polling when Claude asks
    const workerLoop = (async () => {
        const task = await nextTask(10);
        t.equal(task.instruction, 'say hello', 'worker received instruction');
        t.equal(task.context, 'be brief', 'worker received context');
        await tiny.post({
            url: `${base}/worker/tasks/${task.id}/result`,
            headers: workerAuth,
            data: { status: 'done', result: 'hello from maggie' }
        });
    })();
    await new Promise(r => setTimeout(r, 300));

    const started = Date.now();
    const res = await rpc('tools/call', {
        name: 'ask_maggie',
        arguments: { instruction: 'say hello', context: 'be brief', wait_seconds: 10 }
    });
    await workerLoop;
    const out = JSON.parse(res.body.result.content[0].text);
    t.equal(out.status, 'done', 'task done');
    t.equal(out.result, 'hello from maggie', 'got reply');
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
        name: 'ask_maggie',
        arguments: { instruction: 'slow job', wait_seconds: 1 }
    });
    const pending = JSON.parse(res.body.result.content[0].text);
    t.equal(pending.status, 'pending', 'still pending');

    const task = await nextTask(2);
    t.equal(task.id, pending.task_id, 'worker gets the same task');
    await tiny.post({ url: `${base}/worker/tasks/${task.id}/result`, headers: workerAuth, data: { status: 'failed', result: 'nope' } });

    const later = await rpc('tools/call', { name: 'get_maggie_result', arguments: { task_id: pending.task_id } });
    const out = JSON.parse(later.body.result.content[0].text);
    t.equal(out.status, 'failed', 'failed status');
    t.equal(out.result, 'nope', 'failure message');
});

test('sandbox.end', async t => {
    t.plan(1);
    await sandbox.end();
    t.ok(true, 'sandbox ended');
});
