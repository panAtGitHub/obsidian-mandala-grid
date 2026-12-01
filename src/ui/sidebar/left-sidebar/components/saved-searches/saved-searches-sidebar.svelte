<script lang="ts">
    import { Menu, Platform } from 'obsidian';
    import { derived } from 'svelte/store';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import type { SavedSearch } from 'src/mandala-settings/state/settings-type';
    import { getCurrentFileSavedSearches } from 'src/mandala-settings/state/current-file/current-file-preferences';
    import { getSavedSearchKey } from 'src/mandala-settings/state/saved-searches';
    import { navigateToSearchResult } from 'src/mandala-interaction/helpers/search-utils';
    import { compareSectionIds } from 'src/mandala-display/palette/section-colors';
    import { tx } from 'src/lang/translate';
    import { ActivePinnedCardStore } from 'src/stores/ui/derived/pinned-cards-sidebar';
    import { setActiveSidebarNode } from 'src/stores/view/subscriptions/actions/set-active-sidebar-node';
    import { SectionColorBySectionStore } from 'src/mandala-display/stores/section-colors-store';
    import { MandalaColorIndicatorOpacityStore } from 'src/mandala-settings/state/derived/view-settings-store';
    import { resolveSidebarCardStyle } from 'src/ui/sidebar/left-sidebar/helpers/resolve-sidebar-card-style';
    import {
        parseSidebarItemContent,
        type SidebarItemContent,
    } from 'src/ui/sidebar/left-sidebar/helpers/parse-sidebar-item-content';
    import type { NodeSearchResult } from 'src/stores/view/subscriptions/effects/document-search/document-search';
    import PinnedCardItem from '../pinned-cards/pinned-card-item.svelte';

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
            settings,
        }),
    );

    let selectedSearch: SavedSearch | null = null;
    let results: NodeSearchResult[] = [];
    type SidebarSearchResult = NodeSearchResult &
        SidebarItemContent & { section: string; nodeId: string };
    let sidebarResults: SidebarSearchResult[] = [];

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
    $: results =
        $sidebarMode === 'search' && selectedSearch
            ? Array.from(
                  view.documentSearch
                      .searchSaved(selectedSearch.query, selectedSearch.match)
                      .values(),
              ).sort((a, b) => {
                  const order = compareSectionIds(
                      a.item.sectionId,
                      b.item.sectionId,
                  );
                  return selectedSearch?.sort === 'desc' ? -order : order;
              })
            : [];
    $: sidebarResults = results.map((result) => ({
        ...result,
        section: result.item.sectionId,
        nodeId: result.item.nodeId,
        ...parseSidebarItemContent(result.item.content),
    }));

    const selectSearch = (search: SavedSearch) => {
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-search-key',
            payload: { key: getSavedSearchKey(search.query) },
        });
    };

    const removeSearch = () => {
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

    const handleClick = (result: SidebarSearchResult) => {
        setActiveSidebarNode(view, result.nodeId);
        const navigated = navigateToSearchResult(result.section, view);
        if (
            navigated &&
            Platform.isMobile &&
            view.plugin.settings.getValue().view.showLeftSidebar
        ) {
            view.plugin.settings.dispatch({ type: 'view/left-sidebar/toggle' });
        }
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
            <span>{results.length} {tx('个格子')}</span>
            <button
                aria-label={tx('搜索操作')}
                class="saved-search-menu"
                on:click={showSearchMenu}
                type="button">⋯</button
            >
        </div>
        {#if results.length > 0}
            <div class="saved-search-list" role="listbox">
                {#each sidebarResults as result (result.section)}
                    <PinnedCardItem
                        nodeId={result.nodeId}
                        section={result.section}
                        title={result.title}
                        body={result.body}
                        fullBody={result.fullBody}
                        displayMode={$leftSidebarCardDisplay}
                        selected={$activePinnedCard === result.nodeId}
                        hasColor={Boolean($sectionColors[result.section])}
                        itemStyle={resolveSidebarCardStyle(
                            result.section,
                            $sectionColors,
                            $colorIndicatorOpacity,
                        )}
                        scrollTarget={false}
                        onClick={() => handleClick(result)}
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
</style>
