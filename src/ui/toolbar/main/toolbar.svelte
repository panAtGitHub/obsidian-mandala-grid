<script>
    import SearchToggle from './components/search-toggle.svelte';
    import LeftSidebarCardDisplayToggle from './components/left-sidebar-card-display-toggle.svelte';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import { searchStore } from 'src/stores/view/derived/search-store';
    import SearchInput from './components/search-input.svelte';
    import LeftSidebarToggle from './components/left-sidebar-toggle.svelte';
    import TabHeader from 'src/ui/sidebar/left-sidebar/components/tab-header/tab-header.svelte';
    import SearchNavigationButtons from './components/search/search-navigation-buttons.svelte';
    import SearchActions from './components/search-actions.svelte';
    import { writable, derived } from 'svelte/store';
    import { Menu } from 'lucide-svelte';
    import { Platform } from 'obsidian';
    import { ShowLeftSidebarStore } from 'src/mandala-settings/state/derived/view-settings-store';
    import Button from 'src/shared/ui/button.svelte';
    import { lang } from 'src/lang/lang';
    import { tx } from 'src/lang/translate';
    import { getCurrentFileSavedSearches } from 'src/mandala-settings/state/current-file/current-file-preferences';
    import {
        getSavedSearchKey,
        isValidSavedSearchQuery,
        resolveSavedSearchMatch,
    } from 'src/mandala-settings/state/saved-searches';
    import { requestLeftSidebarFocus } from 'src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus';

    // Mandala 搜索相关导入
    import MandalaSearchResults from 'src/shared/ui/mandala-search-results.svelte';
    import { convertToMandalaResults } from 'src/mandala-interaction/helpers/search-utils';

    const view = getView();
    const search = searchStore(view);
    const showLeftSidebar = ShowLeftSidebarStore(view);
    const sidebarMode = derived(
        view.viewStore,
        (state) => state.ui.leftSidebarMode,
    );

    const showControls = writable(false);
    const toggleShowControls = () => {
        showControls.update((v) => !v);
    };

    // The center controls (9x9/3x3) live in toolbar-center.svelte.

    // 检测是否是 Mandala 模式
    const isMandalaMode = derived(
        view.viewStore,
        () => view.mandalaMode !== null,
    );

    // Mandala 搜索结果
    const mandalaSearchResults = derived([search], ([$search]) => {
        if (!$search.results || $search.results.size === 0) {
            return [];
        }
        return convertToMandalaResults(
            $search.results,
            $search.sectionSortOrder,
        );
    });

    const savedSearches = derived(
        [view.plugin.settings, view.documentStore],
        () => getCurrentFileSavedSearches(view),
    );

    $: currentSearchIsSaved = $savedSearches.some(
        (savedSearch) =>
            getSavedSearchKey(savedSearch.query) ===
            getSavedSearchKey($search.query),
    );

    const saveCurrentSearch = () => {
        const path = view.getCurrentFilePath();
        const query = $search.query.trim();
        if (!path || !isValidSavedSearchQuery(query)) return;
        if (!currentSearchIsSaved) {
            view.plugin.settings.dispatch({
                type: 'settings/documents/add-saved-search',
                payload: {
                    path,
                    search: {
                        query,
                        match: resolveSavedSearchMatch(
                            query,
                            $search.fuzzySearch,
                        ),
                        sort: $search.sectionSortOrder,
                    },
                },
            });
        }
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-search-key',
            payload: { key: getSavedSearchKey(query) },
        });
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-mode',
            payload: { mode: 'search' },
        });
        requestLeftSidebarFocus(view);
        if (!view.plugin.settings.getValue().view.showLeftSidebar) {
            view.plugin.settings.dispatch({ type: 'view/left-sidebar/toggle' });
        }
        view.viewStore.dispatch({ type: 'view/search/toggle-input' });
    };

    const setSidebarMode = (mode) => {
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-mode',
            payload: { mode },
        });
        requestLeftSidebarFocus(view);
    };

    const isMobile = Platform.isMobile;
    const closeMobileControls = () => showControls.set(false);
</script>

<div class="toolbar-left" data-search-open={$search.showInput}>
    <div class="toolbar-group">
        <div class="mobile-toggle">
            <Button
                active={$showControls}
                classes="topbar-button"
                label={lang.controls_toggle_bar}
                on:click={toggleShowControls}
                tooltipPosition="bottom"
            >
                <Menu class="svg-icon" />
            </Button>
        </div>

        {#if isMobile && $showLeftSidebar}
            <div class="mobile-sidebar-controls">
                <TabHeader mode={$sidebarMode} onChange={setSidebarMode} />
                <LeftSidebarCardDisplayToggle />
            </div>
        {/if}

        <div
            class="buttons-group-wrapper"
            class:topbar-mobile-popover={isMobile}
            data-visible={$showControls}
        >
            <LeftSidebarToggle afterToggle={closeMobileControls} />
            {#if !isMobile && $showLeftSidebar}
                <TabHeader mode={$sidebarMode} onChange={setSidebarMode} />
                <LeftSidebarCardDisplayToggle />
            {/if}
            <SearchToggle />
        </div>
    </div>
</div>

{#if $search.showInput && !isMobile}
    <div class="toolbar-search-input-wrapper">
        <SearchInput />

        {#if $search.query.length > 0}
            {#if $isMandalaMode}
                <!-- Mandala 模式：显示搜索结果下拉列表 -->
                <MandalaSearchResults
                    actionActive={currentSearchIsSaved}
                    actionLabel={currentSearchIsSaved
                        ? tx('已固定')
                        : tx('固定到左栏')}
                    onAction={saveCurrentSearch}
                    results={$mandalaSearchResults}
                />
            {:else}
                <!-- 非九宫格模式：显示导航按钮 -->
                <SearchNavigationButtons
                    results={Array.from($search.results.keys())}
                />
                {#if $search.results.size > 0}
                    <SearchActions />
                {/if}
            {/if}
        {/if}
    </div>
{/if}

<style>
    .toolbar-left {
        z-index: var(--z-index-breadcrumbs);
        display: flex;
        gap: var(--size-4-2);
        flex-wrap: nowrap;
        width: auto;
        pointer-events: none;
        align-items: center;
        position: relative;
    }
    .toolbar-left :global(> *) {
        pointer-events: auto;
    }

    .buttons-group-wrapper {
        display: flex;
        gap: var(--size-4-2);
    }

    .toolbar-group {
        display: flex;
        align-items: center;
        gap: var(--size-4-2);
    }

    .toolbar-search-input-wrapper {
        position: relative;
        margin-left: 6px;
    }

    .mobile-toggle {
        display: none;
    }

    .mobile-sidebar-controls {
        display: none;
        align-items: center;
        gap: var(--size-4-2);
        flex: 0 0 auto;
    }

    :global(.is-mobile) {
        & .mobile-toggle {
            display: block;
        }
        & .mobile-sidebar-controls {
            display: flex;
        }
        & .toolbar-group {
            gap: 6px;
        }
        & .buttons-group-wrapper[data-visible='true'] {
            top: 45px;
            left: var(--size-4-2);
        }
        & .buttons-group-wrapper[data-visible='false'] {
            display: none;
        }
    }
</style>
