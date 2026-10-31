import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { createTask, waitForTask } from '../tasks.mjs';
import conf from '../conf.mjs';
import { formatTask } from './format.mjs';

const inputSchema = z.object({
    instruction: z.string().min(1, 'Instruction is required').describe('What you want OpenClaw to do, in plain language'),
    context: z.string().optional().describe('Optional extra context OpenClaw needs to do the task'),
    wait_seconds: z.number().int().min(0).max(conf.maxWaitSeconds).optional()
        .describe(`How long to wait for OpenClaw's reply (default ${conf.maxWaitSeconds}s). If it is not done in time, use get_openclaw_result with the returned task_id.`)
});

export default {
    name: 'ask_openclaw',
    description: 'Send a task to the OpenClaw instance and wait for its response. Returns the result, or a task_id to check later if OpenClaw is still working.',
    inputSchema: zodToJsonSchema(inputSchema),
    async handler(params, user) {
        const { instruction, context, wait_seconds } = inputSchema.parse(params);
        const task = await createTask({ instruction, context, createdBy: user.email || user.sub || 'claude' });
        const finished = await waitForTask(task.id, wait_seconds ?? conf.maxWaitSeconds);
        return formatTask(finished);
    }
};
