<script lang="ts">
    import {
        focusSidebarItem,
        moveSidebarFocus,
    } from 'src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus';

    export let nodeId: string;
    export let section: string;
    export let title: string;
    export let body = '';
    export let fullBody = body;
    export let displayMode: 'summary' | 'full' = 'summary';
    export let selected = false;
    export let hasColor = false;
    export let itemStyle = '';
    export let scrollTarget = true;
    export let tabIndex = 0;
    export let onItemFocus: () => void = () => undefined;
    export let onItemConfirm: () => void = () => undefined;
    export let onItemPreview: (section: string) => void = () => undefined;
    export let onClick: () => void;

    const handleKeydown = (event: KeyboardEvent) => {
        if (
            (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey &&
            !event.isComposing
        ) {
            event.preventDefault();
            event.stopPropagation();
            const currentItem = event.currentTarget;
            if (!(currentItem instanceof HTMLElement)) return;
            const nextNodeId = moveSidebarFocus(
                currentItem.parentElement ?? undefined,
                currentItem.dataset.nodeId ?? null,
                event.key === 'ArrowUp' ? -1 : 1,
            );
            if (nextNodeId && nextNodeId !== currentItem.dataset.nodeId) {
                const nextItem = focusSidebarItem(
                    currentItem.parentElement ?? undefined,
                    nextNodeId,
                );
                if (nextItem?.dataset.section) {
                    onItemPreview(nextItem.dataset.section);
                }
            }
            return;
        }

        if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            onItemConfirm();
            return;
        }

        if (event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
        }
    };
</script>

<div
    class="pinned-list-item"
    class:selected
    class:full={displayMode === 'full'}
    class:has-color={hasColor}
    style={itemStyle}
    id={scrollTarget ? nodeId : undefined}
    data-node-id={nodeId}
    data-section={section}
    aria-selected={selected}
    on:click={onClick}
    on:focus={onItemFocus}
    on:keydown={handleKeydown}
    role="button"
    tabindex={tabIndex}
>
    <div class="pinned-header">
        <div class="section-path">{section}</div>
        <div class="pinned-title">{title}</div>
    </div>
    {#if displayMode === 'full' ? fullBody : body}
        <div
            class:content-full={displayMode === 'full'}
            class="content-preview"
        >
            {displayMode === 'full' ? fullBody : body}
        </div>
    {/if}
</div>

<style>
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

    @media (hover: hover) and (pointer: fine) {
        .pinned-list-item:hover {
            background: var(--pinned-item-bg, var(--background-modifier-hover));
        }
    }

    .pinned-list-item:active {
        /* The mobile sidebar is translucent; an active-hover token may expose the grid behind it. */
        background: var(--pinned-item-bg, var(--background-primary-alt));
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

    .pinned-list-item.full .pinned-title {
        overflow: visible;
        text-overflow: clip;
        white-space: normal;
        overflow-wrap: anywhere;
    }

    .content-preview {
        font-size: 12px;
        color: inherit;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        line-height: 1.4;
    }

    .content-preview.content-full {
        overflow: visible;
        text-overflow: clip;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }

    :global(.theme-light) .pinned-list-item.has-color {
        color: var(--text-normal);
    }
</style>
