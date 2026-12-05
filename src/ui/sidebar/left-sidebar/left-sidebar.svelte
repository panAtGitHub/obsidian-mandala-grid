<script lang="ts">
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import { ShowLeftSidebarStore } from 'src/mandala-settings/state/derived/view-settings-store';
    import { onMount, onDestroy, tick } from 'svelte';
    import { writable } from 'svelte/store';
    import PinnedCards from 'src/ui/sidebar/left-sidebar/components/pinned-cards/pinned-cards-sidebar.svelte';
    import { limitPreviewHeightStore } from 'src/mandala-settings/state/derived/limit-preview-height-store';
    import { Platform } from 'obsidian';
    import SavedSearches from 'src/ui/sidebar/left-sidebar/components/saved-searches/saved-searches-sidebar.svelte';
    import type { SidebarMode } from './components/tab-header/tab-header.svelte';
    import {
        LEFT_SIDEBAR_FOCUS_EVENT,
        focusSidebarItem,
        type LeftSidebarFocusIntent,
    } from './helpers/left-sidebar-focus';

    const MIN_WIDTH = 250;
    // used to animate using CSS transition width, can go to 0
    let animatedSidebarWidth = 0;
    // this width does not go to 0
    let sidebarWidth = MIN_WIDTH;
    let isResizing = false;
    let startX = 0;

    const view = getView();
    const limitPreviewHeight = limitPreviewHeightStore(view);
    const showSidebarStore = ShowLeftSidebarStore(view);
    let sidebarElement: HTMLDivElement;
    let focusRequestId = 0;
    let focusSidebarList: ((event: Event) => void) | null = null;
    const modeStore = writable<SidebarMode>(
        view.viewStore.getValue().ui.leftSidebarMode,
    );
    let mode: SidebarMode = 'cards';
    $: mode = $modeStore;
    const unsubscribeMode = view.viewStore.subscribe((state) => {
        const nextMode = state.ui.leftSidebarMode;
        modeStore.set(nextMode);
        if (sidebarElement) sidebarElement.dataset.mode = nextMode;
    });

    const resolveFocusTarget = (intent: LeftSidebarFocusIntent) => {
        const panelSelector =
            mode === 'cards' ? '.sidebar-cards-panel' : '.sidebar-search-panel';
        const panel = sidebarElement.querySelector<HTMLElement>(panelSelector);
        if (!panel) return null;

        if (intent === 'return') {
            const selectedItem = panel.querySelector<HTMLElement>(
                '.pinned-list-item.selected',
            );
            if (selectedItem) return selectedItem;
        }

        const firstItem = panel.querySelector<HTMLElement>('.pinned-list-item');
        if (firstItem) return firstItem;

        if (mode === 'search') {
            return (
                panel.querySelector<HTMLElement>(
                    '.saved-search-tabs button.active',
                ) ??
                panel.querySelector<HTMLElement>(
                    '.saved-search-empty-state button',
                ) ??
                panel.querySelector<HTMLElement>('.saved-search-tabs button')
            );
        }

        return view.contentEl.querySelector<HTMLElement>(
            '.sidebar-mode-switch button.active',
        );
    };

    const unsub = showSidebarStore.subscribe((show) => {
        if (show) {
            animatedSidebarWidth =
                view.plugin.settings.getValue().view.leftSidebarWidth;
            sidebarWidth = animatedSidebarWidth;
        } else {
            focusRequestId += 1;
            animatedSidebarWidth = 0;
        }
    });

    onMount(() => {
        focusSidebarList = (event) => {
            if (Platform.isMobile) return;
            const intent =
                event instanceof CustomEvent &&
                event.detail?.intent === 'return'
                    ? 'return'
                    : 'first';
            const requestId = ++focusRequestId;
            const ownerDocument = view.contentEl.ownerDocument;
            const activeElementAtRequest = ownerDocument.activeElement;
            const filePathAtRequest = view.getCurrentFilePath();
            void tick().then(() => {
                if (
                    requestId !== focusRequestId ||
                    !sidebarElement ||
                    !view.plugin.settings.getValue().view.showLeftSidebar ||
                    view.getCurrentFilePath() !== filePathAtRequest ||
                    (intent === 'return' &&
                        activeElementAtRequest &&
                        ownerDocument.activeElement !==
                            activeElementAtRequest &&
                        ownerDocument.activeElement !== view.contentEl)
                ) {
                    return;
                }
                if (intent === 'return' && mode === 'search') {
                    const searchList =
                        sidebarElement.querySelector<HTMLElement>(
                            '.sidebar-search-panel .saved-search-list',
                        );
                    const returnNodeId = searchList?.dataset.returnNodeId;
                    if (
                        searchList &&
                        returnNodeId &&
                        focusSidebarItem(searchList, returnNodeId)
                    ) {
                        return;
                    }
                }
                resolveFocusTarget(intent)?.focus();
            });
        };
        view.contentEl.addEventListener(
            LEFT_SIDEBAR_FOCUS_EVENT,
            focusSidebarList,
        );
    });

    onDestroy(() => {
        focusRequestId += 1;
        unsub();
        unsubscribeMode();
        if (focusSidebarList) {
            view.contentEl.removeEventListener(
                LEFT_SIDEBAR_FOCUS_EVENT,
                focusSidebarList,
            );
            focusSidebarList = null;
        }
    });

    // Handle resize logic
    const onStartResize = (event: MouseEvent) => {
        isResizing = true;
        startX = event.clientX;
        view.contentEl.addEventListener('mousemove', onResize);
        view.contentEl.addEventListener('mouseup', onStopResize);
    };

    const onResize = (event: MouseEvent) => {
        if (!isResizing) return;
        const dx = event.clientX - startX;
        animatedSidebarWidth += dx;
        startX = event.clientX;
        if (animatedSidebarWidth > MIN_WIDTH) {
            sidebarWidth = animatedSidebarWidth;
        }
    };

    const onStopResize = () => {
        isResizing = false;
        view.contentEl.removeEventListener('mousemove', onResize);
        view.contentEl.removeEventListener('mouseup', onStopResize);

        if (animatedSidebarWidth < MIN_WIDTH) {
            animatedSidebarWidth = MIN_WIDTH;
        }
        sidebarWidth = animatedSidebarWidth;
        view.plugin.settings.dispatch({
            type: 'view/left-sidebar/set-width',
            payload: {
                width: animatedSidebarWidth,
            },
        });
    };
</script>

<div
    class={'sidebar' +
        (isResizing ? '' : ' width-transition') +
        ($limitPreviewHeight ? ' limit-card-height' : '')}
    class:is-desktop={!Platform.isMobile}
    class:is-mobile={Platform.isMobile}
    class:is-open={animatedSidebarWidth > 0}
    class:is-mobile-open={Platform.isMobile && $showSidebarStore}
    bind:this={sidebarElement}
    data-mode={mode}
    style="--animated-sidebar-width: {animatedSidebarWidth}px; --sidebar-width: {sidebarWidth}px;"
>
    <div class="resizer" on:mousedown={onStartResize}></div>
    <div class="sidebar-panel sidebar-cards-panel">
        <PinnedCards />
    </div>
    <div class="sidebar-panel sidebar-search-panel">
        <SavedSearches />
    </div>
</div>

<style>
    .sidebar {
        --node-width: calc(var(--sidebar-width) - 40px);
        flex: 0 0 auto;
        width: var(--animated-sidebar-width);
        position: relative;
        overflow: hidden;
        background-color: rgba(0, 0, 0, 0.2);
        background-blend-mode: multiply;
        display: flex;
        flex-direction: column;
        padding: 10px 0;
        gap: 10px;
    }
    .sidebar.is-desktop {
        min-height: 0;
        margin: 12px 0;
        padding: 10px 0;
        background-color: var(--background-primary);
        background-blend-mode: normal;
        box-sizing: border-box;
    }

    .sidebar.is-desktop.is-open {
        margin-left: 12px;
        border-right: 1px solid var(--background-modifier-border);
    }

    :global(.mandala-white-theme) .sidebar.is-desktop.is-open {
        border: 1px solid var(--background-modifier-border);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
    }

    .width-transition {
        transition: width 0.3s ease;
    }

    .resizer {
        position: absolute;
        top: 0;
        height: 100%;
        bottom: 0;
        background-color: transparent;
        transition: background-color 0.2s;
        cursor: col-resize;
        right: 0px;
        width: 4px;
    }

    .resizer:hover {
        background-color: var(--color-accent);
    }

    .limit-card-height {
        & :global(.lng-prev) {
            max-height: 65vh;
        }
        & :global(.editor-container) {
            max-height: 65vh;
        }
    }

    .sidebar-panel {
        display: flex;
        min-height: 0;
        flex: 1 1 auto;
        flex-direction: column;
    }

    .sidebar[data-mode='cards'] .sidebar-search-panel,
    .sidebar[data-mode='search'] .sidebar-cards-panel {
        display: none;
    }

    .sidebar.is-mobile {
        --sidebar-tab-rail-width: 64px;
        position: absolute;
        inset: 0;
        z-index: 20;
        display: none;
        width: 100%;
        height: 100%;
        max-height: none;
        min-height: 0;
        padding: 8px 0;
        gap: 8px;
        background: rgba(0, 0, 0, 0.2);
        background-blend-mode: multiply;
        box-sizing: border-box;
        box-shadow: none;
    }

    .sidebar.is-mobile.is-mobile-open {
        display: flex;
    }

    .sidebar.is-mobile .resizer {
        display: none;
    }

    .sidebar.is-mobile .sidebar-panel {
        flex: 1 1 auto;
        width: min(var(--sidebar-width), calc(100% - 16px));
        max-width: calc(100% - 16px);
        min-height: 0;
    }
</style>
