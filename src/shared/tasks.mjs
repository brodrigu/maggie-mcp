import arc from '@architect/functions';
import { ulid } from 'ulid';
import conf from './conf.mjs';

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const now = () => new Date().toISOString();
const ttl = () => Math.floor(Date.now() / 1000) + conf.taskTtlSeconds;

const clampWait = (seconds) => Math.max(0, Math.min(Number(seconds) || 0, conf.maxWaitSeconds));

export const createTask = async ({ instruction, context, createdBy }) => {
    const data = await arc.tables();
    const task = {
        id: ulid(),
        status: 'pending',
        instruction,
        context: context || null,
        createdBy,
        createdOn: now(),
        ttl: ttl(),
    };
    await data.tasks.put(task);
    return task;
};

export const getTask = async (id) => {
    const data = await arc.tables();
    return data.tasks.get({ id });
};

const isFinal = (task) => task && ['done', 'failed'].includes(task.status);

// Poll until the task reaches done/failed or the wait budget runs out.
export const waitForTask = async (id, waitSeconds) => {
    const deadline = Date.now() + clampWait(waitSeconds) * 1000;
    let task = await getTask(id);
    while (task && !isFinal(task) && Date.now() < deadline) {
        await sleep(conf.pollIntervalMs);
        task = await getTask(id);
    }
    return task;
};

// Atomically flip the oldest pending task to claimed; losing a race just tries the next one.
const claimOldest = async () => {
    const data = await arc.tables();
    const found = await data.tasks.query({
        IndexName: 'byStatus',
        KeyConditionExpression: '#s = :s',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':s': 'pending' },
        ScanIndexForward: true,
        Limit: 5,
    });
    for (const candidate of found.Items) {
        try {
            const res = await data._client.UpdateItem({
                TableName: await data.name('tasks'),
                Key: { id: candidate.id },
                UpdateExpression: 'SET #s = :claimed, claimedOn = :t',
                ConditionExpression: '#s = :pending',
                ExpressionAttributeNames: { '#s': 'status' },
                ExpressionAttributeValues: { ':claimed': 'claimed', ':pending': 'pending', ':t': now() },
                ReturnValues: 'ALL_NEW',
            });
            return res.Attributes;
        } catch (e) {
            if (e.name !== 'ConditionalCheckFailedException') {
                throw e;
            }
        }
    }
    return null;
};

// Long-poll for the next pending task; returns null on timeout.
export const claimNextTask = async (waitSeconds) => {
    const deadline = Date.now() + clampWait(waitSeconds) * 1000;
    for (;;) {
        const task = await claimOldest();
        if (task || Date.now() >= deadline) {
            return task;
        }
        await sleep(conf.pollIntervalMs);
    }
};

export const completeTask = async (id, { status, result }) => {
    const data = await arc.tables();
    const existing = await data.tasks.get({ id });
    if (!existing) {
        return { error: 'not found', code: 404 };
    }
    if (isFinal(existing)) {
        return { error: `task already ${existing.status}`, code: 409 };
    }
    const updated = { ...existing, status, result, completedOn: now() };
    await data.tasks.put(updated);
    return { task: updated };
};
