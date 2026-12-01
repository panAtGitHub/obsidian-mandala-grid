<script lang="ts">
    export let label: string;
    export let tooltipPosition: 'bottom' | 'top' | 'left';
    export let disabled = false;
    export let classes = '';
    export let active = false;
    export let pressed: boolean | undefined = undefined;
</script>

<button
    aria-label={label}
    aria-pressed={pressed}
    class={'mandala-view-button ' + classes}
    data-active={active}
    data-tooltip-position={tooltipPosition}
    {disabled}
    on:click|stopPropagation
>
    <slot />
</button>
