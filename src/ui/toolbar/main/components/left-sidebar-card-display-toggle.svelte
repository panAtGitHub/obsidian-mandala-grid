<script lang="ts">
    import Button from 'src/shared/ui/button.svelte';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import { derived } from 'svelte/store';
    import { tx } from 'src/lang/translate';

    const view = getView();
    const displayMode = derived(
        view.viewStore,
        (state) => state.ui.leftSidebarCardDisplay,
    );

    const toggleDisplayMode = () => {
        view.viewStore.dispatch({
            type: 'view/left-sidebar/set-card-display',
            payload: {
                display: $displayMode === 'full' ? 'summary' : 'full',
            },
        });
    };
</script>

<Button
    active={$displayMode === 'full'}
    pressed={$displayMode === 'full'}
    classes="topbar-button left-sidebar-card-display-toggle"
    label={tx('全文')}
    on:click={toggleDisplayMode}
    tooltipPosition="bottom"
>
    {tx('全文')}
</Button>
