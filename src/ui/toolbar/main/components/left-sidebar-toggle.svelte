<script lang="ts">
    import Button from 'src/shared/ui/button.svelte';
    import { PanelLeftDashed } from 'lucide-svelte';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import { ShowLeftSidebarStore } from 'src/mandala-settings/state/derived/view-settings-store';
    import { lang } from 'src/lang/lang';

    const view = getView();

    export let afterToggle: () => void = () => undefined;

    const show = ShowLeftSidebarStore(view);
    const toggleLeftSidebar = () => {
        view.plugin.settings.dispatch({ type: 'view/left-sidebar/toggle' });
        afterToggle();
    };
</script>

<div class="topbar-buttons-group" style="overflow: inherit">
    <div class="badge-container">
        <Button
            on:click={toggleLeftSidebar}
            active={$show}
            classes="topbar-button"
            label={lang.toolbar_toggle_left_sidebar}
            tooltipPosition="bottom"
        >
            <PanelLeftDashed class="svg-icon" size="32" />
        </Button>
    </div>
</div>

<style>
    .badge-container {
        position: relative;
        display: inline-block;
    }
</style>
