import { sendRPCResponse } from './response.mjs';

export const handleRPCRequest = async (req, tools, user) => {
    let body;
    try {
        body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    } catch (error) {
        return sendRPCResponse(null, null, { code: -32700, message: 'Parse error' });
    }

    if (!body || body.jsonrpc !== '2.0') {
        return sendRPCResponse(body?.id ?? null, null, { code: -32600, message: 'Invalid Request' });
    }

    // Notifications (no id) get an empty 202 per the MCP streamable HTTP transport
    if (body.id === undefined) {
        return { statusCode: 202, body: '' };
    }

    switch (body.method) {
    case 'initialize':
        return sendRPCResponse(body.id, {
            protocolVersion: '2025-06-18',
            capabilities: { tools: {} },
            serverInfo: { name: 'OpenClaw Bridge', version: '1.0.0' }
        });
    case 'ping':
        return sendRPCResponse(body.id, {});
    case 'tools/list':
        return sendRPCResponse(body.id, {
            tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))
        });
    case 'tools/call':
        return handleToolsCall(body.id, body.params, tools, user);
    default:
        return sendRPCResponse(body.id, null, { code: -32601, message: 'Method not found' });
    }
};

const handleToolsCall = async (id, params, tools, user) => {
    const tool = tools.find(t => t.name === params?.name);
    if (!tool) {
        return sendRPCResponse(id, null, { code: -32601, message: 'Tool not found' });
    }
    try {
        const content = await tool.handler(params.arguments || {}, user);
        return sendRPCResponse(id, { content });
    } catch (error) {
        return sendRPCResponse(id, null, {
            code: -32603,
            message: 'Internal error',
            data: error.message
        });
    }
};
