import { describe, expect, it } from 'vitest';
import { contentStore } from 'src/mandala-display/stores/document-derived-stores';
import { Store } from 'src/shared/store/store';

describe('document-derived-stores contentStore', () => {
    type TestView = {
        documentStore: Store<
            {
                document: {
                    content: Record<string, { content: string }>;
                };
            },
            { content: string }
        >;
    };

    const createView = (): TestView => {
        const documentStore = new Store<
            {
                document: {
                    content: Record<string, { content: string }>;
                };
            },
            { content: string }
        >(
            {
                document: {
                    content: {
                        'node-1': {
                            content: 'hello',
                        },
                    },
                },
            },
            () => {
                throw new Error('reducer should not run in contentStore tests');
            },
        );
        return {
            documentStore,
        };
    };

    it('shows the committed content for the active node', () => {
        const view = createView();
        const values: string[] = [];
        const store = contentStore(view, 'node-1');
        const unsubscribe = store.subscribe((value) => {
            values.push(value);
        });

        expect(values.at(-1)).toBe('hello');
        unsubscribe();
    });

    it('updates after the document store publishes a committed change', () => {
        const documentStore = new Store(
            {
                document: {
                    content: {
                        'node-1': {
                            content: 'hello',
                        },
                    },
                },
            },
            (state, action: { content: string }) => {
                state.document.content['node-1'].content = action.content;
                return state;
            },
        );
        const view: TestView = {
            documentStore,
        };
        const values: string[] = [];
        const unsubscribe = contentStore(view, 'node-1').subscribe((value) => {
            values.push(value);
        });

        documentStore.dispatch({ content: 'hello world' });

        expect(values.at(-1)).toBe('hello world');
        unsubscribe();
    });
});
