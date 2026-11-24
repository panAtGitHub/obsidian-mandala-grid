import { get, writable, type Readable } from 'svelte/store';
import type {
    EditSessionCommitPayload,
    EditSessionState,
} from 'src/view/edit-session/edit-session-types';

const createDefaultState = (): EditSessionState => ({
    activeNodeId: null,
    isInSidebar: false,
    bufferContent: '',
    dirty: false,
    lastCommittedContent: '',
});

export class EditSessionService {
    private composing = false;
    private readonly state = writable<EditSessionState>(createDefaultState());
    private saving: Promise<boolean> | null = null;
    private sessionVersion = 0;
    readonly stateStore: Readable<EditSessionState>;

    constructor(
        private readonly onCommit: (
            payload: EditSessionCommitPayload,
        ) => Promise<boolean> | boolean | void,
    ) {
        this.stateStore = {
            subscribe: this.state.subscribe,
        };
    }

    startSession(nodeId: string, isInSidebar: boolean, initialContent: string) {
        const current = get(this.state);
        if (
            current.activeNodeId === nodeId &&
            current.isInSidebar === isInSidebar &&
            current.lastCommittedContent === initialContent
        ) {
            return;
        }
        this.composing = false;
        this.sessionVersion += 1;
        this.state.set({
            activeNodeId: nodeId,
            isInSidebar,
            bufferContent: initialContent,
            dirty: false,
            lastCommittedContent: initialContent,
        });
    }

    updateBuffer(content: string) {
        const current = get(this.state);
        if (!current.activeNodeId) return;

        const dirty = content !== current.lastCommittedContent;
        this.state.update((state) => ({
            ...state,
            bufferContent: content,
            dirty,
        }));
    }

    setComposing(composing: boolean) {
        if (this.composing === composing) return;
        this.composing = composing;
    }

    requestSave() {
        if (this.saving) return this.saving;
        const draft = get(this.state);
        if (!draft.activeNodeId || !draft.dirty) return Promise.resolve(true);
        if (this.composing) return Promise.resolve(false);
        const version = this.sessionVersion;
        const saving = Promise.resolve(
            this.onCommit({
                nodeId: draft.activeNodeId,
                content: draft.bufferContent,
                previousContent: draft.lastCommittedContent,
                isInSidebar: draft.isInSidebar,
            }),
        )
            .then((accepted) => {
                if (accepted === false || version !== this.sessionVersion)
                    return false;
                this.state.update((state) => ({
                    ...state,
                    lastCommittedContent: draft.bufferContent,
                    dirty: state.bufferContent !== draft.bufferContent,
                }));
                return !get(this.state).dirty;
            })
            .finally(() => {
                this.saving = null;
            });
        this.saving = saving;
        return saving;
    }

    waitForSave() {
        return this.saving ?? Promise.resolve(true);
    }

    endSession() {
        this.composing = false;
        this.sessionVersion += 1;
        this.state.set(createDefaultState());
    }
}
