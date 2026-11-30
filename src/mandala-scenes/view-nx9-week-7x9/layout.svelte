<script lang="ts">
    import MandalaCard from 'src/mandala-cell/view/components/mandala-card.svelte';
    import type { MandalaThemeSnapshot } from 'src/mandala-cell/model/card-view-model';
    import {
        getChineseFullWeekdayLabel,
        type DayPlanFrontmatter,
    } from 'src/mandala-display/logic/day-plan';
    import { getDayPlanTitlePrefix } from 'src/mandala-display/logic/day-plan-body';
    import { tx } from 'src/lang/translate';
    import type { WeekPlanContext } from 'src/mandala-display/logic/week-plan-context';
    import {
        resolveCardGridStyle,
        type ResolvedGridStyle,
    } from 'src/mandala-scenes/shared/grid-style';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import type { WeekPlanLayout } from 'src/stores/view/view-state-type';
    import type { Nx9WeekCellViewModel } from 'src/mandala-scenes/view-nx9-week-7x9/assemble-cell-view-model';
    import { setActiveCellNx9Week7x9 } from 'src/mandala-scenes/view-nx9-week-7x9/set-active-cell';

    const view = getView();

    export let cells: Nx9WeekCellViewModel[] = [];
    export let gridStyle: ResolvedGridStyle = resolveCardGridStyle({
        whiteThemeMode: false,
    });
    export let themeSnapshot: MandalaThemeSnapshot = {
        themeTone: 'light',
        themeUnderlayColor: '',
        activeThemeUnderlayColor: '',
    };
    export let weekContext: WeekPlanContext | undefined = undefined;
    export let dayPlan: DayPlanFrontmatter | null | undefined = null;
    export let layout: WeekPlanLayout | undefined = 'grid';
    export let calendarSlots: number[] | undefined = [];

    type CalendarCell = {
        cell: Nx9WeekCellViewModel;
        dayIndex: number;
        rowIndex: number;
    };

    let cellsByPosition = new Map<string, Nx9WeekCellViewModel>();
    let calendarCells: CalendarCell[] = [];

    const getTodayDate = () => {
        const today = new Date();
        return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    };

    const todayDate = getTodayDate();

    $: cellsByPosition = new Map(
        cells.map((cell) => [`${cell.row}:${cell.col}`, cell]),
    );
    $: calendarCells = weekContext
        ? (calendarSlots ?? [])
              .flatMap((slot, rowIndex) =>
                  weekContext.rows.map((_, dayIndex) => {
                      const cell = cellsByPosition.get(`${dayIndex}:${slot}`);
                      return cell
                          ? {
                                cell,
                                dayIndex,
                                rowIndex,
                            }
                          : null;
                  }),
              )
              .filter((item): item is CalendarCell => item !== null)
        : [];
    $: calendarRowCount = Math.max(calendarSlots?.length ?? 0, 1);
    const getSlotLabel = (slot: number) => {
        const key = slot === 0 ? 'x' : `x.${slot}`;
        const title = dayPlan?.slots[String(slot)]?.trim();
        return title ? `${key} ${title}` : key;
    };

    const shouldHideManagedTitle = (cell: Nx9WeekCellViewModel) => {
        if (cell.col !== 0 || !cell.nodeId || !cell.section || !dayPlan) {
            return false;
        }
        const content =
            view.documentStore.getValue().document.content[cell.nodeId]
                ?.content;
        return (
            content !== undefined &&
            getDayPlanTitlePrefix(dayPlan, cell.section, content) !== null
        );
    };

    const getDateLabel = (date: string) => date.slice(5).replace('-', '/');

    const getDateAriaLabel = (weekRow: { date: string; inPlanYear: boolean }) =>
        `${tx(getChineseFullWeekdayLabel(weekRow.date))} ${getDateLabel(weekRow.date)}${weekRow.date === todayDate ? ` (${tx('回到今天')})` : ''}${weekRow.inPlanYear ? '' : ` (${tx('超出本年')})`}`;

    const handleCellClick = (cell: Nx9WeekCellViewModel) => {
        if (!cell.section || cell.isPlaceholder) return;
        setActiveCellNx9Week7x9(view, {
            row: cell.row,
            col: cell.col,
            page: 0,
        });
    };
</script>

{#if layout === 'calendar'}
    <div class="week-calendar-scroll">
        <div
            class="week-calendar-grid mandala-card-grid"
            class:is-compact={gridStyle.compactMode}
            style={`--week-calendar-row-count: ${calendarRowCount}; --nx9-font-size: var(--mandala-font-7x9, var(--mandala-font-3x3));`}
        >
            <div class="week-calendar-corner" aria-hidden="true"></div>
            {#each weekContext?.rows ?? [] as weekRow, dayIndex (weekRow.date)}
                <div
                    class="week-calendar-day-header"
                    class:is-today={weekRow.date === todayDate}
                    class:is-outside-year={!weekRow.inPlanYear}
                    aria-label={getDateAriaLabel(weekRow)}
                    style={`grid-column: ${dayIndex + 2}; grid-row: 1;`}
                >
                    <span>{tx(getChineseFullWeekdayLabel(weekRow.date))}</span>
                    <time datetime={weekRow.date}>
                        {weekRow.date === todayDate ? '● ' : ''}{getDateLabel(
                            weekRow.date,
                        )}
                    </time>
                </div>
            {/each}

            {#if (calendarSlots ?? []).length === 0}
                <div class="week-calendar-empty" style="grid-column: 1 / -1;">
                    {tx('请选择要显示的行')}
                </div>
            {:else}
                {#each calendarSlots ?? [] as slot, rowIndex (slot)}
                    <div
                        class="week-calendar-row-label"
                        style={`grid-column: 1; grid-row: ${rowIndex + 2};`}
                    >
                        {getSlotLabel(slot)}
                    </div>
                {/each}

                {#each calendarCells as item (`${item.cell.key}:${item.rowIndex}`)}
                    <div
                        class="week-calendar-cell mandala-cell mandala-card-grid__cell"
                        class:mandala-card-grid__cell--card={!!item.cell
                            .cardViewModel}
                        class:mandala-card-grid__cell--empty={!item.cell
                            .isPlaceholder && !item.cell.nodeId}
                        class:mandala-card-grid__cell--placeholder={item.cell
                            .isPlaceholder}
                        class:nx9-cell--desktop-card={!!item.cell.cardViewModel}
                        class:is-clickable={!!item.cell.section &&
                            !item.cell.isPlaceholder}
                        class:is-placeholder={item.cell.isPlaceholder}
                        class:is-top-edge={item.rowIndex === 0}
                        class:is-bottom-edge={
                            item.rowIndex === (calendarSlots ?? []).length - 1
                        }
                        class:is-left-edge={item.dayIndex === 0}
                        class:is-right-edge={item.dayIndex === 6}
                        class:is-active-cell={item.cell.isActiveCell}
                        class:is-active-node={item.cell.isActiveNode}
                        style={`grid-column: ${item.dayIndex + 2}; grid-row: ${item.rowIndex + 2};`}
                        on:click|capture={() => handleCellClick(item.cell)}
                    >
                        {#if item.cell.cardViewModel}
                            <MandalaCard
                                viewModel={item.cell.cardViewModel}
                                uiState={item.cell.cardUiState}
                                {themeSnapshot}
                                hideManagedDayPlanTitle={shouldHideManagedTitle(
                                    item.cell,
                                )}
                            />
                        {:else}
                            <div class="mandala-card-grid__empty">
                                {item.cell.isPlaceholder
                                    ? item.cell.emptyLabel ?? tx('超出本年')
                                    : ''}
                            </div>
                        {/if}
                    </div>
                {/each}
            {/if}
        </div>
    </div>
{:else}
    <div
        class="nx9-grid mandala-grid mandala-grid--nx9-week mandala-card-grid"
        class:is-compact={gridStyle.compactMode}
        style="--nx9-rows-per-page: 7; --nx9-font-size: var(--mandala-font-7x9, var(--mandala-font-3x3));"
    >
        {#each cells as cell (cell.key)}
            <div
                class="nx9-cell mandala-cell mandala-card-grid__cell"
                class:mandala-card-grid__cell--card={!!cell.cardViewModel}
                class:mandala-card-grid__cell--empty={!cell.isPlaceholder &&
                    !cell.nodeId}
                class:mandala-card-grid__cell--placeholder={cell.isPlaceholder}
                class:nx9-cell--desktop-card={!!cell.cardViewModel}
                class:is-clickable={!!cell.section && !cell.isPlaceholder}
                class:is-placeholder={cell.isPlaceholder}
                class:is-top-edge={cell.isTopEdge}
                class:is-bottom-edge={cell.isBottomEdge}
                class:is-left-edge={cell.isLeftEdge}
                class:is-right-edge={cell.isRightEdge}
                class:is-active-cell={cell.isActiveCell}
                class:is-active-node={cell.isActiveNode}
                style={`grid-row: ${cell.row + 1}; grid-column: ${cell.col + 1};`}
                on:click|capture={() => handleCellClick(cell)}
            >
                {#if cell.cardViewModel}
                    <MandalaCard
                        viewModel={cell.cardViewModel}
                        uiState={cell.cardUiState}
                        {themeSnapshot}
                    />
                {:else}
                    <div class="mandala-card-grid__empty">
                        {cell.isPlaceholder
                            ? cell.emptyLabel ?? ''
                            : cell.section ?? ''}
                    </div>
                {/if}
            </div>
        {/each}
    </div>
{/if}

<style>
    .nx9-grid {
        flex: 1 1 auto;
        width: 100%;
        height: 100%;
        display: grid;
        grid-template-columns: repeat(9, minmax(0, 1fr));
        grid-template-rows: repeat(var(--nx9-rows-per-page), minmax(0, 1fr));
        align-items: stretch;
        justify-items: stretch;
    }

    .week-calendar-scroll {
        flex: 1 1 auto;
        min-width: 0;
        min-height: 0;
        width: 100%;
        height: 100%;
        overflow: auto;
    }

    .week-calendar-grid {
        display: grid;
        grid-template-columns: minmax(176px, 1fr) repeat(7, minmax(180px, 1fr));
        grid-template-rows: 52px repeat(
                var(--week-calendar-row-count),
                minmax(0, 1fr)
            );
        min-width: 1410px;
        min-height: 100%;
        align-items: stretch;
    }

    .week-calendar-corner,
    .week-calendar-day-header,
    .week-calendar-row-label,
    .week-calendar-empty {
        min-width: 0;
        box-sizing: border-box;
    }

    .week-calendar-corner,
    .week-calendar-day-header,
    .week-calendar-row-label {
        border-radius: 8px;
        background: color-mix(
            in srgb,
            var(--background-primary) 92%,
            var(--background-modifier-border) 8%
        );
    }

    .week-calendar-day-header {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 8px;
        color: var(--text-muted);
        font-size: var(--font-ui-small);
        text-align: center;
    }

    .week-calendar-day-header time {
        color: var(--text-normal);
        font-variant-numeric: tabular-nums;
    }

    .week-calendar-day-header.is-today {
        color: var(--text-accent);
        background: var(--background-modifier-hover);
        font-weight: 600;
    }

    .week-calendar-day-header.is-outside-year {
        opacity: 0.55;
    }

    .week-calendar-row-label {
        display: flex;
        align-items: flex-start;
        padding: 10px 12px;
        color: var(--text-muted);
        font-size: var(--font-ui-small);
        line-height: 1.3;
        overflow: hidden;
        overflow-wrap: anywhere;
    }

    .week-calendar-cell {
        min-height: 0;
        overflow: hidden;
    }

    .week-calendar-empty {
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--text-muted);
        font-size: var(--font-ui-small);
    }

    .nx9-cell--desktop-card {
        --mandala-card-font-size: var(--nx9-font-size);
    }

    .week-calendar-cell :global(.mandala-card),
    .week-calendar-cell :global(.mandala-card__body) {
        height: 100%;
        min-height: 0;
    }

    .nx9-cell.is-clickable,
    .week-calendar-cell.is-clickable {
        cursor: default;
    }
</style>
