import arc from '@architect/functions';
import { sendJSONResponse } from '@architect/shared/response.mjs';

export const handler = arc.http.async(async () => {
    return sendJSONResponse(200, { message: 'maggie-mcp is running' });
});
