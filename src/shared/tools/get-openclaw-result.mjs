import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { waitForTask } from '../tasks.mjs';
import conf from '../conf.mjs';
import { formatTask } from './format.mjs';

const inputSchema = z.object({
    task_id: z.string().min(1, 'task_id is required').describe('The task_id returned by ask_openclaw'),
    wait_seconds: z.number().int().min(0).max(conf.maxWaitSeconds).optional()
        .describe('How long to wait for completion before returning the current status (default 0)')
});

export default {
    name: 'get_openclaw_result',
    description: 'Check the status or result of a task previously sent to OpenClaw.',
    inputSchema: zodToJsonSchema(inputSchema),
    async handler(params) {
        const { task_id, wait_seconds } = inputSchema.parse(params);
        const task = await waitForTask(task_id, wait_seconds ?? 0);
        return formatTask(task);
    }
};
