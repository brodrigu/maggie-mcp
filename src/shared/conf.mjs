const isDeployed = ['staging', 'production'].includes(process.env.ARC_ENV);

const conf = {
    // Shared secret sent as `Authorization: Bearer <secret>` by both the MCP client and the worker.
    // Anyone holding it can make the worker run Claude Code, so use a long random value.
    sharedSecret: process.env.BRIDGE_SECRET || (isDeployed ? undefined : 'local-dev-bridge-secret'),
    taskTtlSeconds: 60 * 60 * 24 * 60, // requests and responses are kept for 60 days
    maxWaitSeconds: 25, // API Gateway HTTP APIs cut integrations off at 30s
    pollIntervalMs: 500,
    isTest: process.env.NODE_ENV === 'test',
};

export default conf;
