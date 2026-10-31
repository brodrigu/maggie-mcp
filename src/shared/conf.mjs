const isDeployed = ['staging', 'production'].includes(process.env.ARC_ENV);

const conf = {
    // Dedicated secret (not the shared pacific-apps JWT_SECRET): a token here can make OpenClaw run things.
    jwtSecretKey: process.env.BRIDGE_JWT_SECRET || (isDeployed ? undefined : 'local-dev-bridge-secret'),
    taskTtlSeconds: 60 * 60 * 24 * 60, // requests and responses are kept for 60 days
    maxWaitSeconds: 25, // API Gateway HTTP APIs cut integrations off at 30s
    pollIntervalMs: 500,
    isTest: process.env.NODE_ENV === 'test',
};

export default conf;
