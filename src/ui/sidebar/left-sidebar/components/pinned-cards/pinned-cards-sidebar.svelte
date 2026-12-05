<script lang="ts">
    import { Platform } from 'obsidian';
    import { tick } from 'svelte';
    import { tx } from 'src/lang/translate';
    import { derived } from 'svelte/store';
    import { PinnedNodesStore } from 'src/mandala-display/stores/document-derived-stores';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import { ActivePinnedCardStore } from 'src/stores/ui/derived/pinned-cards-sidebar';
    import NoItems from '../no-items/no-items.svelte';
    import { scrollActivePinnedNode } from 'src/ui/sidebar/left-sidebar/components/pinned-cards/actions/scroll-active-pinned-node';
    import {
        navigateToSearchResult,
        previewSearchResult,
    } from 'src/mandala-interaction/helpers/search-utils';
    import { setActiveSidebarNode } from 'src/stores/view/subscriptions/actions/set-active-sidebar-node';
    import { focusContainer } from 'src/stores/view/subscriptions/effects/focus-container';
    import { closeNodeEditor } from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content';
    import { isMandalaEditing } from 'src/view/helpers/editor-focus-state';
    import {
        CurrentFileSectionColorMapStore,
        SectionColorBySectionStore,
    } from 'src/mandala-display/stores/section-colors-store';
    import {
        createSectionColorIndex,
        SECTION_COLOR_KEYS,
    } from 'src/mandala-display/palette/section-colors';
    import { MandalaColorIndicatorOpacityStore } from 'src/mandala-settings/state/derived/view-settings-store';
    import { Palette, Pin } from 'lucide-svelte';
    import type { LeftSidebarPinnedSortMode } from 'src/stores/view/view-state-type';
    import { parseSidebarItemContent } from 'src/ui/sidebar/left-sidebar/helpers/parse-sidebar-item-content';
    import { resolveSidebarCardStyle } from 'src/ui/sidebar/left-sidebar/helpers/resolve-sidebar-card-style';
    import {
        focusSidebarItem,
        reconcileSidebarFocus,
        requestLeftSidebarFocus,
    } from 'src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus';
    import PinnedCardItem from './pinned-card-item.svelte';

    const view = getView();
    const pinnedNodesArray = PinnedNodesStore(view);
    const colorIndicatorOpacity = MandalaColorIndicatorOpacityStore(view);
    const sectionColorMapStore = CurrentFileSectionColorMapStore(view);
    const sectionColors = SectionColorBySectionStore(view);

    const activePinnedCard = ActivePinnedCardStore(view);
    const leftSidebarCardDisplay = derived(
        view.viewStore,
        (state) => state.ui.leftSidebarCardDisplay,
    );

    type PinnedItem = {
        nodeId: string;
        section: string;
        title: string;
        body: string;
        fullBody: string;
        colorKey: string | null;
    };

    const pinnedState = derived(
        [pinnedNodesArray, view.documentStore, sectionColorMapStore],
        ([pinnedNodeIds, documentState, colorMap]) => {
            // These lookup maps are rebuilt per emission, not reactive state.
            // eslint-disable-next-line svelte/prefer-svelte-reactivity
            const orderMap = new Map<string, number>();
            pinnedNodeIds.forEach((nodeId, index) => {
                const section = documentState.sections.id_section[nodeId];
                if (section) {
                    orderMap.set(section, index);
                }
            });
            const colorIndex = createSectionColorIndex(colorMap);
            // eslint-disable-next-line svelte/prefer-svelte-reactivity
            const colorOrderMap = new Map<string, number>();
            for (const key of SECTION_COLOR_KEYS) {
                const sections = colorMap[key] || [];
                sections.forEach((section, idx) => {
                    colorOrderMap.set(section, idx);
                });
            }
            // eslint-disable-next-line svelte/prefer-svelte-reactivity
            const previewCache = new Map<
                string,
                { title: string; body: string; fullBody: string }
            >();
            const getPreview = (nodeId: string) => {
                const cached = previewCache.get(nodeId);
                if (cached) return cached;
                const content =
                    documentState.document.content[nodeId]?.content || '';
                const preview = parseSidebarItemContent(content);
                previewCache.set(nodeId, preview);
                return preview;
            };
            const mappedItems: Array<PinnedItem | null> = pinnedNodeIds.map(
                (nodeId): PinnedItem | null => {
                    const section = documentState.sections.id_section[nodeId];
                    if (!section) return null;
                    const preview = getPreview(nodeId);
                    return {
                        nodeId,
                        section,
                        title: preview.title,
                        body: preview.body,
                        fullBody: preview.fullBody,
                        colorKey: colorIndex[section] || null,
                    };
                },
            );
            const items = mappedItems.filter((item): item is PinnedItem =>
                Boolean(item),
            );
            const coloredItems: PinnedItem[] = [];
            for (const key of SECTION_COLOR_KEYS) {
                const sections = colorMap[key] || [];
                for (const section of sections) {
                    const nodeId = documentState.sections.section_id[section];
                    if (!nodeId) continue;
                    const preview = getPreview(nodeId);
                    coloredItems.push({
                        nodeId,
                        section,
                        title: preview.title,
                        body: preview.body,
                        fullBody: preview.fullBody,
                        colorKey: key,
                    });
                }
            }
            return { items, orderMap, colorOrderMap, coloredItems };
        },
    );

    const pinnedSortMode = derived(
        view.viewStore,
        (state) => state.ui.leftSidebarPinnedSortMode,
    );
    let sortMode: LeftSidebarPinnedSortMode = 'section';
    $: sortMode = $pinnedSortMode;

    $: hasPinnedItems = $pinnedState.items.length > 0;
    $: hasColoredItems = $pinnedState.coloredItems.length > 0;

    $: {
        if (!hasColoredItems && sortMode === 'colored') {
            setSortMode(hasPinnedItems ? 'section' : 'color');
        }
        if (!hasPinnedItems && hasColoredItems && sortMode !== 'colored') {
            setSortMode('colored');
        }
    }

    const setSortMode = (
        mode: LeftSidebarPinnedSortMode,
        focusList = false,
    ) => {
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-pinned-sort-mode',
            payload: { mode },
        });
        if (focusList) requestLeftSidebarFocus(view);
    };

    const getColorRank = (colorKey: string | null) => {
        if (!colorKey) return Number.POSITIVE_INFINITY;
        const index = SECTION_COLOR_KEYS.indexOf(
            colorKey as (typeof SECTION_COLOR_KEYS)[number],
        );
        return index === -1 ? Number.POSITIVE_INFINITY : index;
    };

    const getPinnedOrder = (orderMap: Map<string, number>, section: string) =>
        orderMap.get(section) ?? Number.POSITIVE_INFINITY;

    const getColorOrder = (orderMap: Map<string, number>, section: string) =>
        orderMap.get(section) ?? Number.POSITIVE_INFINITY;

    const sortByColor = (a: PinnedItem, b: PinnedItem) => {
        const aRank = getColorRank(a.colorKey);
        const bRank = getColorRank(b.colorKey);
        if (aRank !== bRank) return aRank - bRank;
        if (!a.colorKey || !b.colorKey) {
            return (
                getPinnedOrder($pinnedState.orderMap, a.section) -
                getPinnedOrder($pinnedState.orderMap, b.section)
            );
        }
        return (
            getColorOrder($pinnedState.colorOrderMap, a.section) -
            getColorOrder($pinnedState.colorOrderMap, b.section)
        );
    };

    $: pinnedItems =
        sortMode === 'color'
            ? [...$pinnedState.items].sort(sortByColor)
            : sortMode === 'colored'
              ? $pinnedState.coloredItems
              : [...$pinnedState.items].sort(
                    (a, b) =>
                        getPinnedOrder($pinnedState.orderMap, a.section) -
                        getPinnedOrder($pinnedState.orderMap, b.section),
                );

    let listElement: HTMLDivElement;
    let focusedNodeId: string | null = null;
    let previousNodeIds: string[] = [];

    $: {
        const nextNodeIds = pinnedItems.map((item) => item.nodeId);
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

    const confirmItem = (item: PinnedItem) => {
        if (!Platform.isMobile) {
            const editing = view.viewStore.getValue().document.editing;
            if (editing.activeNodeId && editing.activeNodeId !== item.nodeId) {
                closeNodeEditor(view);
            }
        }

        if (!navigateToSearchResult(item.section, view)) return;

        const nodeId =
            view.documentStore.getValue().sections.section_id[item.section] ??
            item.nodeId;
        setActiveSidebarNode(view, nodeId);
        if (!Platform.isMobile) focusContainer(view);
    };

    const handleClick = (item: PinnedItem) => {
        focusedNodeId = item.nodeId;
        if (Platform.isMobile) {
            confirmItem(item);
        } else {
            previewItem(item.section);
        }
    };

    const previewItem = (section: string) => {
        if (Platform.isMobile || !view.isActive || isMandalaEditing(view)) {
            return;
        }
        previewSearchResult(section, view);
    };
</script>

<div class="pinned-cards-container" use:scrollActivePinnedNode>
    {#if hasPinnedItems || hasColoredItems}
        <div class="pinned-sort-toggle">
            {#if hasPinnedItems}
                <button
                    class:active={sortMode === 'section'}
                    on:click={() => setSortMode('section', true)}
                    type="button"
                >
                    <Pin class="svg-icon" size="12" />
                    {tx('列表')}
                </button>
                <button
                    class:active={sortMode === 'color'}
                    on:click={() => setSortMode('color', true)}
                    type="button"
                >
                    <Pin class="svg-icon" size="12" />
                    {tx('分类')}
                </button>
            {/if}
            {#if hasColoredItems}
                <button
                    class:active={sortMode === 'colored'}
                    on:click={() => setSortMode('colored', true)}
                    type="button"
                >
                    <Palette class="svg-icon" size="12" />
                    {tx('色块')}
                </button>
            {/if}
        </div>
        <div
            bind:this={listElement}
            class="pinned-list"
            on:focusout={handleFocusOut}
        >
            {#each pinnedItems as item (item.nodeId)}
                <PinnedCardItem
                    nodeId={item.nodeId}
                    section={item.section}
                    title={item.title}
                    body={item.body}
                    fullBody={item.fullBody}
                    displayMode={$leftSidebarCardDisplay}
                    selected={focusedNodeId
                        ? focusedNodeId === item.nodeId
                        : $activePinnedCard === item.nodeId}
                    tabIndex={focusedNodeId
                        ? focusedNodeId === item.nodeId
                            ? 0
                            : -1
                        : pinnedItems[0]?.nodeId === item.nodeId
                          ? 0
                          : -1}
                    hasColor={Boolean($sectionColors[item.section])}
                    itemStyle={resolveSidebarCardStyle(
                        item.section,
                        $sectionColors,
                        $colorIndicatorOpacity,
                    )}
                    onClick={() => handleClick(item)}
                    onItemFocus={() => handleItemFocus(item.nodeId)}
                    onItemConfirm={() => confirmItem(item)}
                    onItemPreview={previewItem}
                />
            {/each}
        </div>
    {:else}
        <NoItems />
    {/if}
</div>

<style>
    .pinned-cards-container {
        height: 100%;
        width: 100%;

        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 8px;
        flex: 1 1 auto;
        padding: 0 8px 10px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
    }

    .pinned-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 100%;
    }

    .pinned-sort-toggle {
        display: flex;
        flex: 0 0 auto;
        align-items: center;
        gap: 6px;
        min-height: 30px;
        padding: 0 0 2px;
    }

    .pinned-sort-toggle button {
        border: 1px solid var(--background-modifier-border);
        background: var(--background-primary);
        color: var(--text-normal);
        border-radius: 6px;
        padding: 4px 8px;
        font-size: 12px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
    }

    .pinned-sort-toggle button.active {
        border-color: var(--interactive-accent);
        color: var(--interactive-accent);
    }

    :global(.is-mobile) .pinned-cards-container {
        display: grid;
        grid-template-columns: minmax(0, 1fr) var(--sidebar-tab-rail-width);
        grid-template-rows: minmax(0, 1fr);
        column-gap: 8px;
        height: 100%;
        min-height: 0;
        min-width: 0;
        padding: 0 8px 8px;
        overflow: hidden;
    }

    :global(.is-mobile) .pinned-list {
        grid-column: 1;
        grid-row: 1;
        min-width: 0;
        min-height: 0;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
    }

    :global(.is-mobile) .pinned-cards-container > :global(.pane-empty) {
        grid-column: 1 / -1;
        min-width: 0;
    }

    :global(.is-mobile) .pinned-sort-toggle {
        grid-column: 2;
        grid-row: 1;
        min-width: 0;
        min-height: 0;
        flex-direction: column;
        align-items: stretch;
        gap: 6px;
        overflow-y: auto;
        padding: 0;
    }

    :global(.is-mobile) .pinned-sort-toggle button {
        width: 100%;
        min-height: 44px;
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        padding: 4px 2px;
        font-size: 11px;
    }
</style>
