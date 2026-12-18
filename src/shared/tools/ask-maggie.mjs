import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { createTask, waitForTask } from '../tasks.mjs';
import conf from '../conf.mjs';
import { formatTask } from './format.mjs';

const inputSchema = z.object({
    instruction: z.string().min(1, 'Instruction is required').describe('What you want Maggie to do, in plain language'),
    context: z.string().optional().describe('Optional extra context Maggie needs to do the task'),
    wait_seconds: z.number().int().min(0).max(conf.maxWaitSeconds).optional()
        .describe(`How long to wait for Maggie's reply (default ${conf.maxWaitSeconds}s). If she is not done in time, use get_maggie_result with the returned task_id.`)
});

export default {
    name: 'ask_maggie',
    description: 'Send a task to Maggie and wait for her response. Returns the result, or a task_id to check later if Maggie is still working.',
    inputSchema: zodToJsonSchema(inputSchema),
    async handler(params) {
        const { instruction, context, wait_seconds } = inputSchema.parse(params);
        const task = await createTask({ instruction, context, createdBy: 'claude' });
        const finished = await waitForTask(task.id, wait_seconds ?? conf.maxWaitSeconds);
        return formatTask(finished);
    }
};
