<script lang="ts">
    import { tx } from 'src/lang/translate';
    import { Menu } from 'obsidian';
    import {
        CalendarDays,
        ChevronLeft,
        ChevronRight,
        Columns2,
        Columns3,
        Grid2x2,
        Grid3x3,
        ListFilter,
        Lock,
        Unlock,
        Type,
    } from 'lucide-svelte';
    import { derived } from 'src/shared/store/derived';
    import { openNx9RowsPerPageModal } from 'src/obsidian/modals/nx9-rows-per-page-modal';
    import {
        getWeekIndexInPlanYear,
        daysInYear,
        parseDayPlanFrontmatter,
    } from 'src/mandala-display/logic/day-plan';
    import {
        resolveMandalaSceneKey,
        type MandalaSceneKey,
    } from 'src/mandala-display/logic/mandala-profile';
    import {
        MandalaModeStore,
        WeekPlanEnabledStore,
        Nx9RowsPerPageStore,
        Show9x9TitleOnlyStore,
        WeekStartStore,
    } from 'src/mandala-settings/state/derived/view-settings-store';
    import { getView } from 'src/mandala-scenes/shared/shell/context';
    import Button from 'src/shared/ui/button.svelte';
    import {
        resolveNx9Context,
        resolveNx9PageContext,
        resolveNx9StructureContext,
    } from 'src/mandala-scenes/view-nx9/context';
    import {
        getMandalaActiveCellNx9,
        getMandalaActiveCellWeek7x9,
        getMandalaWeekCalendarSlots,
        getMandalaWeekAnchorDate,
        getMandalaWeekPlanLayout,
        getMandalaDayPlanComparison,
    } from 'src/mandala-scenes/shared/scene-runtime';
    import {
        navigateMandalaWeek,
        setMandalaWeekAnchorDate,
    } from 'src/view/helpers/navigate-mandala-week';
    import { closeCellPreviewDialog } from 'src/mandala-interaction/helpers/cell-preview-dialog';
    import { closeNodeEditor } from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content';
    import {
        getDefaultWeekAnchorDate,
        resolveWeekPlanStart,
    } from 'src/mandala-display/logic/week-plan-context';

    const view = getView();
    const mode = MandalaModeStore(view);
    const weekPlanEnabled = WeekPlanEnabledStore(view);
    const nx9RowsPerPage = Nx9RowsPerPageStore(view);
    const show9x9TitleOnly = Show9x9TitleOnlyStore(view);
    const weekStart = WeekStartStore(view);
    const documentState = derived(view.documentStore, (state) => state);
    const activeNodeId = derived(
        view.viewStore,
        (state) => state.document.activeNode,
    );
    const weekAnchorDate = derived(view.viewStore, (state) =>
        getMandalaWeekAnchorDate(state),
    );
    const activeCellNx9 = derived(view.viewStore, (state) =>
        getMandalaActiveCellNx9(state),
    );
    const activeCellWeek7x9 = derived(view.viewStore, (state) =>
        getMandalaActiveCellWeek7x9(state),
    );
    const weekPlanLayout = derived(view.viewStore, (state) =>
        getMandalaWeekPlanLayout(state),
    );
    const weekCalendarSlots = derived(view.viewStore, (state) =>
        getMandalaWeekCalendarSlots(state),
    );
    const dayPlanComparison = derived(view.viewStore, (state) =>
        getMandalaDayPlanComparison(state),
    );
    let sceneKey: MandalaSceneKey = {
        viewKind: '3x3',
        variant: 'default',
    };

    $: canUseNx9Mode = view.canUseNx9Mode($documentState.file.frontmatter);
    $: canUse9x9Mode = !!$documentState && view.canUse9x9Mode();
    $: canUseDayPlanComparison = view.canUseDayPlanComparison(
        $documentState.file.frontmatter,
    );
    $: sceneKey = resolveMandalaSceneKey({
        frontmatter: $documentState.file.frontmatter,
        viewKind: $mode,
        weekPlanEnabled: $weekPlanEnabled,
    });
    $: dayPlan = parseDayPlanFrontmatter($documentState.file.frontmatter);
    $: activeSection =
        $documentState.sections.id_section[$activeNodeId] ?? null;
    $: annualDayCount = dayPlan ? daysInYear(dayPlan.year) : undefined;
    $: showNx9Pagination = $mode === 'nx9' && sceneKey.variant !== 'week-7x9';
    $: annualNx9Structure =
        showNx9Pagination && annualDayCount
            ? resolveNx9StructureContext({
                  sectionIdMap: {},
                  documentContent: {},
                  rowsPerPage: $nx9RowsPerPage,
                  activeSection: null,
                  dayPlanDays: annualDayCount,
              })
            : null;
    $: nx9Context = annualNx9Structure
        ? resolveNx9PageContext({
              structureContext: annualNx9Structure,
              activeSection,
              activeCell: $activeCellNx9,
          })
        : showNx9Pagination
          ? resolveNx9Context({
                sectionIdMap: $documentState.sections.section_id,
                documentContent: $documentState.document.content,
                rowsPerPage: $nx9RowsPerPage,
                activeSection,
                activeCell: $activeCellNx9,
                coreSectionMax:
                    view.getEffectiveMandalaSettings().view.coreSectionMax,
            })
          : null;
    $: currentWeekLabel =
        $weekAnchorDate && sceneKey.variant === 'week-7x9'
            ? tx(
                  '第{0}周',
                  getWeekIndexInPlanYear(
                      $weekAnchorDate,
                      resolveWeekPlanStart($weekPlanLayout, $weekStart),
                  ),
              )
            : tx('本周');
    const toggleMandalaMode = () => {
        view.cycleMandalaMode();
    };

    const toggle9x9TitleOnly = () => {
        view.plugin.settings.dispatch({
            type: 'settings/view/toggle-9x9-title-only',
        });
    };

    const goToPreviousWeek = () => {
        navigateMandalaWeek(view, 'prev');
    };

    const goToNextWeek = () => {
        navigateMandalaWeek(view, 'next');
    };

    const goToThisWeek = () => {
        setMandalaWeekAnchorDate(
            view,
            getDefaultWeekAnchorDate(undefined, dayPlan?.year),
        );
    };

    const comparisonModes = ['free', 'week', 'month'] as const;
    const comparisonModeLabels = {
        free: '自由对比',
        week: '每周同日',
        month: '每月同日',
    } as const;
    const comparisonModeText = {
        free: '自由',
        week: '周',
        month: '月',
    } as const;

    const cycleDayPlanComparisonMode = () => {
        if (!$dayPlanComparison) return;
        const index = comparisonModes.indexOf($dayPlanComparison.mode);
        const next = comparisonModes[(index + 1) % comparisonModes.length];
        view.setDayPlanComparisonMode(next);
    };

    const toggleDayPlanComparisonLock = () => {
        view.toggleDayPlanComparisonLock();
    };

    const toggleWeekLayout = () => {
        closeNodeEditor(view);
        closeCellPreviewDialog(view);
        view.viewStore.dispatch({
            type: 'view/mandala/week-layout/set',
            payload: {
                layout: $weekPlanLayout === 'calendar' ? 'grid' : 'calendar',
            },
        });
        view.materializeWeekPlanWorkingSet?.();
    };

    const toggleCalendarSlot = (slot: number) => {
        const slots = $weekCalendarSlots.includes(slot)
            ? $weekCalendarSlots.filter((value) => value !== slot)
            : [...$weekCalendarSlots, slot];
        if (
            !slots.includes(slot) &&
            $activeCellWeek7x9 &&
            $activeCellWeek7x9.col === slot
        ) {
            closeNodeEditor(view);
            view.viewStore.dispatch({
                type: 'view/mandala/week-active-cell/set',
                payload: { cell: null },
            });
        }
        closeCellPreviewDialog(view);
        view.viewStore.dispatch({
            type: 'view/mandala/week-calendar-slots/set',
            payload: {
                slots,
            },
        });
        view.materializeWeekPlanWorkingSet?.();
    };

    const showCalendarSlotsMenu = (event: MouseEvent) => {
        const menu = new Menu();
        const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8];
        for (const slot of slots) {
            const title =
                slot === 0 ? tx('中心格') : dayPlan?.slots[String(slot)] ?? '';
            const label = slot === 0 ? 'x' : `x.${slot}`;
            menu.addItem((item) => {
                item.setTitle(title ? `${label} ${title}` : label);
                item.setChecked($weekCalendarSlots.includes(slot));
                item.onClick(() => toggleCalendarSlot(slot));
            });
        }
        const button = event.currentTarget;
        if (button instanceof HTMLElement) {
            const rect = button.getBoundingClientRect();
            menu.showAtPosition({
                x: rect.left,
                y: rect.bottom,
                width: rect.width,
            });
        } else {
            menu.showAtMouseEvent(event);
        }
    };

    const goToPreviousNx9Page = () => {
        view.focusNx9Page('prev');
    };

    const goToNextNx9Page = () => {
        view.focusNx9Page('next');
    };

    const changeNx9RowsPerPage = async () => {
        const value = await openNx9RowsPerPageModal(
            view.plugin,
            $nx9RowsPerPage,
        );
        if (value === null || value === $nx9RowsPerPage) return;
        view.setCurrentNx9RowsPerPage(value);
    };
</script>

<div class="toolbar-center">
    <div class="lock-toggle-container topbar-buttons-group">
        {#if $mode === '9x9'}
            <Button
                active={$show9x9TitleOnly}
                classes="topbar-button"
                label={tx('仅显示标题')}
                on:click={toggle9x9TitleOnly}
                tooltipPosition="bottom"
            >
                <Type class="svg-icon" size="18" />
            </Button>
        {/if}
        <Button
            active={$mode !== '3x3' || !!$dayPlanComparison}
            classes="topbar-button"
            label={$mode === '3x3'
                ? $dayPlanComparison
                    ? canUse9x9Mode
                        ? tx('切换到 81 格')
                        : canUseNx9Mode
                          ? tx('切换到周视图')
                          : tx('切换到单九宫格')
                    : canUseDayPlanComparison
                      ? tx('切换到双九宫格')
                      : tx('切换到 9x9')
                : $mode === '9x9'
                  ? canUseNx9Mode
                      ? tx('切换到 Nx9')
                      : tx('切换到 3x3')
                  : $mode === 'nx9'
                    ? tx('切换到 3x3')
                    : tx('切换到 3x3')}
            on:click={toggleMandalaMode}
            tooltipPosition="bottom"
        >
            {#if $mode === '3x3' && !$dayPlanComparison}
                <Grid3x3 class="svg-icon" size="18" />
            {:else if $mode === '3x3'}
                <Columns2 class="svg-icon" size="18" />
            {:else if $mode === '9x9'}
                <Grid2x2 class="svg-icon" size="18" />
            {:else}
                <Grid2x2 class="svg-icon" size="18" />
            {/if}
        </Button>
        {#if $dayPlanComparison && canUseDayPlanComparison}
            <Button
                active={$dayPlanComparison.mode !== 'free'}
                classes="topbar-button toolbar-center__comparison-mode"
                label={tx(comparisonModeLabels[$dayPlanComparison.mode])}
                on:click={cycleDayPlanComparisonMode}
                tooltipPosition="bottom"
            >
                {tx(comparisonModeText[$dayPlanComparison.mode])}
            </Button>
            <Button
                active={$dayPlanComparison.locked}
                pressed={$dayPlanComparison.locked}
                classes="topbar-button"
                label={$dayPlanComparison.locked
                    ? tx('解锁日期')
                    : tx('锁定日期')}
                on:click={toggleDayPlanComparisonLock}
                tooltipPosition="bottom"
            >
                {#if $dayPlanComparison.locked}
                    <Lock class="svg-icon" size="18" />
                {:else}
                    <Unlock class="svg-icon" size="18" />
                {/if}
            </Button>
        {/if}
        {#if $mode === 'nx9' && canUseNx9Mode && sceneKey.variant === 'week-7x9'}
            <div class="week-nav-group">
                <Button
                    classes="topbar-button"
                    label={tx('上一周')}
                    on:click={goToPreviousWeek}
                    tooltipPosition="bottom"
                >
                    <ChevronLeft class="svg-icon" size="18" />
                </Button>
                <Button
                    classes="topbar-button toolbar-center__week-button"
                    label={currentWeekLabel}
                    on:click={goToThisWeek}
                    tooltipPosition="bottom"
                >
                    <CalendarDays class="svg-icon" size="18" />
                    <span class="toolbar-center__week-label">
                        {currentWeekLabel}
                    </span>
                </Button>
                <Button
                    classes="topbar-button"
                    label={tx('下一周')}
                    on:click={goToNextWeek}
                    tooltipPosition="bottom"
                >
                    <ChevronRight class="svg-icon" size="18" />
                </Button>
                <Button
                    active={$weekPlanLayout === 'calendar'}
                    classes="topbar-button"
                    label={$weekPlanLayout === 'calendar'
                        ? tx('切换到 7×9')
                        : tx('切换到横向周历')}
                    on:click={toggleWeekLayout}
                    tooltipPosition="bottom"
                >
                    <Columns3 class="svg-icon" size="18" />
                </Button>
                {#if $weekPlanLayout === 'calendar'}
                    <Button
                        classes="topbar-button"
                        label={tx('显示行')}
                        on:click={showCalendarSlotsMenu}
                        tooltipPosition="bottom"
                    >
                        <ListFilter class="svg-icon" size="18" />
                    </Button>
                {/if}
            </div>
        {:else if $mode === 'nx9'}
            <div class="week-nav-group">
                <Button
                    classes="topbar-button"
                    label={tx('上一页')}
                    disabled={!nx9Context || nx9Context.currentPage <= 0}
                    on:click={goToPreviousNx9Page}
                    tooltipPosition="bottom"
                >
                    <ChevronLeft class="svg-icon" size="18" />
                </Button>
                <Button
                    classes="topbar-button toolbar-center__text"
                    label={tx('设置 Nx9 每页行数')}
                    on:click={changeNx9RowsPerPage}
                    tooltipPosition="bottom"
                >
                    n={$nx9RowsPerPage}
                </Button>
                <Button
                    classes="topbar-button"
                    label={tx('下一页')}
                    disabled={!nx9Context ||
                        nx9Context.currentPage >= nx9Context.totalPages - 1}
                    on:click={goToNextNx9Page}
                    tooltipPosition="bottom"
                >
                    <ChevronRight class="svg-icon" size="18" />
                </Button>
            </div>
        {/if}
    </div>
</div>

<style>
    .toolbar-center {
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 0;
    }

    .lock-toggle-container {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .week-nav-group {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-left: 4px;
    }

    :global(.toolbar-center__text) {
        min-width: 56px;
        font-size: 12px;
    }

    :global(.toolbar-center__week-button.toolbar-center__week-button) {
        width: auto;
        min-width: 34px;
        gap: 6px;
        padding-inline: 10px;
        line-height: 1;
    }

    :global(.toolbar-center__comparison-mode.toolbar-center__comparison-mode) {
        width: auto;
        min-width: 34px;
        padding-inline: 10px;
        font-size: 12px;
        line-height: 1;
        white-space: nowrap;
    }

    .toolbar-center__week-label {
        display: inline-flex;
        align-items: center;
        font-size: 12px;
        line-height: 1;
        white-space: nowrap;
    }

    :global(.is-mobile) .lock-toggle-container {
        transform: none;
        z-index: 1002;
        background: transparent;
        padding: 0;
        border: none;
        box-shadow: none;
        border-radius: 0;
        gap: 6px;
    }

    :global(.is-mobile) .week-nav-group {
        margin-left: 0;
    }
</style>
