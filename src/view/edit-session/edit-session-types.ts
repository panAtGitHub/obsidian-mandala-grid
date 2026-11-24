export type EditSessionState = {
    activeNodeId: string | null;
    isInSidebar: boolean;
    bufferContent: string;
    dirty: boolean;
    lastCommittedContent: string;
};

export type EditSessionCommitPayload = {
    nodeId: string;
    content: string;
    previousContent: string;
    isInSidebar: boolean;
};
