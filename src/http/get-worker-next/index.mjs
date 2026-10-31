import arc from '@architect/functions';
import { sendJSONResponse, sendResponse } from '@architect/shared/response.mjs';
import { withRole } from '@architect/shared/middleware.mjs';
import { claimNextTask } from '@architect/shared/tasks.mjs';

// Long-poll: holds the request open until a task arrives (200) or the wait ends (204)
const baseHandler = async (req) => {
    const task = await claimNextTask(req.query?.wait ?? 25);
    if (!task) {
        return sendResponse(204, '');
    }
    return sendJSONResponse(200, {
        id: task.id,
        instruction: task.instruction,
        context: task.context,
        createdOn: task.createdOn,
    });
};

export const handler = arc.http.async(withRole('openclaw', baseHandler));
