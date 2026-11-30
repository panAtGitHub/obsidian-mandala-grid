<script lang="ts">
    import { tx } from 'src/lang/translate';

    export type SidebarMode = 'cards' | 'search';

    export let mode: SidebarMode = 'cards';
    export let onChange: (nextMode: SidebarMode) => void = () => undefined;
</script>

<div
    class="sidebar-mode-switch"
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
    .sidebar-mode-switch {
        position: absolute;
        top: 18px;
        right: 8px;
        z-index: 1;
        display: flex;
        align-items: center;
        gap: 0;
        width: fit-content;
        box-sizing: border-box;
        padding: 2px;
        border: 1px solid var(--background-modifier-border);
        border-radius: 999px;
        background: var(--background-secondary);
    }

    .sidebar-mode-switch button {
        min-width: 42px;
        border: 0;
        border-radius: 999px;
        background: transparent;
        color: var(--text-muted);
        padding: 4px 10px;
        cursor: pointer;
    }

    .sidebar-mode-switch button.active {
        background: var(--interactive-accent);
        color: var(--text-on-accent);
    }
</style>
