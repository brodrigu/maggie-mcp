export const formatTask = (task) => {
    if (!task) {
        throw new Error('Task not found (it may have expired)');
    }
    const out = { task_id: task.id, status: task.status };
    if (task.status === 'done' || task.status === 'failed') {
        out.result = task.result;
    } else {
        out.note = task.status === 'claimed'
            ? 'OpenClaw picked this up and is working on it'
            : 'Waiting for OpenClaw to pick this up';
    }
    return [{ type: 'text', text: JSON.stringify(out, null, 2) }];
};
