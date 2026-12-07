import { MandalaView } from 'src/view/view';
import Fuse, { FuseResult } from 'fuse.js';
import { writable, type Writable } from 'svelte/store';
import { DocumentStoreAction } from 'src/mandala-document/state/document-store-actions';
import { DocumentState } from 'src/mandala-document/state/document-state-type';
import type { SectionContentEdit } from 'src/mandala-document/runtime/patch-section-contents';
import type { SavedSearchMatch } from 'src/mandala-settings/state/settings-type';
import { compareSectionIds } from 'src/mandala-document/engine/section-utils';
import { MandalaSourceRuntime } from 'src/mandala-document/runtime/source-document-runtime';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';

type SearchItem = { sectionId: string; nodeId: string; content: string };
type CachedSearch = {
    query: string;
    fuzzySearch: boolean;
    results: Map<string, NodeSearchResult>;
};

const cachedSearchesByDocument = new WeakMap<
    object,
    Map<string, CachedSearch>
>();
const savedSearchRevisionsByDocument = new WeakMap<object, Writable<number>>();

export type NodeSearchResult = FuseResult<SearchItem>;

const STRUCTURAL_ACTIONS = new Set<DocumentStoreAction['type']>([
    'document/mandala/ensure-children',
    'document/mandala/ensure-core-theme',
    'document/mandala/clear-empty-subgrids',
]);

export class DocumentSearch {
    constructor(private view: MandalaView) {
        this.bindDocumentStore(view.documentStore);
    }
    private fuse: Fuse<SearchItem> | null = null;
    private fuzzySearch = false;
    private readonly fuses = new Map<boolean, Fuse<SearchItem>>();
    private readonly committedFuses = new Map<boolean, Fuse<SearchItem>>();
    private cachedSearches!: Map<string, CachedSearch>;
    savedSearchRevision!: Writable<number>;
    private collection = new Map<string, SearchItem>();
    private committedCollection = new Map<string, SearchItem>();
    private collectionInitialized = false;
    private committedCollectionInitialized = false;

    bindDocumentStore = (documentStore: object) => {
        if (this.documentStoreKey === documentStore) return;
        this.documentStoreKey = documentStore;
        this.cachedSearches =
            cachedSearchesByDocument.get(documentStore) ??
            new Map<string, CachedSearch>();
        cachedSearchesByDocument.set(documentStore, this.cachedSearches);
        this.savedSearchRevision =
            savedSearchRevisionsByDocument.get(documentStore) ?? writable(0);
        savedSearchRevisionsByDocument.set(
            documentStore,
            this.savedSearchRevision,
        );
        this.collection.clear();
        this.committedCollection.clear();
        this.fuses.clear();
        this.committedFuses.clear();
        this.fuse = null;
        this.collectionInitialized = false;
        this.committedCollectionInitialized = false;
    };

    private documentStoreKey: object | null = null;

    private buildCollectionFromDocument = (
        documentState: DocumentState,
        collection: Map<string, SearchItem>,
        source?: MandalaSourceRuntime,
    ) => {
        collection.clear();
        const liveLookup = source ?? this.view.getSectionLookup?.();
        const searchSource =
            liveLookup instanceof MandalaSourceRuntime &&
            !liveLookup.builtIndex &&
            this.view.getCurrentDayPlanDays?.()
                ? new MandalaSourceRuntime(liveLookup.source)
                : source;
        const lookup = searchSource ?? liveLookup;
        const sectionIds =
            searchSource?.getSectionIds() ??
            this.view.getSourceSectionIds?.() ??
            Object.keys(documentState.sections.section_id);
        for (const sectionId of sectionIds) {
            const nodeId =
                documentState.sections.section_id[sectionId] ??
                lookup?.getNodeId(sectionId);
            if (!nodeId) continue;
            const content =
                lookup?.getContent(sectionId) ??
                documentState.document.content[nodeId]?.content ??
                '';
            if (content.length === 0) continue;
            collection.set(sectionId, {
                sectionId,
                nodeId,
                content,
            });
        }
    };

    private rebuildFuse = (fuzzySearch: boolean) => {
        const fuse = this.createFuse(
            [...this.collection.values()],
            fuzzySearch,
        );
        this.fuses.set(fuzzySearch, fuse);
        this.fuzzySearch = fuzzySearch;
        this.fuse = fuse;
    };

    private createFuse = (collection: SearchItem[], fuzzySearch: boolean) =>
        new Fuse(collection, {
            keys: ['content'],
            threshold: fuzzySearch ? 0.4 : 0,
            shouldSort: true,
            isCaseSensitive: false,
            ignoreLocation: true,
        });

    private ensureLiveCollection = () => {
        const documentState = this.view.documentStore.getValue();
        if (!this.collectionInitialized) {
            this.buildCollectionFromDocument(documentState, this.collection);
            this.collectionInitialized = true;
        }
    };

    private ensureCommittedCollection = () => {
        const documentState = this.view.documentStore.getValue();
        if (!this.committedCollectionInitialized) {
            const markdown = this.view.getCommittedDayPlanMarkdown?.();
            this.buildCollectionFromDocument(
                documentState,
                this.committedCollection,
                markdown === undefined
                    ? undefined
                    : new MandalaSourceRuntime(
                          extractFrontmatter(markdown).body,
                      ),
            );
            this.committedCollectionInitialized = true;
        }
    };

    private ensureFuse = (fuzzySearch: boolean) => {
        this.ensureLiveCollection();
        const existing = this.fuses.get(fuzzySearch);
        if (existing) {
            this.fuse = existing;
            this.fuzzySearch = fuzzySearch;
            return existing;
        }
        this.rebuildFuse(fuzzySearch);
        return this.fuses.get(fuzzySearch)!;
    };

    private ensureCommittedFuse = (fuzzySearch: boolean) => {
        this.ensureCommittedCollection();
        const existing = this.committedFuses.get(fuzzySearch);
        if (existing) return existing;
        const fuse = this.createFuse(
            [...this.committedCollection.values()],
            fuzzySearch,
        );
        this.committedFuses.set(fuzzySearch, fuse);
        return fuse;
    };

    private upsertSection = (
        documentState: DocumentState,
        sectionId: string,
    ) => {
        const nodeId = documentState.sections.section_id[sectionId];
        if (!nodeId) {
            this.collection.delete(sectionId);
            return;
        }
        const content =
            documentState.document.content[nodeId]?.content ??
            this.view.getContentForNode?.(nodeId) ??
            '';
        if (content.length === 0) {
            this.collection.delete(sectionId);
            return;
        }
        this.collection.set(sectionId, {
            sectionId,
            nodeId,
            content,
        });
    };

    private updateFuseCollection = () => {
        if (this.view.getCurrentDayPlanDays?.()) {
            this.resetIndex();
            return;
        }
        const collection = [...this.collection.values()];
        for (const fuse of this.fuses.values()) fuse.setCollection(collection);
    };

    private normalizeForLiteralSearch = (value: string) =>
        value.replace(/⭕️?/gu, '⭕').toLocaleLowerCase();

    private getCacheKey = (query: string, fuzzySearch: boolean) =>
        `${fuzzySearch ? 'fuzzy' : 'literal'}:${this.normalizeForLiteralSearch(query)}`;

    private getLiteralResult = (
        item: SearchItem,
        query: string,
    ): NodeSearchResult | null => {
        const content = this.normalizeForLiteralSearch(item.content);
        const pattern = this.normalizeForLiteralSearch(query);
        if (!pattern || !content.includes(pattern)) return null;
        return { item, refIndex: 0, score: 0 };
    };

    private getFuzzyResult = (
        item: SearchItem,
        query: string,
    ): NodeSearchResult | null =>
        this.createFuse([item], true).search(query)[0] ?? null;

    private updateCachedSection = (
        sectionId: string,
        item: SearchItem | null,
    ) => {
        for (const cached of this.cachedSearches.values()) {
            const result = item
                ? cached.fuzzySearch
                    ? this.getFuzzyResult(item, cached.query)
                    : this.getLiteralResult(item, cached.query)
                : null;
            if (!result) {
                cached.results.delete(sectionId);
            } else if (cached.results.has(sectionId)) {
                cached.results.set(sectionId, result);
            } else {
                const entries = [...cached.results];
                const index = entries.findIndex(
                    ([id]) => compareSectionIds(sectionId, id) < 0,
                );
                entries.splice(index < 0 ? entries.length : index, 0, [
                    sectionId,
                    result,
                ]);
                cached.results = new Map(entries);
            }
        }
    };

    applyDocumentAction = (
        action: DocumentStoreAction,
        documentState: DocumentState,
    ) => {
        if (action.type === 'document/file/load-from-disk') {
            this.resetAll();
            return;
        }

        if (!this.collectionInitialized) {
            // lazy init keeps startup cheap
            return;
        }

        if (action.type === 'document/update-node-content') {
            const sectionId =
                documentState.sections.id_section[action.payload.nodeId];
            if (!sectionId) return;
            this.upsertSection(documentState, sectionId);
            this.updateFuseCollection();
            return;
        }

        if (action.type === 'document/update-multiple-node-content') {
            for (const update of action.payload.updates) {
                const sectionId =
                    documentState.sections.id_section[update.nodeId];
                if (!sectionId) continue;
                this.upsertSection(documentState, sectionId);
            }
            this.updateFuseCollection();
            return;
        }

        if (action.type === 'document/mandala/swap') {
            const mutation = documentState.meta.mandalaV2.lastMutation;
            if (mutation?.actionType === action.type && !mutation.structural) {
                if (mutation.changedSections.length > 0) {
                    for (const sectionId of mutation.changedSections) {
                        this.upsertSection(documentState, sectionId);
                    }
                    this.updateFuseCollection();
                }
                return;
            }
            this.collectionInitialized = false;
            this.fuse = null;
            this.fuses.clear();
            return;
        }

        if (STRUCTURAL_ACTIONS.has(action.type)) {
            this.collectionInitialized = false;
            this.fuse = null;
            this.fuses.clear();
        }
    };

    applyCommittedEdits = (edits: SectionContentEdit[]) => {
        if (
            edits.length === 0 ||
            (!this.collectionInitialized &&
                !this.committedCollectionInitialized &&
                this.cachedSearches.size === 0)
        )
            return;
        const documentState = this.view.documentStore.getValue();
        const updatedItems = new Map<string, SearchItem | null>();
        for (const edit of edits) {
            const nodeId =
                documentState.sections.section_id[edit.sectionId] ??
                this.view.getSectionLookup?.().getNodeId(edit.sectionId);
            if (!nodeId || edit.after.length === 0) {
                this.collection.delete(edit.sectionId);
                this.committedCollection.delete(edit.sectionId);
                updatedItems.set(edit.sectionId, null);
                continue;
            }
            const item = {
                sectionId: edit.sectionId,
                nodeId,
                content: edit.after,
            };
            updatedItems.set(edit.sectionId, item);
            if (this.collectionInitialized) {
                this.collection.set(edit.sectionId, item);
            }
            if (this.committedCollectionInitialized) {
                this.committedCollection.set(edit.sectionId, item);
            }
        }
        if (this.collectionInitialized) this.updateFuseCollection();
        if (this.committedCollectionInitialized) {
            if (this.view.getCurrentDayPlanDays?.()) {
                this.committedFuses.clear();
            } else if (this.committedFuses.size > 0) {
                const committedCollection = [
                    ...this.committedCollection.values(),
                ];
                for (const fuse of this.committedFuses.values())
                    fuse.setCollection(committedCollection);
            }
        }
        if (
            this.committedCollectionInitialized ||
            this.cachedSearches.size > 0
        ) {
            for (const [sectionId, item] of updatedItems) {
                this.updateCachedSection(sectionId, item);
            }
            this.savedSearchRevision.update((value) => value + 1);
        }
    };

    applyCommittedStructure = () => {
        this.resetAll();
    };

    disposeSharedCache = () => {
        this.resetAll();
        cachedSearchesByDocument.delete(this.view.documentStore);
        savedSearchRevisionsByDocument.delete(this.view.documentStore);
    };

    resetIndex = () => {
        this.fuse = null;
        this.fuses.clear();
    };

    resetAll = () => {
        this.collectionInitialized = false;
        this.collection.clear();
        this.committedCollectionInitialized = false;
        this.committedCollection.clear();
        this.fuse = null;
        this.fuses.clear();
        this.cachedSearches.clear();
        this.committedFuses.clear();
        this.savedSearchRevision.update((value) => value + 1);
    };

    search = (query: string) => {
        const fuzzySearch = this.view.viewStore.getValue().search.fuzzySearch;
        const results = this.ensureFuse(fuzzySearch).search(query);
        const map = new Map<string, NodeSearchResult>();
        for (const result of results) map.set(result.item.sectionId, result);
        return map;
    };

    searchSaved = (query: string, match: SavedSearchMatch = 'literal') => {
        const fuzzySearch = match === 'fuzzy';
        const key = this.getCacheKey(query, fuzzySearch);
        const cached = this.cachedSearches.get(key);
        if (cached) return cached.results;
        this.ensureCommittedCollection();
        const map = new Map<string, NodeSearchResult>();
        if (fuzzySearch) {
            for (const result of this.ensureCommittedFuse(true).search(query)) {
                map.set(result.item.sectionId, result);
            }
        } else {
            for (const item of this.committedCollection.values()) {
                const result = this.getLiteralResult(item, query);
                if (result) map.set(item.sectionId, result);
            }
        }
        const results = new Map(
            [...map].sort(([left], [right]) => compareSectionIds(left, right)),
        );
        this.cachedSearches.set(key, { query, fuzzySearch, results });
        return results;
    };
}
