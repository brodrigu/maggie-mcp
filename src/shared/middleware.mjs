import { createHash, timingSafeEqual } from 'node:crypto';
import conf from './conf.mjs';
import { sendResponse, sendOptionsResponse } from './response.mjs';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400'
};

export const withCORS = (handler) => {
    return async (req, ...args) => {
        const method = req.requestContext?.http?.method || req.httpMethod || req.method;
        if (method === 'OPTIONS') {
            return sendOptionsResponse();
        }
        const response = await handler(req, ...args);
        if (response && typeof response === 'object') {
            response.headers = { ...corsHeaders, ...(response.headers || {}) };
        }
        return response;
    };
};

const getToken = (req) => {
    const header = req.headers?.authorization || req.headers?.Authorization;
    if (header) {
        const parts = header.split(' ');
        return parts.length === 2 && parts[0].toLowerCase() === 'bearer' ? parts[1] : null;
    }
    return req.query?.token || null;
};

const digest = (value) => createHash('sha256').update(value).digest();

const secretMatches = (given) => timingSafeEqual(digest(given), digest(conf.sharedSecret));

// Requires the shared secret as a Bearer token (or ?token= fallback)
export const withAuth = (handler) => {
    return async (req) => {
        if (!conf.sharedSecret) {
            console.log('BRIDGE_SECRET is not configured');
            return sendResponse(500, 'server misconfigured');
        }
        const token = getToken(req);
        if (!token) {
            return sendResponse(401, 'missing token');
        }
        if (!secretMatches(token)) {
            return sendResponse(401, 'invalid token');
        }
        return handler(req);
    };
};
