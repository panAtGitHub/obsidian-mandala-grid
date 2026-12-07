import { describe, expect, it, vi } from 'vitest';
import { MandalaSourceRuntime } from 'src/mandala-document/runtime/source-document-runtime';
import { DocumentSearch } from 'src/stores/view/subscriptions/effects/document-search/document-search';
import Fuse from 'fuse.js';

describe('DocumentSearch', () => {
    it('starts an annual saved search from disk and orders fuzzy hits by section', () => {
        const disk = '<!--section: 1-->tomatto\n<!--section: 2-->tomato';
        const live = new MandalaSourceRuntime(
            disk.replace('tomatto', 'pending edit'),
        );
        const view = {
            documentStore: {
                getValue: () => ({ sections: { section_id: {} } }),
            },
            viewStore: { getValue: () => ({ search: { fuzzySearch: false } }) },
            getSectionLookup: () => live,
            getSourceSectionIds: () => live.getSectionIds(),
            getCommittedDayPlanMarkdown: () => disk,
        };
        const search = new DocumentSearch(view as never);
        expect(search.search('pending edit').has('1')).toBe(true);
        expect(search.searchSaved('pending edit').size).toBe(0);
        expect([...search.searchSaved('tomato', 'fuzzy').keys()]).toEqual([
            '1',
            '2',
        ]);
    });

    it('invalidates annual Fuse indexes on save and rebuilds only on a query', () => {
        const runtime = new MandalaSourceRuntime(
            '<!--section: 1-->match\n<!--section: 2-->another match',
        );
        const node = runtime.getNodeId('1')!;
        const state = {
            sections: {
                section_id: { '1': node },
                id_section: { [node]: '1' },
            },
            document: { content: { [node]: { content: 'match' } } },
        };
        const search = new DocumentSearch({
            documentStore: { getValue: () => state },
            viewStore: { getValue: () => ({ search: { fuzzySearch: false } }) },
            getSectionLookup: () => runtime,
            getSourceSectionIds: () => runtime.getSectionIds(),
            getCurrentDayPlanDays: () => 365,
        } as never);
        search.search('match');
        search.searchSaved('another', 'fuzzy');
        const setCollection = vi.spyOn(Fuse.prototype, 'setCollection');
        try {
            state.document.content[node].content = 'new match';
            search.applyDocumentAction(
                {
                    type: 'document/update-node-content',
                    payload: { nodeId: node, content: 'new match' },
                } as never,
                state as never,
            );
            search.applyCommittedEdits([
                { sectionId: '1', before: 'match', after: 'new match' },
            ]);
            expect(
                setCollection.mock.calls.every(([items]) => items.length === 1),
            ).toBe(true);
            setCollection.mockClear();
            expect(search.search('new match').has('1')).toBe(true);
            expect(
                setCollection.mock.calls.some(([items]) => items.length === 2),
            ).toBe(true);
        } finally {
            setCollection.mockRestore();
        }
    });

    it('reads all source sections without hydrating the reactive document', () => {
        const runtime = new MandalaSourceRuntime(
            [
                '<!--section: 1-->visible',
                '<!--section: 2-->searchable source content',
            ].join('\n'),
        );
        const ensureFullHydrated = vi.fn();
        const view = {
            documentStore: {
                getValue: () => ({
                    sections: {
                        section_id: {
                            '1': runtime.getNodeId('1'),
                        },
                    },
                    document: {
                        content: {
                            [runtime.getNodeId('1') ?? '']: {
                                content: 'visible',
                            },
                        },
                    },
                }),
            },
            viewStore: {
                getValue: () => ({ search: { fuzzySearch: false } }),
            },
            getSectionLookup: () => runtime.lookup,
            getSourceSectionIds: () => runtime.index.canonicalOrderedIds,
            ensureFullHydrated,
        };

        const search = new DocumentSearch(view as never);
        const results = search.search('searchable');

        expect(results.get('2')?.item.content).toBe(
            'searchable source content',
        );
        expect(ensureFullHydrated).not.toHaveBeenCalled();
    });

    it('reuses saved-search results and updates only the changed section', () => {
        const runtime = new MandalaSourceRuntime(
            ['<!--section: 1-->⭕️ open', '<!--section: 2-->✅ done'].join('\n'),
        );
        const nodeOne = runtime.getNodeId('1') ?? '';
        const nodeTwo = runtime.getNodeId('2') ?? '';
        const documentState = {
            sections: {
                section_id: { '1': nodeOne, '2': nodeTwo },
                id_section: { [nodeOne]: '1', [nodeTwo]: '2' },
            },
            document: {
                content: {
                    [nodeOne]: { content: '⭕️ open' },
                    [nodeTwo]: { content: '✅ done' },
                },
            },
            meta: { mandalaV2: { contentRevision: 0 } },
        };
        const view = {
            documentStore: { getValue: () => documentState },
            viewStore: { getValue: () => ({ search: { fuzzySearch: false } }) },
            getSectionLookup: () => runtime.lookup,
            getSourceSectionIds: () => runtime.index.canonicalOrderedIds,
        };
        const search = new DocumentSearch(view as never);
        const first = search.searchSaved('⭕️');
        expect(Array.from(first.keys())).toEqual(['1']);
        expect(search.searchSaved('⭕️')).toBe(first);

        documentState.document.content[nodeOne].content = '✅ open';
        search.applyDocumentAction(
            {
                type: 'document/update-node-content',
                payload: { nodeId: nodeOne, content: '✅ open' },
            } as never,
            documentState as never,
        );

        expect(Array.from(search.searchSaved('⭕️').keys())).toEqual(['1']);
        search.applyCommittedEdits([
            { sectionId: '1', before: '⭕️ open', after: '✅ open' },
        ]);
        expect(search.searchSaved('⭕️')).toEqual(new Map());
        expect(Array.from(search.searchSaved('✅').keys())).toEqual(['1', '2']);
    });

    it('does not build a full collection for a committed edit before search is used', () => {
        const runtime = new MandalaSourceRuntime(
            '<!--section: 1-->old\n<!--section: 2-->other',
        );
        const nodeOne = runtime.getNodeId('1') ?? '';
        const documentState = {
            sections: {
                section_id: { '1': nodeOne },
                id_section: { [nodeOne]: '1' },
            },
            document: { content: { [nodeOne]: { content: 'new' } } },
            meta: { mandalaV2: { contentRevision: 1 } },
        };
        const getSourceSectionIds = vi.fn(() => {
            throw new Error('collection should remain lazy');
        });
        const view = {
            documentStore: { getValue: () => documentState },
            viewStore: { getValue: () => ({ search: { fuzzySearch: false } }) },
            getSectionLookup: () => runtime.lookup,
            getSourceSectionIds,
        };

        const search = new DocumentSearch(view as never);
        search.applyCommittedEdits([
            { sectionId: '1', before: 'old', after: 'new' },
        ]);

        expect(getSourceSectionIds).not.toHaveBeenCalled();
    });

    it('updates a shared saved-search cache from another pane without building its index', () => {
        const runtime = new MandalaSourceRuntime('<!--section: 1-->old');
        const nodeOne = runtime.getNodeId('1') ?? '';
        const documentState = {
            sections: {
                section_id: { '1': nodeOne },
                id_section: { [nodeOne]: '1' },
            },
            document: { content: { [nodeOne]: { content: 'old' } } },
            meta: { mandalaV2: { contentRevision: 0 } },
        };
        const documentStore = { getValue: () => documentState };
        const view = {
            documentStore,
            viewStore: { getValue: () => ({ search: { fuzzySearch: false } }) },
            getSectionLookup: () => runtime.lookup,
            getSourceSectionIds: () => runtime.index.canonicalOrderedIds,
        };
        const firstPane = new DocumentSearch(view as never);
        expect(firstPane.searchSaved('old')).toHaveProperty('size', 1);

        const secondPane = new DocumentSearch(view as never);
        documentState.document.content[nodeOne].content = 'new';
        secondPane.applyCommittedEdits([
            { sectionId: '1', before: 'old', after: 'new' },
        ]);

        expect(firstPane.searchSaved('old')).toEqual(new Map());
    });

    it('keeps a newly matching saved-search section in section order', () => {
        const runtime = new MandalaSourceRuntime(
            '<!--section: 1-->one\n<!--section: 2-->match',
        );
        const nodeOne = runtime.getNodeId('1') ?? '';
        const nodeTwo = runtime.getNodeId('2') ?? '';
        const documentState = {
            sections: {
                section_id: { '1': nodeOne, '2': nodeTwo },
                id_section: { [nodeOne]: '1', [nodeTwo]: '2' },
            },
            document: {
                content: {
                    [nodeOne]: { content: 'one' },
                    [nodeTwo]: { content: 'match' },
                },
            },
            meta: { mandalaV2: { contentRevision: 0 } },
        };
        const view = {
            documentStore: { getValue: () => documentState },
            viewStore: { getValue: () => ({ search: { fuzzySearch: false } }) },
            getSectionLookup: () => runtime.lookup,
            getSourceSectionIds: () => runtime.index.canonicalOrderedIds,
        };
        const search = new DocumentSearch(view as never);
        search.searchSaved('match');
        documentState.document.content[nodeOne].content = 'match';
        search.applyCommittedEdits([
            { sectionId: '1', before: 'one', after: 'match' },
        ]);

        expect(Array.from(search.searchSaved('match').keys())).toEqual([
            '1',
            '2',
        ]);
    });
});
