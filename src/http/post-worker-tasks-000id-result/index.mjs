import arc from '@architect/functions';
import { sendJSONResponse, sendResponse } from '@architect/shared/response.mjs';
import { withRole } from '@architect/shared/middleware.mjs';
import { completeTask } from '@architect/shared/tasks.mjs';

const baseHandler = async (req) => {
    const { status = 'done', result } = req.body || {};
    if (!['done', 'failed'].includes(status)) {
        return sendResponse(400, "status must be 'done' or 'failed'");
    }
    const outcome = await completeTask(req.params.id, { status, result: result ?? null });
    if (outcome.error) {
        return sendResponse(outcome.code, outcome.error);
    }
    return sendJSONResponse(200, { id: outcome.task.id, status: outcome.task.status });
};

export const handler = arc.http.async(withRole('openclaw', baseHandler));
