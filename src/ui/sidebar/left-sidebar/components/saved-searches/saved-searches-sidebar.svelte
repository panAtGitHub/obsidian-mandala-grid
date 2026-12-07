<script lang="ts">
    import { Menu, Platform } from 'obsidian';
    import { onMount, tick } from 'svelte';
    import { derived } from 'svelte/store';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import type { SavedSearch } from 'src/mandala-settings/state/settings-type';
    import { getCurrentFileSavedSearches } from 'src/mandala-settings/state/current-file/current-file-preferences';
    import { getSavedSearchKey } from 'src/mandala-settings/state/saved-searches';
    import {
        navigateToSearchResult,
        previewSearchResult,
    } from 'src/mandala-interaction/helpers/search-utils';
    import { compareSectionIds } from 'src/mandala-display/palette/section-colors';
    import { tx } from 'src/lang/translate';
    import { ActivePinnedCardStore } from 'src/stores/ui/derived/pinned-cards-sidebar';
    import { setActiveSidebarNode } from 'src/stores/view/subscriptions/actions/set-active-sidebar-node';
    import { focusContainer } from 'src/stores/view/subscriptions/effects/focus-container';
    import { closeNodeEditor } from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content';
    import { isMandalaEditing } from 'src/view/helpers/editor-focus-state';
    import { SectionColorBySectionStore } from 'src/mandala-display/stores/section-colors-store';
    import { MandalaColorIndicatorOpacityStore } from 'src/mandala-settings/state/derived/view-settings-store';
    import { resolveSidebarCardStyle } from 'src/ui/sidebar/left-sidebar/helpers/resolve-sidebar-card-style';
    import {
        parseSidebarItemContent,
        type SidebarItemContent,
    } from 'src/ui/sidebar/left-sidebar/helpers/parse-sidebar-item-content';
    import type { NodeSearchResult } from 'src/stores/view/subscriptions/effects/document-search/document-search';
    import type { MobileSavedSearchReturnSnapshot } from 'src/stores/view/view-state-type';
    import PinnedCardItem from '../pinned-cards/pinned-card-item.svelte';
    import {
        focusSidebarItem,
        reconcileSidebarFocus,
        requestLeftSidebarFocus,
        resolveSavedSearchReturnSection,
        resolveSavedSearchScrollTop,
        type SavedSearchBrowseHistory,
    } from 'src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus';

    const view = getView();
    const activePinnedCard = ActivePinnedCardStore(view);
    const leftSidebarCardDisplay = derived(
        view.viewStore,
        (state) => state.ui.leftSidebarCardDisplay,
    );
    const sidebarMode = derived(
        view.viewStore,
        (state) => state.ui.leftSidebarMode,
    );
    const colorIndicatorOpacity = MandalaColorIndicatorOpacityStore(view);
    const sectionColors = SectionColorBySectionStore(view);
    const sidebarSearchKey = derived(
        view.viewStore,
        (state) => state.ui.leftSidebarSearchKey,
    );
    const savedSearchState = derived(
        [
            view.plugin.settings,
            view.documentStore,
            view.documentSearch.savedSearchRevision,
        ],
        ([settings, documentState]) => ({
            searches: getCurrentFileSavedSearches(view),
            contentRevision: documentState.meta.mandalaV2.contentRevision,
            filePath: view.getCurrentFilePath(),
            settings,
        }),
    );

    let selectedSearch: SavedSearch | null = null;
    let results: NodeSearchResult[] = [];
    type SidebarSearchResult = NodeSearchResult &
        SidebarItemContent & { section: string; nodeId: string };
    let sidebarResults: SidebarSearchResult[] = [];
    const sidebarContentCache: Record<
        string,
        { content: string; parsed: SidebarItemContent }
    > = Object.create(null) as Record<
        string,
        { content: string; parsed: SidebarItemContent }
    >;

    $: searches = $savedSearchState.searches;
    $: selectedSearch =
        searches.find(
            (item) => getSavedSearchKey(item.query) === $sidebarSearchKey,
        ) ??
        searches[0] ??
        null;
    $: if (
        selectedSearch &&
        getSavedSearchKey(selectedSearch.query) !== $sidebarSearchKey
    ) {
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-search-key',
            payload: { key: getSavedSearchKey(selectedSearch.query) },
        });
    }
    $: results = (() => {
        if ($sidebarMode !== 'search' || !selectedSearch) return [];
        const next = Array.from(
            view.documentSearch
                .searchSaved(selectedSearch.query, selectedSearch.match)
                .values(),
        );
        if (!view.canUseDayPlanPlainHeadingPreview()) {
            next.sort((a, b) => {
                const order = compareSectionIds(
                    a.item.sectionId,
                    b.item.sectionId,
                );
                return selectedSearch?.sort === 'desc' ? -order : order;
            });
        } else if (selectedSearch.sort === 'desc') {
            next.reverse();
        }
        return next;
    })();
    $: sidebarResults = results.map((result) => {
        const section = result.item.sectionId;
        const cached = sidebarContentCache[section];
        const parsed =
            cached?.content === result.item.content
                ? cached.parsed
                : parseSidebarItemContent(result.item.content);
        sidebarContentCache[section] = {
            content: result.item.content,
            parsed,
        };
        return {
            ...result,
            section,
            nodeId: result.item.nodeId,
            ...parsed,
        };
    });

    const selectSearch = (search: SavedSearch) => {
        cancelPendingMobileReturn();
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-search-key',
            payload: { key: getSavedSearchKey(search.query) },
        });
        requestLeftSidebarFocus(view);
    };

    const removeSearch = () => {
        cancelPendingMobileReturn();
        if (!selectedSearch) return;
        const path = view.getCurrentFilePath();
        if (!path) return;
        const index = searches.findIndex(
            (search) =>
                getSavedSearchKey(search.query) ===
                getSavedSearchKey(selectedSearch?.query ?? ''),
        );
        const nextSearch = searches[index + 1] ?? searches[index - 1] ?? null;
        view.plugin.settings.dispatch({
            type: 'settings/documents/remove-saved-search',
            payload: { path, query: selectedSearch.query },
        });
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-search-key',
            payload: {
                key: nextSearch ? getSavedSearchKey(nextSearch.query) : '',
            },
        });
    };

    const showSearchMenu = (event: MouseEvent) => {
        if (!selectedSearch) return;
        const menu = new Menu();
        menu.addItem((item) => {
            item.setTitle(tx('移除当前搜索'));
            item.setIcon('trash');
            item.onClick(removeSearch);
        });
        menu.showAtMouseEvent(event);
    };

    const openSearch = () => {
        view.viewStore.dispatch({ type: 'view/search/toggle-input' });
    };

    let listElement: HTMLDivElement;
    let focusedNodeId: string | null = null;
    let previousNodeIds: string[] = [];
    let returnNodeId: string | null = null;
    const browseState: {
        filePath: string | null;
        searchKey: string;
        history: Map<string, SavedSearchBrowseHistory>;
        previousSections: string[];
        lastTargetSection: string | null;
    } = {
        filePath: null,
        searchKey: '',
        history: new Map(),
        previousSections: [],
        lastTargetSection: null,
    };
    let pendingMobileReturn: MobileSavedSearchReturnSnapshot | null = null;
    let mobileReturnRequestId = 0;

    const cancelPendingMobileReturn = () => {
        pendingMobileReturn = null;
        mobileReturnRequestId += 1;
    };

    const getListItems = () =>
        listElement
            ? Array.from(
                  listElement.querySelectorAll<HTMLElement>(
                      '.pinned-list-item[data-section]',
                  ),
              )
            : [];

    const getItemTop = (item: HTMLElement) => {
        if (!listElement) return null;
        const listRect = listElement.getBoundingClientRect();
        const itemRect = item.getBoundingClientRect();
        return itemRect.top - listRect.top + listElement.scrollTop;
    };

    const captureVisibleAnchor = () => {
        if (!listElement) return undefined;
        const listRect = listElement.getBoundingClientRect();
        if (listRect.bottom <= listRect.top) return undefined;
        const item = getListItems().find((candidate) => {
            const rect = candidate.getBoundingClientRect();
            return rect.bottom > listRect.top && rect.top < listRect.bottom;
        });
        if (!item?.dataset.section) return undefined;
        const rect = item.getBoundingClientRect();
        return {
            section: item.dataset.section,
            offsetTop: rect.top - listRect.top,
        };
    };

    const captureMobileSavedSearchReturn = (
        editedSection: string,
    ): MobileSavedSearchReturnSnapshot | null => {
        if (
            !Platform.isMobile ||
            !view.plugin.settings.getValue().view.showLeftSidebar ||
            $sidebarMode !== 'search' ||
            !selectedSearch ||
            !listElement
        ) {
            return null;
        }
        const filePath = view.getCurrentFilePath();
        if (!filePath) return null;
        const visibleAnchor = captureVisibleAnchor();

        return {
            filePath,
            searchKey: getSavedSearchKey(selectedSearch.query),
            editedSection,
            historyBySearch: Array.from(browseState.history.entries()).map(
                ([key, history]) => ({ key, ...history }),
            ),
            previousSections: [...browseState.previousSections],
            lastTargetSection: browseState.lastTargetSection,
            scrollTop: listElement.scrollTop,
            ...(visibleAnchor ? { visibleAnchor } : {}),
        };
    };

    const getSearchHistory = (snapshot: MobileSavedSearchReturnSnapshot) => {
        const history = snapshot.historyBySearch.find(
            (entry) => entry.key === snapshot.searchKey,
        );
        return history
            ? { latest: history.latest, previous: history.previous }
            : null;
    };

    const restoreMobileSavedSearchReturn = (
        snapshot: MobileSavedSearchReturnSnapshot,
        requestId: number,
    ) => {
        if (
            requestId !== mobileReturnRequestId ||
            pendingMobileReturn !== snapshot ||
            !Platform.isMobile ||
            !view.plugin.settings.getValue().view.showLeftSidebar ||
            view.getCurrentFilePath() !== snapshot.filePath
        ) {
            return;
        }
        const ui = view.viewStore.getValue().ui;
        if (
            ui.leftSidebarMode !== 'search' ||
            ui.leftSidebarSearchKey !== snapshot.searchKey ||
            !listElement
        ) {
            cancelPendingMobileReturn();
            return;
        }

        const nextSections = sidebarResults.map((result) => result.section);
        const history =
            getSearchHistory(snapshot) ??
            (snapshot.previousSections.includes(snapshot.editedSection)
                ? { latest: snapshot.editedSection, previous: null }
                : null);
        const targetSection = resolveSavedSearchReturnSection(
            history,
            snapshot.previousSections,
            nextSections,
            snapshot.lastTargetSection,
        );

        browseState.filePath = snapshot.filePath;
        browseState.searchKey = snapshot.searchKey;
        browseState.history.clear();
        for (const entry of snapshot.historyBySearch) {
            if (
                searches.some(
                    (search) => getSavedSearchKey(search.query) === entry.key,
                )
            ) {
                browseState.history.set(entry.key, {
                    latest: entry.latest,
                    previous: entry.previous,
                });
            }
        }
        browseState.previousSections = nextSections;
        browseState.lastTargetSection = targetSection;
        returnNodeId =
            sidebarResults.find((result) => result.section === targetSection)
                ?.nodeId ?? null;

        const targetItem = getListItems().find(
            (item) => item.dataset.section === targetSection,
        );
        const targetTop = targetItem ? getItemTop(targetItem) : null;
        const anchorOffsetTop =
            snapshot.visibleAnchor?.section === targetSection
                ? snapshot.visibleAnchor.offsetTop
                : undefined;
        listElement.scrollTop = resolveSavedSearchScrollTop({
            currentScrollTop: snapshot.scrollTop,
            scrollHeight: listElement.scrollHeight,
            clientHeight: listElement.clientHeight,
            targetTop,
            targetHeight: targetItem?.getBoundingClientRect().height ?? 0,
            anchorOffsetTop,
        });
        pendingMobileReturn = null;
        mobileReturnRequestId += 1;
    };

    onMount(() =>
        view.registerMobileSavedSearchReturnCapture(
            captureMobileSavedSearchReturn,
        ),
    );

    onMount(() =>
        view.registerMobileSavedSearchReturnConsumer((snapshot) => {
            pendingMobileReturn = snapshot;
            const requestId = ++mobileReturnRequestId;
            void tick().then(() => {
                restoreMobileSavedSearchReturn(snapshot, requestId);
            });
        }),
    );

    $: {
        const nextNodeIds = sidebarResults.map((result) => result.nodeId);
        const nextFocusedNodeId = reconcileSidebarFocus(
            focusedNodeId,
            previousNodeIds,
            nextNodeIds,
        );
        if (nextFocusedNodeId !== focusedNodeId) {
            focusedNodeId = nextFocusedNodeId;
            if (nextFocusedNodeId) {
                void tick().then(() => {
                    focusSidebarItem(listElement, nextFocusedNodeId);
                });
            }
        }
        previousNodeIds = nextNodeIds;
    }

    $: {
        const filePath = $savedSearchState.filePath;
        const searchKey =
            $sidebarMode === 'search' && selectedSearch
                ? getSavedSearchKey(selectedSearch.query)
                : '';
        const nextSections = sidebarResults.map((result) => result.section);

        if (browseState.filePath !== filePath) {
            browseState.filePath = filePath;
            browseState.history.clear();
            browseState.searchKey = '';
            browseState.previousSections = [];
            browseState.lastTargetSection = null;
            returnNodeId = null;
        }

        for (const key of browseState.history.keys()) {
            if (
                !searches.some(
                    (search) => getSavedSearchKey(search.query) === key,
                )
            ) {
                browseState.history.delete(key);
            }
        }

        if (browseState.searchKey !== searchKey) {
            browseState.searchKey = searchKey;
            browseState.previousSections = nextSections;
            browseState.lastTargetSection = null;
            returnNodeId = null;
        } else if (searchKey) {
            const targetSection = resolveSavedSearchReturnSection(
                browseState.history.get(searchKey) ?? null,
                browseState.previousSections,
                nextSections,
                browseState.lastTargetSection,
            );
            browseState.lastTargetSection = targetSection;
            returnNodeId =
                sidebarResults.find(
                    (result) => result.section === targetSection,
                )?.nodeId ?? null;
        } else {
            browseState.previousSections = [];
            browseState.lastTargetSection = null;
            returnNodeId = null;
        }

        browseState.previousSections = nextSections;
    }

    const handleItemFocus = (nodeId: string) => {
        focusedNodeId = nodeId;
    };

    const handleFocusOut = (event: FocusEvent) => {
        const nextTarget = event.relatedTarget;
        if (
            !(nextTarget instanceof Node) ||
            !listElement?.contains(nextTarget)
        ) {
            focusedNodeId = null;
        }
    };

    const recordBrowse = (section: string) => {
        if (
            $sidebarMode !== 'search' ||
            !selectedSearch ||
            !$savedSearchState.filePath ||
            !sidebarResults.some((result) => result.section === section)
        ) {
            return;
        }

        const searchKey = getSavedSearchKey(selectedSearch.query);
        const current = browseState.history.get(searchKey);
        if (!current) {
            browseState.history.set(searchKey, {
                latest: section,
                previous: null,
            });
        } else if (current.latest !== section) {
            browseState.history.set(searchKey, {
                latest: section,
                previous: current.latest,
            });
        }
        browseState.lastTargetSection = section;
        returnNodeId =
            sidebarResults.find((result) => result.section === section)
                ?.nodeId ?? null;
    };

    const confirmItem = (result: SidebarSearchResult) => {
        if (!Platform.isMobile) {
            const editing = view.viewStore.getValue().document.editing;
            if (
                editing.activeNodeId &&
                editing.activeNodeId !== result.nodeId
            ) {
                closeNodeEditor(view);
            }
        }

        if (!navigateToSearchResult(result.section, view)) return;

        recordBrowse(result.section);

        const nodeId =
            view.documentStore.getValue().sections.section_id[result.section] ??
            result.nodeId;
        setActiveSidebarNode(view, nodeId);
        if (!Platform.isMobile) focusContainer(view);
    };

    const handleClick = (result: SidebarSearchResult) => {
        cancelPendingMobileReturn();
        focusedNodeId = result.nodeId;
        if (Platform.isMobile) {
            confirmItem(result);
        } else {
            previewItem(result.section);
        }
    };

    const previewItem = (section: string) => {
        if (Platform.isMobile || !view.isActive || isMandalaEditing(view)) {
            return;
        }
        recordBrowse(section);
        previewSearchResult(section, view);
    };
</script>

<div class="saved-searches-container">
    {#if searches.length > 0}
        <div class="saved-search-tabs" role="tablist" aria-label={tx('搜索')}>
            {#each searches as search (getSavedSearchKey(search.query))}
                <button
                    class:active={selectedSearch?.query === search.query}
                    aria-selected={selectedSearch?.query === search.query}
                    on:click={() => selectSearch(search)}
                    role="tab"
                    title={search.query}
                    type="button">{search.query}</button
                >
            {/each}
        </div>
        <div class="saved-search-heading">
            <span
                class="saved-search-result-count"
                aria-label={`${results.length} ${tx('格子')}`}
            >
                <span class="saved-search-result-number">{results.length}</span>
                <span class="saved-search-result-label">{tx('格子')}</span>
            </span>
            <button
                aria-label={tx('搜索操作')}
                class="saved-search-menu"
                on:click={showSearchMenu}
                type="button">⋯</button
            >
        </div>
        {#if results.length > 0}
            <div
                bind:this={listElement}
                class="saved-search-list"
                data-return-node-id={returnNodeId ?? undefined}
                on:focusout={handleFocusOut}
                role="listbox"
            >
                {#each sidebarResults as result (result.section)}
                    <PinnedCardItem
                        nodeId={result.nodeId}
                        section={result.section}
                        title={result.title}
                        body={result.body}
                        fullBody={result.fullBody}
                        displayMode={$leftSidebarCardDisplay}
                        selected={focusedNodeId
                            ? focusedNodeId === result.nodeId
                            : $activePinnedCard === result.nodeId}
                        tabIndex={focusedNodeId
                            ? focusedNodeId === result.nodeId
                                ? 0
                                : -1
                            : sidebarResults[0]?.nodeId === result.nodeId
                              ? 0
                              : -1}
                        hasColor={Boolean($sectionColors[result.section])}
                        itemStyle={resolveSidebarCardStyle(
                            result.section,
                            $sectionColors,
                            $colorIndicatorOpacity,
                        )}
                        scrollTarget={false}
                        onClick={() => handleClick(result)}
                        onItemFocus={() => handleItemFocus(result.nodeId)}
                        onItemConfirm={() => confirmItem(result)}
                        onItemPreview={previewItem}
                    />
                {/each}
            </div>
        {:else}
            <div class="saved-search-empty">{tx('无匹配结果')}</div>
        {/if}
    {:else}
        <div class="saved-search-empty saved-search-empty-state">
            <div>{tx('还没有固定的搜索')}</div>
            <button on:click={openSearch} type="button">
                {tx('添加搜索')}
            </button>
        </div>
    {/if}
</div>

<style>
    .saved-searches-container {
        display: flex;
        flex: 1 1 auto;
        min-height: 0;
        flex-direction: column;
        gap: 8px;
        padding: 0 8px 10px;
    }

    .saved-search-tabs {
        --no-tooltip: true;
        display: flex;
        flex: 0 0 auto;
        gap: 6px;
        min-width: 0;
        min-height: 30px;
        align-items: center;
        overflow-x: auto;
        padding: 0 2px 2px;
        scrollbar-width: none;
    }

    .saved-search-tabs::-webkit-scrollbar {
        display: none;
    }

    .saved-search-tabs button,
    .saved-search-empty-state button {
        flex: 0 0 auto;
        border: 1px solid var(--background-modifier-border);
        border-radius: 6px;
        background: var(--background-primary);
        color: var(--text-normal);
        padding: 5px 9px;
        cursor: pointer;
    }

    .saved-search-tabs button {
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .saved-search-tabs button.active {
        border-color: var(--interactive-accent);
        color: var(--interactive-accent);
    }

    .saved-search-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        color: var(--text-muted);
        font-size: 12px;
        padding: 0 2px;
    }

    .saved-search-menu {
        border: 0;
        background: transparent;
        color: var(--text-muted);
        cursor: pointer;
        font-size: 18px;
        line-height: 1;
    }

    .saved-search-list {
        display: flex;
        flex: 1 1 auto;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
    }

    .saved-search-empty {
        color: var(--text-muted);
        padding: 16px 4px;
        text-align: center;
    }

    .saved-search-empty-state {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
    }

    :global(.is-mobile) .saved-searches-container {
        position: relative;
        display: grid;
        grid-template-columns: minmax(0, 1fr) var(--sidebar-tab-rail-width);
        grid-template-rows: auto minmax(0, 1fr);
        column-gap: 8px;
        min-width: 0;
        padding: 0 8px 10px;
        overflow: hidden;
    }

    :global(.is-mobile) .saved-search-tabs {
        grid-column: 2;
        grid-row: 1 / -1;
        flex-direction: column;
        align-items: stretch;
        min-height: 0;
        min-width: 0;
        padding: 0;
        overflow-y: auto;
        overflow-x: hidden;
        padding-bottom: 92px;
        -webkit-overflow-scrolling: touch;
    }

    :global(.is-mobile) .saved-search-tabs button {
        width: 100%;
        max-width: none;
        min-height: 44px;
        white-space: normal;
        overflow-wrap: anywhere;
        text-overflow: clip;
        padding: 5px 3px;
    }

    :global(.is-mobile) .saved-search-heading,
    :global(.is-mobile) .saved-search-list,
    :global(.is-mobile) .saved-search-empty:not(.saved-search-empty-state) {
        grid-column: 1;
        min-width: 0;
    }

    :global(.is-mobile) .saved-search-heading {
        grid-column: 2;
        grid-row: 1 / -1;
        z-index: 2;
        display: flex;
        flex-direction: column;
        width: var(--sidebar-tab-rail-width);
        min-height: 0;
        box-sizing: border-box;
        align-items: stretch;
        justify-content: flex-end;
        gap: 8px;
        padding: 0;
        border: 0;
        background: transparent;
        box-shadow: none;
    }

    :global(.is-mobile) .saved-search-result-label {
        display: block;
        font-size: 11px;
        line-height: 1;
    }

    :global(.is-mobile) .saved-search-result-count {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 36px;
        box-sizing: border-box;
        border: 1px solid var(--background-modifier-border);
        border-radius: var(--radius-m);
        background: color-mix(
            in srgb,
            var(--background-primary) 90%,
            transparent
        );
        box-shadow: var(--shadow-s);
        gap: 2px;
        line-height: 1;
    }

    :global(.is-mobile) .saved-search-result-number {
        font-size: 14px;
        font-weight: 600;
    }

    :global(.is-mobile) .saved-search-menu {
        position: static;
        display: inline-flex;
        width: var(--sidebar-tab-rail-width);
        height: 44px;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        border: 1px solid var(--background-modifier-border);
        border-radius: var(--radius-m);
        background: color-mix(
            in srgb,
            var(--background-primary) 94%,
            transparent
        );
        box-shadow: var(--shadow-s);
    }

    :global(.is-mobile) .saved-search-list,
    :global(.is-mobile) .saved-search-empty:not(.saved-search-empty-state) {
        grid-row: 1 / -1;
        min-height: 0;
    }

    :global(.is-mobile) .saved-search-empty-state {
        grid-column: 1 / -1;
        grid-row: 1 / -1;
        min-width: 0;
        min-height: 0;
        justify-content: center;
    }
</style>
