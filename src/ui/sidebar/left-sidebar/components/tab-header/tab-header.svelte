<script lang="ts">
    import { tx } from 'src/lang/translate';

    export type SidebarMode = 'cards' | 'search';

    export let mode: SidebarMode = 'cards';
    export let onChange: (nextMode: SidebarMode) => void = () => undefined;
</script>

<div
    class="sidebar-tabs-header"
    role="tablist"
    aria-label={`${tx('格子')} / ${tx('搜索')}`}
>
    <button
        class:active={mode === 'cards'}
        aria-selected={mode === 'cards'}
        on:click={() => onChange('cards')}
        role="tab"
        type="button">{tx('格子')}</button
    >
    <button
        class:active={mode === 'search'}
        aria-selected={mode === 'search'}
        on:click={() => onChange('search')}
        role="tab"
        type="button">{tx('搜索')}</button
    >
</div>

<style>
    .sidebar-tabs-header {
        position: absolute;
        top: 18px;
        right: 8px;
        z-index: 1;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 4px;

        width: auto;
        box-sizing: border-box;
        height: 30px;
        padding: 0;
    }

    .sidebar-tabs-header button {
        border: 1px solid var(--background-modifier-border);
        border-radius: 6px;
        background: var(--background-primary);
        color: var(--text-muted);
        padding: 4px 9px;
        cursor: pointer;
    }

    .sidebar-tabs-header button.active {
        border-color: var(--interactive-accent);
        color: var(--interactive-accent);
    }
</style>
