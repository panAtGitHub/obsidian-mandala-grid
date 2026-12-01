<script lang="ts">
    export let nodeId: string;
    export let section: string;
    export let title: string;
    export let body = '';
    export let selected = false;
    export let hasColor = false;
    export let itemStyle = '';
    export let onClick: () => void;

    const handleKeydown = (event: KeyboardEvent) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onClick();
    };
</script>

<div
    class="pinned-list-item"
    class:selected
    class:has-color={hasColor}
    style={itemStyle}
    id={nodeId}
    on:click={onClick}
    on:keydown={handleKeydown}
    role="button"
    tabindex="0"
>
    <div class="pinned-header">
        <div class="section-path">{section}</div>
        <div class="pinned-title">{title}</div>
    </div>
    {#if body}
        <div class="content-preview">{body}</div>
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
</style>
