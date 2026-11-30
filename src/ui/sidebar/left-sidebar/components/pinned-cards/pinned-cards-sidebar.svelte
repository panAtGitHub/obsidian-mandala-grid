<script lang="ts">
    import { tx } from 'src/lang/translate';
    import { derived } from 'svelte/store';
    import { PinnedNodesStore } from 'src/mandala-display/stores/document-derived-stores';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import { ActivePinnedCardStore } from 'src/stores/ui/derived/pinned-cards-sidebar';
    import NoItems from '../no-items/no-items.svelte';
    import { scrollActivePinnedNode } from 'src/ui/sidebar/left-sidebar/components/pinned-cards/actions/scroll-active-pinned-node';
    import { navigateToSearchResult } from 'src/mandala-interaction/helpers/search-utils';
    import { setActiveSidebarNode } from 'src/stores/view/subscriptions/actions/set-active-sidebar-node';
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
    import type { ThemeTone } from 'src/mandala-display/contrast/readable-text-tone';
    import { resolvePinnedItemColorStyle } from 'src/mandala-display/policies/pinned-item-color-style';
    import type { LeftSidebarPinnedSortMode } from 'src/stores/view/view-state-type';

    const view = getView();
    const pinnedNodesArray = PinnedNodesStore(view);
    const colorIndicatorOpacity = MandalaColorIndicatorOpacityStore(view);
    const sectionColorMapStore = CurrentFileSectionColorMapStore(view);
    const sectionColors = SectionColorBySectionStore(view);

    const activePinnedCard = ActivePinnedCardStore(view);

    type PinnedItem = {
        nodeId: string;
        section: string;
        title: string;
        body: string;
        colorKey: string | null;
    };

    const parsePinnedContent = (content: string) => {
        const lines = content.split('\n');
        const titleLine = lines.find((line) => line.trim().length > 0) || '';
        const title = titleLine.replace(/^#+\s*/, '').trim();
        const titleIndex = lines.indexOf(titleLine);
        const bodyLine =
            lines
                .slice(titleIndex + 1)
                .find((line) => line.trim().length > 0) || '';
        return { title, body: bodyLine.trimEnd() };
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
                { title: string; body: string }
            >();
            const getPreview = (nodeId: string) => {
                const cached = previewCache.get(nodeId);
                if (cached) return cached;
                const content =
                    documentState.document.content[nodeId]?.content || '';
                const preview = parsePinnedContent(content);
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

    const setSortMode = (mode: LeftSidebarPinnedSortMode) => {
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-pinned-sort-mode',
            payload: { mode },
        });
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

    const handleClick = (item: PinnedItem) => {
        setActiveSidebarNode(view, item.nodeId);
        navigateToSearchResult(item.section, view);
    };

    const handleKeydown = (event: KeyboardEvent, item: PinnedItem) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        handleClick(item);
    };

    const getThemeTone = (): ThemeTone =>
        activeDocument.body.classList.contains('theme-dark') ? 'dark' : 'light';

    const getThemeUnderlayColor = () =>
        window
            .getComputedStyle(activeDocument.body)
            .getPropertyValue('--background-primary')
            .trim();

    const getPinnedItemStyle = (
        section: string,
        colors: Record<string, string>,
        opacity: number,
    ) => {
        return resolvePinnedItemColorStyle({
            section,
            sectionColorsBySection: colors,
            colorIndicatorOpacity: opacity,
            themeTone: getThemeTone(),
            themeUnderlayColor: getThemeUnderlayColor(),
        });
    };
</script>

<div class="pinned-cards-container" use:scrollActivePinnedNode>
    {#if hasPinnedItems || hasColoredItems}
        <div class="pinned-sort-toggle">
            {#if hasPinnedItems}
                <button
                    class:active={sortMode === 'section'}
                    on:click={() => setSortMode('section')}
                    type="button"
                >
                    <Pin class="svg-icon" size="12" />
                    {tx('列表')}
                </button>
                <button
                    class:active={sortMode === 'color'}
                    on:click={() => setSortMode('color')}
                    type="button"
                >
                    <Pin class="svg-icon" size="12" />
                    {tx('分类')}
                </button>
            {/if}
            {#if hasColoredItems}
                <button
                    class:active={sortMode === 'colored'}
                    on:click={() => setSortMode('colored')}
                    type="button"
                >
                    <Palette class="svg-icon" size="12" />
                    {tx('色块')}
                </button>
            {/if}
        </div>
        <div class="pinned-list">
            {#each pinnedItems as item (item.nodeId)}
                <div
                    class="pinned-list-item"
                    class:selected={$activePinnedCard === item.nodeId}
                    class:has-color={Boolean($sectionColors[item.section])}
                    style={getPinnedItemStyle(
                        item.section,
                        $sectionColors,
                        $colorIndicatorOpacity,
                    )}
                    id={item.nodeId}
                    on:click={() => handleClick(item)}
                    on:keydown={(event) => handleKeydown(event, item)}
                    role="button"
                    tabindex="0"
                >
                    <div class="pinned-header">
                        <div class="section-path">{item.section}</div>
                        <div class="pinned-title">{item.title}</div>
                    </div>
                    {#if item.body}
                        <div class="content-preview">{item.body}</div>
                    {/if}
                </div>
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
        padding: 8px 8px 10px;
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

    .pinned-list-item {
        padding: 8px 10px;
        cursor: pointer;
        border: 1px solid var(--background-modifier-border);
        border-radius: var(--radius-m);
        background: var(--pinned-item-bg, var(--background-primary-alt));
        color: var(--text-normal);
        transition:
            background-color 0.1s ease,
            border-color 0.1s ease;
    }

    .pinned-list-item:hover {
        background: var(--pinned-item-bg, var(--background-modifier-hover));
    }

    .pinned-list-item:active {
        background: var(
            --pinned-item-bg,
            var(--background-modifier-active-hover)
        );
    }

    .pinned-list-item.selected {
        background: var(--pinned-item-bg, var(--background-primary-alt));
        outline: 2px solid var(--interactive-accent);
        outline-offset: -2px;
    }

    .pinned-header {
        display: flex;
        align-items: baseline;
        gap: 8px;
        justify-content: space-between;
        margin-bottom: 4px;
    }

    .section-path {
        font-size: 12px;
        font-weight: 600;
        color: inherit;
        font-family: var(--font-monospace);
    }

    .pinned-title {
        font-size: 13px;
        font-weight: 600;
        color: inherit;
        text-align: right;
        margin-left: auto;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 70%;
    }

    .content-preview {
        font-size: 12px;
        color: inherit;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 1.4;
    }

    :global(.theme-light) .pinned-list-item.has-color {
        color: var(--text-normal);
    }

    :global(.is-mobile) .pinned-cards-container {
        padding-bottom: 24px;
    }
</style>
