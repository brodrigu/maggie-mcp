import arc from '@architect/functions';
import { withCORS, withAuth } from '@architect/shared/middleware.mjs';
import { handleRPCRequest } from '@architect/shared/rpc.mjs';
import { tools } from '@architect/shared/tools/index.mjs';

const baseHandler = async (req) => {
    return await handleRPCRequest(req, tools);
};

export const handler = arc.http.async(withCORS(withAuth(baseHandler)));
