<script lang="ts">
    import Button from 'src/shared/ui/button.svelte';
    import { ArrowLeft, PanelLeftDashed } from 'lucide-svelte';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import { ShowLeftSidebarStore } from 'src/mandala-settings/state/derived/view-settings-store';
    import { Platform } from 'obsidian';
    import { lang } from 'src/lang/lang';
    import { tx } from 'src/lang/translate';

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
            label={Platform.isMobile && $show
                ? tx('返回九宫格')
                : lang.toolbar_toggle_left_sidebar}
            tooltipPosition="bottom"
        >
            {#if Platform.isMobile && $show}
                <ArrowLeft class="svg-icon" size="24" />
            {:else}
                <PanelLeftDashed class="svg-icon" size="32" />
            {/if}
        </Button>
    </div>
</div>

<style>
    .badge-container {
        position: relative;
        display: inline-block;
    }
</style>
