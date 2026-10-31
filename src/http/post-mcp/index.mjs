import arc from '@architect/functions';
import { withCORS, withRole } from '@architect/shared/middleware.mjs';
import { handleRPCRequest } from '@architect/shared/rpc.mjs';
import { tools } from '@architect/shared/tools/index.mjs';

const baseHandler = async (req, user) => {
    return await handleRPCRequest(req, tools, user);
};

export const handler = arc.http.async(withCORS(withRole('claude', baseHandler)));
