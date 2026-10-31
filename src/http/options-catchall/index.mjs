import arc from '@architect/functions';
import { withCORS } from '@architect/shared/middleware.mjs';
import { sendOptionsResponse } from '@architect/shared/response.mjs';

const baseHandler = async () => {
    return sendOptionsResponse();
};

export const handler = arc.http.async(withCORS(baseHandler));
