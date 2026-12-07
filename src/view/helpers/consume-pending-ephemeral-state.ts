export type PendingEphemeralStateConsumption = {
    consumed: boolean;
    nextState: unknown;
};

export const getEphemeralStateLine = (state: unknown): number | null => {
    if (!state || typeof state !== 'object' || !('line' in state)) {
        return null;
    }
    const line = (state as { line?: unknown }).line;
    return typeof line === 'number' && Number.isInteger(line) && line >= 0
        ? line
        : null;
};

export const consumePendingEphemeralState = (
    pendingState: unknown,
    consumedState: unknown,
): PendingEphemeralStateConsumption => {
    const hasDayPlanSection =
        pendingState &&
        typeof pendingState === 'object' &&
        typeof (pendingState as { dayPlanSection?: unknown }).dayPlanSection ===
            'string';
    if (
        pendingState !== consumedState ||
        (getEphemeralStateLine(pendingState) === null && !hasDayPlanSection)
    ) {
        return { consumed: false, nextState: pendingState };
    }

    const remainingState = {
        ...(pendingState as Record<string, unknown>),
    };
    delete remainingState.line;
    delete remainingState.dayPlanSection;

    return {
        consumed: true,
        nextState:
            Object.keys(remainingState).length > 0 ? remainingState : null,
    };
};
